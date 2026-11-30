// Same logic as src/server/claude-desktop.ts and claude-desktop-launch.ts, as plain ESM for the
// CLI, which runs without the Next.js build. Keep the two in sync.
import { randomUUID } from "node:crypto";
import { execFile, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const ENTRY_NAME = "slimrouter";
const LOOPBACK = ["127.0.0.1", "localhost", "[::1]"];

export function claudeDesktopDir() {
  if (process.platform === "win32") return path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"), "Claude-3p");
  if (process.platform === "darwin") return path.join(os.homedir(), "Library", "Application Support", "Claude-3p");
  return path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"), "Claude-3p");
}

function readJson(file, fallback) {
  try { return JSON.parse(readFileSync(file, "utf8")); } catch { return fallback; }
}

function writeAtomic(file, data) {
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n", { mode: 0o600 });
  renameSync(tmp, file);
}

export function applyClaudeDesktop(url, apiKey, dir = claudeDesktopDir()) {
  const u = new URL(url);
  if (u.hostname === "localhost") u.hostname = "127.0.0.1";
  const base = u.origin; // Desktop appends /v1/messages and /v1/models itself
  if (u.protocol !== "https:" && !(u.protocol === "http:" && LOOPBACK.includes(u.hostname))) {
    throw new Error("Claude Desktop needs https, or http on 127.0.0.1. Run slimrouter on this computer, or put it behind https.");
  }
  const lib = path.join(dir, "configLibrary");
  mkdirSync(lib, { recursive: true, mode: 0o700 });
  const metaFile = path.join(lib, "_meta.json");
  const meta = readJson(metaFile, { entries: [] });
  if (!Array.isArray(meta.entries)) meta.entries = [];
  let entry = meta.entries.find((e) => e.name === ENTRY_NAME);
  if (!entry) {
    entry = { id: randomUUID(), name: ENTRY_NAME };
    meta.entries.push(entry);
  }
  const file = path.join(lib, `${entry.id}.json`);
  const previous = existsSync(file) ? readJson(file, {}) : {};
  writeAtomic(file, { ...previous, inferenceProvider: "gateway", inferenceGatewayBaseUrl: base, inferenceGatewayApiKey: apiKey, inferenceGatewayAuthScheme: "bearer" });
  meta.appliedId = entry.id;
  writeAtomic(metaFile, meta);
  return { base, file, id: entry.id };
}

const run = promisify(execFile);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function restartClaudeDesktop() {
  try {
    if (process.platform === "darwin") {
      await run("osascript", ["-e", 'quit app "Claude"']).catch(() => undefined);
      await sleep(2500);
      await run("open", ["-a", "Claude"]);
    } else if (process.platform === "win32") {
      await run("taskkill", ["/IM", "claude.exe", "/F"]).catch(() => undefined);
      await sleep(2500);
      spawn("explorer.exe", ["shell:AppsFolder\\Claude_pzs8sxrjxfjjc!Claude"], { detached: true, stdio: "ignore" }).unref();
    } else {
      await run("pkill", ["-f", "/claude-desktop/claude-desktop"]).catch(() => undefined);
      await sleep(2500);
      // Own transient unit, so a slimrouter service restart does not take the app down with it.
      await run("systemd-run", ["--user", "--collect", "--quiet", "claude-desktop"]).catch(() => {
        spawn("claude-desktop", [], { detached: true, stdio: "ignore" }).unref();
      });
    }
    return { ok: true, message: "Claude Desktop restarted." };
  } catch (e) {
    return { ok: false, message: `Restart Claude Desktop yourself (${e.message}).` };
  }
}
