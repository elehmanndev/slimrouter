import { getDb, nowIso } from "./db";

/**
 * System events for the Logs page: what slimrouter did on its own (token refreshes, quota guard,
 * updates, model sync) or what went wrong outside a request. Kept for 30 days.
 */
export type EventLevel = "info" | "warn" | "error";

export function logEvent(level: EventLevel, source: string, message: string, connectionId: string | null = null) {
  try {
    getDb().prepare("INSERT INTO events (ts, level, source, message, connection_id) VALUES (?, ?, ?, ?, ?)").run(nowIso(), level, source, message.slice(0, 2000), connectionId);
  } catch {
    /* logging must never break the caller */
  }
  const line = `[${source}] ${message}`;
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
}

export interface EventRow { id: number; ts: string; level: EventLevel; source: string; message: string; connection_id: string | null }

export function listEvents(opts: { level?: string; source?: string; q?: string; limit?: number; before?: number }): EventRow[] {
  const where: string[] = [];
  const args: (string | number)[] = [];
  if (opts.level === "warn") where.push("level IN ('warn','error')");
  else if (opts.level === "error") where.push("level = 'error'");
  if (opts.source) { where.push("source = ?"); args.push(opts.source); }
  if (opts.q) { where.push("message LIKE ?"); args.push(`%${opts.q}%`); }
  if (opts.before) { where.push("id < ?"); args.push(opts.before); }
  const sql = `SELECT id, ts, level, source, message, connection_id FROM events ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY id DESC LIMIT ?`;
  return getDb().prepare(sql).all(...args, Math.min(opts.limit || 100, 500)) as unknown as EventRow[];
}

export function pruneEvents(days = 30) {
  getDb().prepare("DELETE FROM events WHERE ts < ?").run(new Date(Date.now() - days * 864e5).toISOString());
}
