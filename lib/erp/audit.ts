import "server-only";
import { db } from "./db";
import type { Viewer } from "./access";

/**
 * Audit trail. Every AI answer, tool call, report, recommendation and
 * approval decision is written here, with the data scopes it touched.
 */

export type ActorType = "ai" | "user" | "system";
export type Outcome = "read" | "proposed" | "approved" | "declined" | "denied" | "executed" | "error";

export type AuditEntry = {
  id: number;
  at: string;
  actor_type: ActorType;
  actor_name: string;
  user_id: number | null;
  action: string;
  data_scopes: string;
  outcome: Outcome;
  detail: string | null;
};

export const AI_NAME = "Buzz AI";

export async function audit(e: {
  actor: ActorType;
  viewer?: Viewer | null;
  action: string;
  scopes?: string[];
  outcome: Outcome;
  detail?: unknown;
}) {
  const name = e.actor === "ai" ? AI_NAME : e.actor === "user" ? (e.viewer?.name ?? "Unknown") : "System";
  await db()
    .prepare("INSERT INTO audit_log (at, actor_type, actor_name, user_id, action, data_scopes, outcome, detail) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .run(
      new Date().toISOString(),
      e.actor,
      name,
      e.viewer?.userId ?? null,
      e.action.slice(0, 300),
      [...new Set(e.scopes ?? [])].join(", "),
      e.outcome,
      e.detail === undefined ? null : JSON.stringify(e.detail).slice(0, 8000),
    );
}

export type AuditFilter = "all" | "ai" | "approvals" | "access";

export async function listAudit(filter: AuditFilter = "all", limit = 200, offset = 0): Promise<{ rows: AuditEntry[]; total: number }> {
  const where =
    filter === "ai"
      ? "actor_type = 'ai'"
      : filter === "approvals"
        ? "outcome IN ('proposed','approved','declined','executed')"
        : filter === "access"
          ? "outcome IN ('read','denied')"
          : "1=1";
  const rows = await db().prepare(`SELECT * FROM audit_log WHERE ${where} ORDER BY id DESC LIMIT ? OFFSET ?`).all(limit, offset) as AuditEntry[];
  const total = (await db().prepare(`SELECT COUNT(*) AS n FROM audit_log WHERE ${where}`).get() as { n: number }).n;
  return { rows, total };
}
