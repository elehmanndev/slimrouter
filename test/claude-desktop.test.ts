import { mkdtempSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { applyClaudeDesktop, baseUrlProblem, claudeDesktopDir, gatewayBaseUrl } from "@/server/claude-desktop";

const read = (f: string) => JSON.parse(readFileSync(f, "utf8"));

describe("Claude Desktop gateway config", () => {
  it("uses the app's -3p user data folder per platform", () => {
    expect(claudeDesktopDir("linux", {}, "/home/a")).toBe("/home/a/.config/Claude-3p");
    expect(claudeDesktopDir("darwin", {}, "/Users/a")).toBe("/Users/a/Library/Application Support/Claude-3p");
    expect(claudeDesktopDir("win32", { LOCALAPPDATA: "C:\\L" }, "C:\\a")).toContain("Claude-3p");
  });

  it("drops /v1 and turns localhost into 127.0.0.1", () => {
    expect(gatewayBaseUrl("http://localhost:20128/v1/whatever")).toBe("http://127.0.0.1:20128");
  });

  it("accepts https or loopback http only", () => {
    expect(baseUrlProblem("https://llm.example.com")).toBeNull();
    expect(baseUrlProblem("http://127.0.0.1:20128")).toBeNull();
    expect(baseUrlProblem("http://192.168.1.45:20129")).toMatch(/https/);
  });

  it("adds a slimrouter entry, applies it and keeps the others", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "c3p-"));
    const lib = path.join(dir, "configLibrary");
    mkdirSync(lib);
    writeFileSync(path.join(lib, "_meta.json"), JSON.stringify({ appliedId: "old", entries: [{ id: "old", name: "Default" }] }));
    writeFileSync(path.join(lib, "old.json"), JSON.stringify({ inferenceProvider: "vertex" }));

    const first = applyClaudeDesktop("http://127.0.0.1:20128", "sk-slim-a", dir);
    expect(first.created).toBe(true);
    const meta = read(path.join(lib, "_meta.json"));
    expect(meta.appliedId).toBe(first.id);
    expect(meta.entries.map((e: { name: string }) => e.name)).toEqual(["Default", "slimrouter"]);
    expect(read(first.file)).toEqual({ inferenceProvider: "gateway", inferenceGatewayBaseUrl: "http://127.0.0.1:20128", inferenceGatewayApiKey: "sk-slim-a", inferenceGatewayAuthScheme: "bearer" });
    expect(read(path.join(lib, "old.json"))).toEqual({ inferenceProvider: "vertex" });

    // Running it again updates the same entry instead of adding another one, and keeps extra keys.
    writeFileSync(first.file, JSON.stringify({ ...read(first.file), inferenceModels: ["claude-opus-5-5"] }));
    const second = applyClaudeDesktop("http://127.0.0.1:20128", "sk-slim-b", dir);
    expect(second.id).toBe(first.id);
    expect(second.created).toBe(false);
    expect(read(second.file)).toMatchObject({ inferenceGatewayApiKey: "sk-slim-b", inferenceModels: ["claude-opus-5-5"] });
    expect(read(path.join(lib, "_meta.json")).entries).toHaveLength(2);
  });

  it("refuses a LAN http address", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "c3p-"));
    expect(() => applyClaudeDesktop("http://192.168.1.45:20129", "k", dir)).toThrow(/https/);
  });
});
