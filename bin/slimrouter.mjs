#!/usr/bin/env node
// slimrouter CLI: run the gateway on this computer, and point Claude Desktop at it.
//   slimrouter                    start on http://127.0.0.1:20128 and open the dashboard
//   slimrouter claude-desktop     write Claude Desktop's third-party (gateway) configuration
//   slimrouter service install    start at login (launchd, systemd --user or a Windows logon task)
import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { applyClaudeDesktop, restartClaudeDesktop } from "./claude-desktop.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const appDir = path.join(root, "app");
const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));

const [major] = process.versions.node.split(".").map(Number);
if (major < 22) {
  console.error(`slimrouter needs Node 22 or newer (this is ${process.version}). Install it from https://nodejs.org`);
  process.exit(1);
}

function args(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const [k, v] = a.slice(2).split("=");
      out[k] = v ?? (argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : true);
    } else out._.push(a);
  }
  return out;
}

export function dataDir() {
  if (process.env.DATA_DIR) return process.env.DATA_DIR;
  if (process.platform === "win32") return path.join(process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"), "slimrouter");
  if (process.platform === "darwin") return path.join(os.homedir(), "Library", "Application Support", "slimrouter");
  return path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), ".local", "share"), "slimrouter");
}

function openBrowser(url) {
  const cmd = process.platform === "darwin" ? ["open", [url]] : process.platform === "win32" ? ["cmd", ["/c", "start", "", url]] : ["xdg-open", [url]];
  try {
    spawn(cmd[0], cmd[1], { detached: true, stdio: "ignore" }).unref();
  } catch {
    /* no browser: the URL is printed anyway */
  }
}

/** Is a slimrouter already answering on this address? Its health endpoint answers 200 or 401. */
async function running(url) {
  try {
    const r = await fetch(`${url}/api/admin/session`, { signal: AbortSignal.timeout(1500) });
    return r.status === 200 || r.status === 401;
  } catch {
    return false;
  }
}

