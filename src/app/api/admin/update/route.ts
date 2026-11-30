import { spawn } from "node:child_process";
import { requireAdmin, ok, bad } from "@/server/admin";
import { VERSION, checkForUpdate, installMode, newer } from "@/server/version";
import { logEvent } from "@/server/events";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const force = new URL(req.url).searchParams.get("force") === "1";
  const c = await checkForUpdate(force);
  const latest = c.latest?.version ?? null;
  return ok({ current: VERSION, latest, available: !!latest && newer(latest, VERSION), notes: c.latest?.notes ?? [], checkedAt: c.checkedAt, error: c.error ?? null, mode: installMode() });
}

/**
 * Local installs only: hand the update to the CLI (`slimrouter update`), which installs the new
 * package and restarts slimrouter. It runs detached because it ends this very process.
 */
export async function POST(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  if (installMode() !== "local") return bad("This slimrouter runs in Docker: pull the new image and recreate the container.");
  const bin = process.env.SLIMROUTER_BIN;
  if (!bin) return bad("Cannot find the slimrouter command. Run: slimrouter update");
  const args = [bin, "update", "--pid", String(process.pid), "--port", process.env.PORT || "20128"];
  // Under the systemd user service, start the updater as its own unit so the restart does not kill it.
  if (process.platform === "linux" && process.env.SLIMROUTER_SERVICE === "1") {
    // A transient unit does not inherit this process's environment: pass on what update reads.
    const env = ["SLIMROUTER_RELEASE", "PATH"].filter((k) => process.env[k]).map((k) => `--setenv=${k}=${process.env[k]}`);
    spawn("systemd-run", ["--user", "--collect", "--quiet", ...env, process.execPath, ...args], { detached: true, stdio: "ignore" }).unref();
  } else {
    spawn(process.execPath, args, { detached: true, stdio: "ignore", windowsHide: true }).unref();
  }
  logEvent("info", "update", `update started from ${VERSION}`);
  return ok({ started: true, from: VERSION });
}
