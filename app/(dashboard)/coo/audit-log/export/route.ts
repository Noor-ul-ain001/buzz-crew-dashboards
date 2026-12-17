import { getViewer } from "@/lib/auth/viewer";
import { audit, listAudit } from "@/lib/erp/audit";
import { assertCan } from "@/lib/erp/access";

const csv = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** The full audit log as CSV. */
export async function GET() {
  const v = await getViewer();
  if (!v || v.role !== "coo") return new Response("Forbidden", { status: 403 });
  assertCan(v, "governance");
  const { rows } = await listAudit("all", 100_000);
  await audit({ actor: "user", viewer: v, action: "Exported the audit log", scopes: ["governance"], outcome: "read" });
  const head = ["id", "at", "actor_type", "actor_name", "action", "data_scopes", "outcome", "detail"];
  const body = rows.map((r) => [r.id, r.at, r.actor_type, r.actor_name, r.action, r.data_scopes, r.outcome, r.detail].map(csv).join(","));
  return new Response([head.join(","), ...body].join("\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="audit-log-${new Date().toISOString().slice(0, 10)}.csv"` },
  });
}
