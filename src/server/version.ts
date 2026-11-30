import pkg from "../../package.json";
import { kvGet, kvSet } from "./db";
import { logEvent } from "./events";

export const VERSION: string = pkg.version;

// Published by CI next to the local package on the rolling "latest" release.
const UPDATE_URL = process.env.SLIMROUTER_UPDATE_URL || "https://github.com/elehmanndev/slimrouter/releases/latest/download/version.json";
const CHECK_EVERY_MS = 24 * 60 * 60 * 1000;

export interface LatestInfo {
  version: string;
  date?: string;
  notes?: string[];
}
interface Cached {
  checkedAt: string;
  latest: LatestInfo | null;
  error?: string;
}

export function newer(a: string, b: string): boolean {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  }
  return false;
}

/** Latest published version, read at most once a day (or now with force). Never throws. */
export async function checkForUpdate(force = false): Promise<Cached> {
  const cached = kvGet<Cached | null>("update-check", null);
  if (!force && cached && Date.now() - Date.parse(cached.checkedAt) < CHECK_EVERY_MS) return cached;
  let next: Cached;
  try {
    const res = await fetch(UPDATE_URL, { headers: { "user-agent": `slimrouter/${VERSION}` }, signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const latest = (await res.json()) as LatestInfo;
    if (typeof latest?.version !== "string") throw new Error("no version in version.json");
    next = { checkedAt: new Date().toISOString(), latest };
    if (newer(latest.version, VERSION) && cached?.latest?.version !== latest.version) logEvent("info", "update", `slimrouter ${latest.version} is available (running ${VERSION})`);
  } catch (e) {
    next = { checkedAt: new Date().toISOString(), latest: cached?.latest ?? null, error: (e as Error).message };
    logEvent("warn", "update", `update check failed: ${(e as Error).message}`);
  }
  kvSet("update-check", next);
  return next;
}

/** How this copy runs, which decides what the update button can do. */
export function installMode(): "local" | "docker" {
  return process.env.SLIMROUTER_LOCAL === "1" ? "local" : "docker";
}
