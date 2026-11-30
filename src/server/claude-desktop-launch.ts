import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Quit and reopen Claude Desktop so it reads the new configuration. Best effort: returns what
 * happened instead of throwing, because the configuration is already written either way.
 */
export async function restartClaudeDesktop(): Promise<{ ok: boolean; message: string }> {
  try {
    if (process.platform === "darwin") {
      await run("osascript", ["-e", 'quit app "Claude"']).catch(() => undefined);
      await sleep(2500);
      await run("open", ["-a", "Claude"]);
      return { ok: true, message: "Claude Desktop restarted" };
    }
    if (process.platform === "win32") {
      await run("taskkill", ["/IM", "claude.exe", "/F"]).catch(() => undefined);
      await sleep(2500);
      // Store (MSIX) install: package family Claude_pzs8sxrjxfjjc, application id Claude.
      spawn("explorer.exe", ["shell:AppsFolder\\Claude_pzs8sxrjxfjjc!Claude"], { detached: true, stdio: "ignore" }).unref();
      return { ok: true, message: "Claude Desktop restarted" };
    }
    await run("pkill", ["-f", "/claude-desktop/claude-desktop"]).catch(() => undefined);
    await sleep(2500);
    // Under the systemd user service a plain child would live in slimrouter's cgroup and be
    // killed whenever slimrouter restarts, so start it as its own transient unit.
    await run("systemd-run", ["--user", "--collect", "--quiet", "claude-desktop"]).catch(() => {
      spawn("claude-desktop", [], { detached: true, stdio: "ignore" }).unref();
    });
    return { ok: true, message: "Claude Desktop restarted" };
  } catch (e) {
    return { ok: false, message: `Restart Claude Desktop yourself (${(e as Error).message})` };
  }
}