async function start(o) {
  const port = String(o.port || process.env.PORT || 20128);
  // Loopback by default: Claude Desktop accepts plain http only on 127.0.0.1, and nothing else on
  // the network should reach the gateway's tokens. --host 0.0.0.0 shares it on the LAN.
  const host = String(o.host || process.env.SLIMROUTER_HOST || "127.0.0.1"); // not HOSTNAME: shells and containers set it to the machine name
  const data = dataDir();
  mkdirSync(data, { recursive: true });
  if (!existsSync(path.join(appDir, "server.js"))) {
    console.error("This copy of slimrouter has no built app. Reinstall with: npm install -g slimrouter");
    process.exit(1);
  }
  const url = `http://${host === "0.0.0.0" ? "127.0.0.1" : host}:${port}`;
  // Already running (usually the login service): just open the dashboard instead of failing on the port.
  if (await running(url)) {
    console.log(`slimrouter is already running on ${url}. Opening the dashboard.`);
    if (!o["no-open"]) openBrowser(url);
    return;
  }
  const child = spawn(process.execPath, [path.join(appDir, "server.js")], {
    cwd: appDir,
    stdio: "inherit",
    env: { ...process.env, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1", PORT: port, HOSTNAME: host, DATA_DIR: data, SLIMROUTER_LOCAL: "1", SLIMROUTER_BIN: fileURLToPath(import.meta.url) },
  });
  console.log(`slimrouter ${pkg.version} on ${url}  (data: ${data})`);
  if (!o["no-open"] && !process.env.SLIMROUTER_SERVICE) setTimeout(() => openBrowser(url), 1500);
  const stop = () => child.kill("SIGTERM");
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  child.on("exit", (code) => process.exit(code ?? 0));
}

const RELEASE = process.env.SLIMROUTER_RELEASE || "https://github.com/elehmanndev/slimrouter/releases/latest/download/slimrouter.tgz";

/** Which way this computer starts slimrouter at login, if any. */
function serviceKind() {
  if (process.platform === "darwin") return existsSync(path.join(os.homedir(), "Library", "LaunchAgents", "dev.slimrouter.plist")) ? "launchd" : null;
  if (process.platform === "win32") {
    try { execFileSync("schtasks", ["/Query", "/TN", "slimrouter"], { stdio: "ignore" }); return "schtasks"; } catch { return null; }
  }
  try { execFileSync("systemctl", ["--user", "is-enabled", "slimrouter"], { stdio: "ignore" }); return "systemd"; } catch { return null; }
}

/**
 * Install the newest release over this one and restart slimrouter. The dashboard's Update button
 * runs this detached, passing the server's pid and port so it can stop and restart it.
 */
async function update(o) {
  // npm next to the running node first (a service may run a node whose bin dir is not on PATH),
  // then whatever npm is on PATH.
  const sibling = path.join(path.dirname(process.execPath), process.platform === "win32" ? "npm.cmd" : "npm");
  const npm = existsSync(sibling) ? sibling : process.platform === "win32" ? "npm.cmd" : "npm";
  // Install into the prefix this copy lives in, whatever npm is first on PATH: a user-level install
  // stays user-level and never needs sudo. Layout: <prefix>/lib/node_modules/slimrouter (Windows:
  // <prefix>/node_modules/slimrouter).
  const prefix = process.platform === "win32" ? path.resolve(root, "..", "..") : path.resolve(root, "..", "..", "..");
  console.log(`Updating slimrouter ${pkg.version} from ${RELEASE} into ${prefix}`);
  try {
    execFileSync(npm, ["install", "-g", "--prefix", prefix, RELEASE], { stdio: "inherit", shell: process.platform === "win32" });
  } catch (e) {
    console.error(`npm install failed: ${e.message}`);
    process.exit(1);
  }
  const kind = serviceKind();
  if (kind === "systemd") execFileSync("systemctl", ["--user", "restart", "slimrouter"], { stdio: "inherit" });
  else if (kind === "launchd") {
    execFileSync("launchctl", ["kickstart", "-k", `gui/${process.getuid()}/dev.slimrouter`], { stdio: "inherit" });
  } else {
    // No service: stop the running server and start the new one detached on the same port.
    const pid = Number(o.pid);
    if (pid) { try { process.kill(pid, "SIGTERM"); } catch { /* already gone */ } }
    await new Promise((r) => setTimeout(r, 2000));
    // Same path as this file: npm replaced it in place.
    spawn(process.execPath, [fileURLToPath(import.meta.url), "start", "--no-open", "--port", String(o.port || 20128)], { detached: true, stdio: "ignore", windowsHide: true }).unref();
  }
  console.log("slimrouter updated and restarted.");
}

async function claudeDesktop(o) {
  const base = String(o.url || `http://127.0.0.1:${o.port || 20128}`);
  let key = o.key ? String(o.key) : process.env.SLIMROUTER_KEY;
  if (!key) {
    console.error("Pass the API key: slimrouter claude-desktop --key sk-slim-...\nEasiest: the Set up Claude Desktop button on the API keys page, which creates the key and does this for you.");
    process.exit(1);
  }
  try {
    const r = applyClaudeDesktop(base, key);
    console.log(`Claude Desktop now uses ${r.base} (configuration "slimrouter" in ${r.file}).`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
  if (o.restart !== "false" && o["no-restart"] !== true) {
    const r = await restartClaudeDesktop();
    console.log(r.message);
  }
  console.log("On the sign-in screen pick the third-party option.");
}

function service(o) {
  const action = o._[1] || "install";
  const node = process.execPath;
  const bin = fileURLToPath(import.meta.url);
  const port = String(o.port || 20128);
  if (process.platform === "darwin") {
    const plist = path.join(os.homedir(), "Library", "LaunchAgents", "dev.slimrouter.plist");
    if (action === "uninstall") {
      try { execFileSync("launchctl", ["unload", plist]); } catch { /* not loaded */ }
      rmSync(plist, { force: true });
      return console.log("Removed the login item.");
    }
    const log = path.join(dataDir(), "slimrouter.log");
    mkdirSync(path.dirname(plist), { recursive: true });
    mkdirSync(dataDir(), { recursive: true });
    writeFileSync(plist, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>dev.slimrouter</string>
<key>ProgramArguments</key><array><string>${node}</string><string>${bin}</string><string>start</string><string>--port</string><string>${port}</string><string>--no-open</string></array>
<key>EnvironmentVariables</key><dict><key>SLIMROUTER_SERVICE</key><string>1</string></dict>
<key>RunAtLoad</key><true/><key>KeepAlive</key><true/>
<key>StandardOutPath</key><string>${log}</string><key>StandardErrorPath</key><string>${log}</string>
</dict></plist>
`);
    try { execFileSync("launchctl", ["unload", plist], { stdio: "ignore" }); } catch { /* first install */ }
    execFileSync("launchctl", ["load", plist]);
    return console.log(`slimrouter now starts at login (logs: ${log}).`);
  }
  if (process.platform === "win32") {
    if (action === "uninstall") {
      try { execFileSync("schtasks", ["/Delete", "/TN", "slimrouter", "/F"], { stdio: "ignore" }); } catch { /* none */ }
      return console.log("Removed the logon task.");
    }
    const tr = `"${node}" "${bin}" start --port ${port} --no-open`;
    execFileSync("schtasks", ["/Create", "/TN", "slimrouter", "/SC", "ONLOGON", "/RL", "LIMITED", "/F", "/TR", tr], { stdio: "inherit" });
    spawn(node, [bin, "start", "--port", port, "--no-open"], { detached: true, stdio: "ignore", windowsHide: true, env: { ...process.env, SLIMROUTER_SERVICE: "1" } }).unref();
    return console.log("slimrouter now starts at logon, and is running.");
  }
  const unit = path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"), "systemd", "user", "slimrouter.service");
  if (action === "uninstall") {
    try { execFileSync("systemctl", ["--user", "disable", "--now", "slimrouter"], { stdio: "ignore" }); } catch { /* none */ }
    rmSync(unit, { force: true });
    return console.log("Removed the user service.");
  }
  mkdirSync(path.dirname(unit), { recursive: true });
  writeFileSync(unit, `[Unit]
Description=slimrouter AI gateway

[Service]
ExecStart=${node} ${bin} start --port ${port} --no-open
Environment=SLIMROUTER_SERVICE=1
Restart=on-failure

[Install]
WantedBy=default.target
`);
  execFileSync("systemctl", ["--user", "daemon-reload"]);
  execFileSync("systemctl", ["--user", "enable", "--now", "slimrouter"]);
  console.log("slimrouter now runs as a user service (journalctl --user -u slimrouter).");
}

const o = args(process.argv.slice(2));
const cmd = o._[0] || "start";
if (o.version || cmd === "version") console.log(pkg.version);
else if (o.help || cmd === "help") {
  console.log(`slimrouter ${pkg.version}

  slimrouter [start] [--port 20128] [--host 127.0.0.1] [--no-open]
      Run the gateway and open the dashboard (or just open it, if slimrouter already runs).
      Connect accounts there; the quota guard is on by default.
  slimrouter open
      Open the dashboard.
  slimrouter claude-desktop --key sk-slim-... [--url http://127.0.0.1:20128] [--no-restart]
      Point Claude Desktop (third-party inference, gateway mode) at slimrouter.
  slimrouter update
      Install the newest release and restart slimrouter (the dashboard's Update button runs this).
  slimrouter service install|uninstall [--port 20128]
      Start slimrouter at login.

Data: ${dataDir()}`);
} else if (cmd === "start") await start(o);
else if (cmd === "open") openBrowser(`http://127.0.0.1:${o.port || 20128}`);
else if (cmd === "claude-desktop") await claudeDesktop(o);
else if (cmd === "service") service(o);
else if (cmd === "update") await update(o);
else {
  console.error(`Unknown command ${cmd}. Try slimrouter help.`);
  process.exit(1);
}
