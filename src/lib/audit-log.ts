import { getCollection } from "./db";
import { log, logFailure } from "./logger";

/**
 * Admin audit trail (collection `admin_audit_log`). Fire-and-forget: a logging failure
 * never blocks the admin's request. Without a database the entry goes to the server log only.
 */
export function recordAdminAction(entry: {
  actorEmail: string;
  actorRole?: string;
  action: string;
  target: string;
  details?: Record<string, unknown>;
  ip?: string | null;
}): void {
  getCollection("admin_audit_log")
    .then((col) => {
      if (!col) {
        log.info("audit-log", { message: `[audit] ${entry.actorEmail} ${entry.action} ${entry.target}` });
        return;
      }
      return col.insertOne({
        id: Date.now() + Math.floor(Math.random() * 1000),
        actorEmail: entry.actorEmail,
        actorRole: entry.actorRole || null,
        action: entry.action.slice(0, 20),
        target: entry.target.slice(0, 255),
        details: entry.details ?? null,
        ip: entry.ip || null,
        createdAt: new Date(),
      });
    })
    .catch(logFailure("audit.record_failed", { action: entry.action }));
}

export async function getAuditLog(limit = 200): Promise<
  { id: number; actorEmail: string; actorRole: string | null; action: string; target: string; details: unknown; ip: string | null; createdAt: string }[]
> {
  const col = await getCollection("admin_audit_log");
  if (!col) return [];
  const rows = await col
    .find({})
    .sort({ createdAt: -1 })
    .limit(Math.min(Math.max(1, limit), 1000))
    .toArray();
  return rows.map((r, idx) => ({
    id: Number(r.id ?? idx + 1),
    actorEmail: String(r.actorEmail || ""),
    actorRole: r.actorRole ? String(r.actorRole) : null,
    action: String(r.action || ""),
    target: String(r.target || ""),
    details: r.details ?? null,
    ip: r.ip ? String(r.ip) : null,
    createdAt: new Date(r.createdAt || Date.now()).toISOString(),
  }));
}
