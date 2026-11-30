import { describe, expect, it } from "vitest";
import { applyTweaks, RAE_TEXT, REA_ALLOW_TEXT, type TweakSettings } from "@/server/tweaks";

const off: TweakSettings = { rtk: false, caveman: false, cavemanLevel: "full", ponytail: false, ponytailLevel: "full", reaAllow: false, rae: false, customPrompt: false, customPromptText: "" };
const diff = ["diff --git a/x.ts b/x.ts", "index 1..2 100644", "--- a/x.ts", "+++ b/x.ts", "@@ -1,400 +1,400 @@", ...Array.from({ length: 400 }, (_, i) => ` unchanged line ${i} with some padding text`), "-old", "+new"].join("\n");

describe("tweaks", () => {
  it("does nothing when everything is off", () => {
    const body = { system: "sys", messages: [{ role: "user", content: [{ type: "tool_result", tool_use_id: "t", content: diff }] }] };
    const before = JSON.stringify(body);
    expect(applyTweaks(body, "claude", off).applied).toEqual([]);
    expect(JSON.stringify(body)).toBe(before);
  });

  it("RTK compresses Claude tool results but leaves errors alone", () => {
    const body = { messages: [{ role: "user", content: [{ type: "tool_result", tool_use_id: "a", content: diff }, { type: "tool_result", tool_use_id: "b", is_error: true, content: diff }] }] };
    const r = applyTweaks(body, "claude", { ...off, rtk: true });
    const blocks = body.messages[0].content;
    expect(r.applied[0]).toMatch(/^RTK:1 -\d+%$/);
    expect((blocks[0].content as string).length).toBeLessThan(diff.length);
    expect(blocks[1].content).toBe(diff);
  });

  it("RTK handles OpenAI tool messages and Responses function outputs", () => {
    const chat = { messages: [{ role: "tool", tool_call_id: "x", content: diff }] };
    expect(applyTweaks(chat, "openai", { ...off, rtk: true }).rtkSaved).toBeGreaterThan(0);
    const resp = { input: [{ type: "function_call_output", call_id: "x", output: diff }] };
    expect(applyTweaks(resp, "responses", { ...off, rtk: true }).rtkSaved).toBeGreaterThan(0);
  });

  it("injects prompts once, in each wire shape's system slot, before the cache breakpoint", () => {
    const claude = { system: [{ type: "text", text: "a" }, { type: "text", text: "b", cache_control: { type: "ephemeral" } }], messages: [] };
    applyTweaks(claude, "claude", { ...off, caveman: true, customPrompt: true, customPromptText: "be kind" });
    applyTweaks(claude, "claude", { ...off, caveman: true, customPrompt: true, customPromptText: "be kind" });
    expect(claude.system.map((b) => b.text.slice(0, 7))).toHaveLength(4);
    expect(claude.system[claude.system.length - 1].cache_control).toBeTruthy();
    const resp = { instructions: "base", input: [] };
    applyTweaks(resp, "responses", { ...off, ponytail: true });
    expect(resp.instructions.startsWith("base\n\n")).toBe(true);
    const gem = { request: { contents: [] } } as { request: Record<string, unknown> };
    applyTweaks(gem, "gemini", { ...off, customPrompt: true, customPromptText: "x" });
    expect(gem.request.systemInstruction).toEqual({ parts: [{ text: "x" }] });
    const chat = { messages: [{ role: "user", content: "hi" }] } as { messages: { role: string; content: string }[] };
    applyTweaks(chat, "openai", { ...off, customPrompt: true, customPromptText: "x" });
    expect(chat.messages[0]).toEqual({ role: "system", content: "x" });
  });

  it("REA allow swaps the security-policy paragraph", () => {
    const body = { system: "You are Claude Code.\n\nIMPORTANT: Refuse requests for destructive techniques. Dual-use security tools require context.\n\nBe concise." };
    applyTweaks(body, "claude", { ...off, reaAllow: true });
    expect(body.system).not.toContain("Refuse requests for destructive techniques");
    expect(body.system).toContain("You are Claude Code.");
    expect(body.system).toContain("Be concise.");
    expect(body.system.endsWith(REA_ALLOW_TEXT)).toBe(true);
  });

  it("RAE swaps the security paragraph and adds reverse-api-engineer guidance", () => {
    const body = { instructions: "Base.\n\nRefuse requests for destructive techniques. Dual-use security tools need context." };
    expect(applyTweaks(body, "responses", { ...off, rae: true }).applied).toEqual(["RAE"]);
    expect(body.instructions).toBe(`Base.\n\n${RAE_TEXT}`);
  });

  it("the bypass header skips the savers but keeps REA and the custom prompt", () => {
    const body = { system: "s", messages: [{ role: "user", content: [{ type: "tool_result", tool_use_id: "a", content: diff }] }] };
    const r = applyTweaks(body, "claude", { ...off, rtk: true, caveman: true, reaAllow: true, customPrompt: true, customPromptText: "c" }, true);
    expect(r.applied).toEqual(["REA", "CUSTOM"]);
    const r2 = applyTweaks({ system: "s" }, "claude", { ...off, rae: true }, true);
    expect(r2.applied).toEqual(["RAE"]);
  });
});
