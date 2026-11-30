import { requireAdmin, ok } from "@/server/admin";
import { listEvents } from "@/server/events";
import { recentRequests } from "@/server/usage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/admin/logs?kind=events|requests&level=&source=&q=&limit= */
export async function GET(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const p = new URL(req.url).searchParams;
  const limit = Math.min(Number(p.get("limit")) || 200, 500);
  if (p.get("kind") === "requests") {
    const errorsOnly = p.get("level") === "error" || p.get("level") === "warn";
    const q = (p.get("q") || "").toLowerCase();
    const rows = recentRequests(errorsOnly || q ? 2000 : limit).filter((r) => (!errorsOnly || r.status !== "ok") && (!q || JSON.stringify(r).toLowerCase().includes(q)));
    return ok(rows.slice(0, limit));
  }
  return ok(listEvents({ level: p.get("level") || undefined, source: p.get("source") || undefined, q: p.get("q") || undefined, limit }));
}
