import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { newer } from "@/server/version";

describe("version compare", () => {
  it("orders semver parts numerically", () => {
    expect(newer("0.2.0", "0.1.9")).toBe(true);
    expect(newer("0.10.0", "0.9.1")).toBe(true);
    expect(newer("1.0.0", "1.0.0")).toBe(false);
    expect(newer("0.1.0", "0.2.0")).toBe(false);
  });
});

describe("sync-models", () => {
  const root = path.resolve(import.meta.dirname, "..");
  const run = (models: unknown) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "sync-"));
    mkdirSync(path.join(dir, "scripts"));
    mkdirSync(path.join(dir, "src", "server", "providers"), { recursive: true });
    copyFileSync(path.join(root, "scripts", "sync-models.mjs"), path.join(dir, "scripts", "sync-models.mjs"));
    const file = path.join(dir, "src", "server", "providers", "models.json");
    writeFileSync(file, JSON.stringify(models));
    const out = execFileSync(process.execPath, [path.join(dir, "scripts", "sync-models.mjs"), "--source", path.join(root, "test", "fixtures", "models-dev.json")], { encoding: "utf8" });
    return { out: out.trim(), after: JSON.parse(readFileSync(file, "utf8")) };
  };

  it("adds newer models of families we already list, newest first", () => {
    const { out, after } = run({
      claude: [{ id: "claude-opus-5-5", name: "Claude Opus 5.5" }, { id: "claude-fable-5-1", name: "Claude Fable 5.1" }, { id: "claude-haiku-4-5-20251001", name: "Claude Haiku 4.5" }],
      codex: [{ id: "gpt-6-sol", name: "GPT 6 Sol" }],
    });
    expect(out).toContain("claude: claude-fable-5-2");
    expect(out).toContain("claude: claude-haiku-5-5");
    expect(out).toContain("codex: gpt-6.2-sol (GPT 6.2 Sol)");
    expect(after.claude[0].id).toBe("claude-fable-5-2");
    // a family we do not list (sonnet) is not added; vertical variants are skipped
    expect(out).not.toContain("sonnet");
    expect(out).not.toContain("healthcare");
  });

  it("does nothing when everything is current, and never removes models", () => {
    const models = { claude: [{ id: "claude-fable-5-2", name: "Claude Fable 5.2" }, { id: "my-own", name: "Mine" }] };
    const { out, after } = run(models);
    expect(out).toBe("");
    expect(after).toEqual(models);
  });
});
