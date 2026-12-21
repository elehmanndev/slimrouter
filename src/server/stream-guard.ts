// Hold an upstream stream until it shows real content, so an empty or stalled answer can still
// fail over to another account or combo member before the client has seen a single byte.
import type { ChatChunk } from "./translate/types";

/** Text, thinking or a tool call: anything that is an actual answer. */
export function hasContent(c: ChatChunk): boolean {
  const d = c.choices[0]?.delta;
  return !!(d?.content || d?.reasoning_content || d?.tool_calls?.length);
}

export type PrimeResult = { ok: true; chunks: AsyncGenerator<ChatChunk> } | { ok: false; reason: string };

/**
 * Read `gen` until its first chunk with content, then hand back a generator that replays what was
 * buffered and continues the same stream. Fails when the stream ends with no content and no output
 * tokens, throws first, or sends no content within `timeoutMs` (then `abort` is called so the
 * upstream request is cancelled).
 */
export async function primeStream(gen: AsyncGenerator<ChatChunk>, timeoutMs: number, abort: (reason: Error) => void): Promise<PrimeResult> {
  const buffered: ChatChunk[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<"timeout">((resolve) => {
    timer = setTimeout(() => resolve("timeout"), timeoutMs);
  });
  try {
    while (true) {
      const pending = gen.next();
      pending.catch(() => {}); // a stream aborted after the timeout rejects here; nobody awaits it then
      const next = await Promise.race([pending, timeout]);
      if (next === "timeout") {
        const reason = `no content within ${Math.round(timeoutMs / 1000)}s`;
        abort(new Error(reason));
        void gen.return(undefined).catch(() => {});
        return { ok: false, reason };
      }
      if (next.done) {
        const output = buffered.reduce((n, c) => (c.usage ? c.usage.completion_tokens : n), 0);
        if (output > 0) return { ok: true, chunks: replay(buffered, gen) };
        return { ok: false, reason: "empty response" };
      }
      buffered.push(next.value);
      if (hasContent(next.value)) return { ok: true, chunks: replay(buffered, gen) };
    }
  } catch (e) {
    return { ok: false, reason: (e as Error).message || "stream failed before any content" };
  } finally {
    clearTimeout(timer);
  }
}

async function* replay(buffered: ChatChunk[], rest: AsyncGenerator<ChatChunk>): AsyncGenerator<ChatChunk> {
  yield* buffered;
  yield* rest;
}
