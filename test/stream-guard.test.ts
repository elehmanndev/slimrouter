import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

process.env.DATA_DIR = mkdtempSync(path.join(tmpdir(), "slimrouter-test-"));

const [{ primeStream }, connections, settings, gateway, { chunk }] = await Promise.all([
  import("@/server/stream-guard"),
  import("@/server/connections"),
  import("@/server/settings"),
  import("@/server/gateway"),
  import("@/server/translate/types"),
]);
import type { ChatChunk } from "@/server/translate/types";

const usage = (completion: number) => ({ prompt_tokens: 5, completion_tokens: completion, total_tokens: 5 + completion });

async function* from(chunks: ChatChunk[], opts: { delayMs?: number; throwAfter?: boolean } = {}): AsyncGenerator<ChatChunk> {
  for (const c of chunks) {
    if (opts.delayMs) await new Promise((r) => setTimeout(r, opts.delayMs));
    yield c;
  }
  if (opts.throwAfter) throw new Error("upstream broke");
}

async function collect(gen: AsyncGenerator<ChatChunk>): Promise<ChatChunk[]> {
  const out: ChatChunk[] = [];
  for await (const c of gen) out.push(c);
  return out;
}

describe("primeStream", () => {
  it("passes a stream with content through unchanged, buffered chunks included", async () => {
    const input = [chunk("1", "m", { role: "assistant" }), chunk("1", "m", { content: "ok" }), chunk("1", "m", {}, "stop", usage(1))];
    const r = await primeStream(from(input), 1000, () => {});
    expect(r.ok).toBe(true);
    if (r.ok) expect(await collect(r.chunks)).toEqual(input);
  });

  it("counts thinking and tool calls as content", async () => {
    const thinking = await primeStream(from([chunk("1", "m", { reasoning_content: "hmm" })]), 1000, () => {});
    const tool = await primeStream(from([chunk("1", "m", { tool_calls: [{ index: 0, id: "t", type: "function", function: { name: "x", arguments: "" } }] })]), 1000, () => {});
    expect(thinking.ok && tool.ok).toBe(true);
  });

  it("fails a stream that ends with no content and no output tokens", async () => {
    const r = await primeStream(from([chunk("1", "m", { role: "assistant" }), chunk("1", "m", {}, "stop", usage(0))]), 1000, () => {});
    expect(r).toEqual({ ok: false, reason: "empty response" });
  });

  it("accepts an end without visible content when the model reports output tokens", async () => {
    const r = await primeStream(from([chunk("1", "m", {}, "stop", usage(12))]), 1000, () => {});
    expect(r.ok).toBe(true);
  });

  it("fails and aborts when no content arrives in time", async () => {
    const abort = vi.fn();
    const r = await primeStream(from([chunk("1", "m", { content: "late" })], { delayMs: 200 }), 50, abort);
    expect(r).toEqual({ ok: false, reason: "no content within 0s" });
    expect(abort).toHaveBeenCalledOnce();
  });

  it("fails when the stream throws before any content", async () => {
    const r = await primeStream(from([chunk("1", "m", { role: "assistant" })], { throwAfter: true }), 1000, () => {});
    expect(r).toEqual({ ok: false, reason: "upstream broke" });
  });
});

describe("gateway failover on empty answers", () => {
  const sse = (events: Record<string, unknown>[]) =>
    new Response(events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(""), { headers: { "content-type": "text/event-stream" } });
  const completed = (tokens: number) => ({ type: "response.completed", response: { id: "r", status: "completed", usage: { input_tokens: 5, output_tokens: tokens, total_tokens: 5 + tokens } } });

  afterEach(() => vi.unstubAllGlobals());

  it("skips an account that answers empty and serves the request from the next one", async () => {
    const future = new Date(Date.now() + 86_400_000).toISOString();
    const a = connections.createConnection({ provider: "codex", authType: "oauth", name: "Empty", data: { accessToken: "a", expiresAt: future, lastRefreshAt: new Date().toISOString() } });
    const b = connections.createConnection({ provider: "codex", authType: "oauth", name: "Good", data: { accessToken: "b", expiresAt: future, lastRefreshAt: new Date().toISOString() } });
    settings.saveSettings({ providerStrategies: { codex: { strategy: "fill-first", stickyLimit: 1, minRemainingSessionPercent: 0, minRemainingWeeklyPercent: 0 } } });

    const tokens: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      const auth = new Headers(init.headers).get("authorization") || "";
      if (!String(url).includes("/responses")) return new Response("{}", { status: 404 }); // quota reads
      tokens.push(auth);
      if (auth.endsWith(" a")) return sse([{ type: "response.created", response: { id: "r" } }, completed(0)]);
      return sse([{ type: "response.created", response: { id: "r" } }, { type: "response.output_text.delta", delta: "ok" }, completed(1)]);
    }));

    const result = await gateway.execute({ req: { model: "gpt-6-sol", messages: [{ role: "user", content: "hi" }], stream: true }, rawClaude: null, clientHeaders: new Headers(), endpoint: "/v1/responses", apiKeyId: null, requestedModel: "cx/gpt-6-sol" });
    const text = (await collect(result.chunks)).map((c) => c.choices[0]?.delta.content || "").join("");
    expect(result.connection.id).toBe(b.id);
    expect(text).toBe("ok");
    expect(tokens.map((t) => t.slice(-1))).toEqual(["a", "b"]);
    // An empty answer does not bench the account for other requests.
    expect(connections.getConnection(a.id)?.data.lockedUntil ?? null).toBeNull();
  });
});
