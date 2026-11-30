import { requireAdmin, readJson, ok, bad } from "@/server/admin";
import { createApiKey } from "@/server/apikeys";
import { applyClaudeDesktop, baseUrlProblem, canConfigureLocally, claudeDesktopDir, gatewayBaseUrl, gatewayConfig } from "@/server/claude-desktop";
import { restartClaudeDesktop } from "@/server/claude-desktop-launch";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** What the dashboard needs to offer the button: can this server write the app's files itself? */
export async function GET(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const origin = new URL(req.url).searchParams.get("origin") || new URL(req.url).origin;
  const base = gatewayBaseUrl(origin);
  return ok({ local: canConfigureLocally(), dir: canConfigureLocally() ? claudeDesktopDir() : null, baseUrl: base, problem: baseUrlProblem(base) });
}

/**
 * Create a client key for Claude Desktop and, when this server runs on the user's own computer,
 * write it into the app's third-party configuration. Otherwise return the values to paste.
 */
export async function POST(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const { origin, restart } = await readJson<{ origin?: string; restart?: boolean }>(req);
  const base = gatewayBaseUrl(origin || new URL(req.url).origin);
  const { plaintext } = createApiKey("Claude Desktop");
  if (!canConfigureLocally()) return ok({ applied: false, baseUrl: base, apiKey: plaintext, problem: baseUrlProblem(base), config: gatewayConfig(base, plaintext) });
  try {
    const r = applyClaudeDesktop(base, plaintext);
    const restarted = restart ? await restartClaudeDesktop() : null;
    return ok({ applied: true, baseUrl: base, file: r.file, restarted });
  } catch (e) {
    return bad((e as Error).message);
  }
}
