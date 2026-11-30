import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Claude Desktop third-party inference ("gateway" mode), written the way the app's own
 * Developer → Configure Third-Party Inference window writes it: one JSON file per saved
 * configuration in <userData>-3p/configLibrary, and _meta.json naming the applied one.
 * Keep in sync with bin/claude-desktop.mjs, which does the same for the CLI.
 */

export const ENTRY_NAME = "slimrouter";

export function claudeDesktopDir(platform: string = process.platform, env: Record<string, string | undefined> = process.env, home = os.homedir()): string {
  if (platform === "win32") return path.join(env.LOCALAPPDATA || path.join(home, "AppData", "Local"), "Claude-3p");
  if (platform === "darwin") return path.join(home, "Library", "Application Support", "Claude-3p");
  return path.join(env.XDG_CONFIG_HOME || path.join(home, ".config"), "Claude-3p");
}

/** Desktop calls `${base}/v1/models` and `${base}/v1/messages`, so the base has no /v1. */
export function gatewayBaseUrl(origin: string): string {
  const u = new URL(origin);
  if (u.hostname === "localhost") u.hostname = "127.0.0.1";
  return u.origin;
}

/** Desktop only accepts plain http on a loopback host. */
export function baseUrlProblem(base: string): string | null {
  const u = new URL(base);
  if (u.protocol === "https:") return null;
  if (u.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(u.hostname)) return null;
  return "Claude Desktop needs https, or http on 127.0.0.1. Run slimrouter on the same computer, or put it behind https.";
}

export function gatewayConfig(base: string, apiKey: string) {
  return {
    inferenceProvider: "gateway",
    inferenceGatewayBaseUrl: base,
    inferenceGatewayApiKey: apiKey,
    inferenceGatewayAuthScheme: "bearer",
  };
}

interface Meta {
  appliedId?: string;
  entries: { id: string; name: string }[];
}

function readJson<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as T;
  } catch {
    return fallback;
  }
}

function writeAtomic(file: string, data: unknown) {
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n", { mode: 0o600 });
  renameSync(tmp, file);
}

/**
 * Write (or update) the "slimrouter" configuration and make it the applied one. Other saved
 * configurations are kept, so the user can switch back from the same Desktop window.
 */
export function applyClaudeDesktop(base: string, apiKey: string, dir = claudeDesktopDir()): { dir: string; file: string; id: string; created: boolean } {
  const problem = baseUrlProblem(base);
  if (problem) throw new Error(problem);
  const lib = path.join(dir, "configLibrary");
  mkdirSync(lib, { recursive: true, mode: 0o700 });
  const metaFile = path.join(lib, "_meta.json");
  const meta = readJson<Meta>(metaFile, { entries: [] });
  if (!Array.isArray(meta.entries)) meta.entries = [];
  let entry = meta.entries.find((e) => e.name === ENTRY_NAME);
  const created = !entry;
  if (!entry) {
    entry = { id: randomUUID(), name: ENTRY_NAME };
    meta.entries.push(entry);
  }
  const file = path.join(lib, `${entry.id}.json`);
  const previous = existsSync(file) ? readJson<Record<string, unknown>>(file, {}) : {};
  writeAtomic(file, { ...previous, ...gatewayConfig(base, apiKey) });
  meta.appliedId = entry.id;
  writeAtomic(metaFile, meta);
  return { dir, file, id: entry.id, created };
}

/** True when this process can write the desktop app's files: not in a container, on a desktop OS. */
export function canConfigureLocally(): boolean {
  // The CLI (`slimrouter start`) sets SLIMROUTER_LOCAL: it runs as the user, next to the app.
  if (process.env.SLIMROUTER_LOCAL === "1") return true;
  if (existsSync("/.dockerenv") || process.env.SLIMROUTER_CONTAINER === "1") return false;
  return ["darwin", "win32", "linux"].includes(process.platform);
}
