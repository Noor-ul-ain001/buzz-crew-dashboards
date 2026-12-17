import "server-only";
import { AccessDenied, assertCan, type Viewer } from "./access";
import { audit } from "./audit";
import { db, tx } from "./db";
import { managerIds, notify } from "./notify";
import { log, updateTask, type PersonRef } from "./work";

/*
 * Work reports: an employee reports progress, a finished task, a blocker or an
 * issue. HR and the COO are notified the moment it's sent (bell + pop-up) and
 * see it in "Employee reports"; when they acknowledge it, the employee is told.
 */

export type ReportKind = "update" | "done" | "blocker" | "issue";
export const REPORT_KINDS: ReportKind[] = ["update", "done", "blocker", "issue"];
export const reportLabel: Record<ReportKind, string> = {
  update: "Progress update",
  done: "Task completed",
  blocker: "Blocked, need help",
  issue: "Issue or concern",
};

export type WorkReport = {
  id: number;
  kind: ReportKind;
  body: string;
  at: string;
  progress: number | null;
  task: { id: number; title: string; status: string } | null;
  person: PersonRef;
  ack: { by: string; at: string; note: string | null } | null;
};

const isManager = (v: Viewer) => v.role === "hr" || v.role === "coo";

/** Where each role reads reports. */
const reportsPath = { coo: "/coo/updates", hr: "/hr/reports", employee: "/crew/reports" } as const;

const SELECT = `
  SELECT r.id, r.kind, r.body, r.created_at, r.progress, r.ack_at, r.ack_note,
    t.id AS t_id, t.title AS t_title, t.status AS t_status,
    e.id AS eid, e.name, e.job_title, d.name AS department, e.avatar,
    k.name AS ack_name
  FROM work_reports r
  JOIN employees e ON e.id = r.employee_id JOIN departments d ON d.id = e.department_id
  LEFT JOIN tasks t ON t.id = r.task_id
  LEFT JOIN employees k ON k.id = r.ack_by`;

function toReport(r: Record<string, unknown>): WorkReport {
  return {
    id: r.id as number,
    kind: r.kind as ReportKind,
    body: r.body as string,
    at: r.created_at as string,
    progress: r.progress == null ? null : Number(r.progress),
    task: r.t_id ? { id: r.t_id as number, title: r.t_title as string, status: r.t_status as string } : null,
    person: { id: r.eid as number, name: r.name as string, job_title: r.job_title as string, department: r.department as string, avatar: r.avatar as string },
    ack: r.ack_at ? { by: (r.ack_name as string) ?? "HR", at: r.ack_at as string, note: (r.ack_note as string) ?? null } : null,
  };
}

const excerpt = (s: string, n = 140) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

export type NewReport = { kind: string; body: string; taskId?: number | null; progress?: number | null };

/** An employee sends a report. A linked task is moved to match; HR and the COO are notified at once. */
export async function submitReport(v: Viewer, input: NewReport): Promise<WorkReport> {
  assertCan(v, "tasks");
  const kind = REPORT_KINDS.includes(input.kind as ReportKind) ? (input.kind as ReportKind) : null;
  if (!kind) throw new Error("Pick what kind of report this is.");
  const body = input.body.trim().slice(0, 2000);
  if (body.length < 3) throw new Error("Write a few words about it.");

  const task = input.taskId
    ? (await db().prepare("SELECT id, title, assignee_id FROM tasks WHERE id = ?").get(input.taskId) as { id: number; title: string; assignee_id: number } | undefined)
    : undefined;
  if (input.taskId && !task) throw new Error("That task no longer exists.");
  if (task && task.assignee_id !== v.employeeId) throw new AccessDenied("tasks", v.role);
  if (kind === "done" && !task) throw new Error("Pick the task you completed.");
  const progress =
    kind === "done" ? 100 : task && input.progress != null && Number.isFinite(Number(input.progress)) ? Math.max(0, Math.min(100, Math.round(Number(input.progress)))) : null;

  const id = await tx(async () => {
    // Keep the task board in step with what was reported.
    if (task && kind === "done") await updateTask(v, task.id, { status: "done" });
    else if (task && progress != null) await updateTask(v, task.id, { progress });

    const rid = Number(
      (await db()
        .prepare("INSERT INTO work_reports (employee_id, kind, task_id, progress, body, created_at) VALUES (?, ?, ?, ?, ?, ?)")
        .run(v.employeeId, kind, task?.id ?? null, progress, body, new Date().toISOString())).lastInsertRowid,
    );

    const on = task ? ` “${task.title}”` : "";
    const title =
      kind === "blocker"
        ? `${v.name} is blocked${task ? ` on${on}` : ""} and needs help`
        : kind === "issue"
          ? `${v.name} raised an issue${task ? ` about${on}` : ""}`
          : kind === "done"
            ? `${v.name} completed${on}`
            : `${v.name} posted an update${task ? ` on${on}` : ""}${progress != null ? ` (${progress}%)` : ""}`;
    await log(v.employeeId, v.employeeId, "report", `${title}: ${excerpt(body, 120)}`, task?.id ?? null);
    await notify(await managerIds(), { actorId: v.employeeId, kind: "report", title, body: excerpt(body), href: (role) => `${reportsPath[role]}?r=${rid}` });
    await audit({ actor: "user", viewer: v, action: `Sent a work report (${reportLabel[kind]})`, scopes: ["tasks"], outcome: "executed", detail: { report_id: rid } });
    return rid;
  });
  return (await getReport(id))!;
}

async function getReport(id: number): Promise<WorkReport | null> {
  const r = await db().prepare(`${SELECT} WHERE r.id = ?`).get(id) as Record<string, unknown> | undefined;
  return r ? toReport(r) : null;
}

/** Reports the viewer may read: everyone's for HR and the COO, their own for employees. Newest first. */
export async function listReports(v: Viewer, limit = 200): Promise<WorkReport[]> {
  assertCan(v, "tasks");
  const own = isManager(v) ? null : v.employeeId;
  return (await db().prepare(`${SELECT} WHERE (?::text IS NULL OR r.employee_id = ?) ORDER BY r.id DESC LIMIT ?`).all(own, own, limit) as Record<string, unknown>[]).map(toReport);
}

/** HR or the COO marks a report as seen (with an optional note); the employee is notified. */
export async function acknowledgeReport(v: Viewer, id: number, note?: string): Promise<WorkReport> {
  if (!isManager(v)) throw new AccessDenied("tasks", v.role);
  const r = await getReport(id);
  if (!r) throw new Error("That report no longer exists.");
  if (r.ack) return r;
  const clean = note?.trim().slice(0, 500) || null;
  await tx(async () => {
    await db().prepare("UPDATE work_reports SET ack_by = ?, ack_at = ?, ack_note = ? WHERE id = ? AND ack_at IS NULL").run(v.employeeId, new Date().toISOString(), clean, id);
    await notify([r.person.id], {
      actorId: v.employeeId,
      kind: "report_ack",
      title: `${v.name} saw your report${r.task ? ` on “${r.task.title}”` : ""}`,
      body: clean ?? excerpt(r.body),
      href: (role) => `${reportsPath[role]}?r=${id}`,
    });
    await audit({ actor: "user", viewer: v, action: `Acknowledged ${r.person.name}'s work report`, scopes: ["tasks"], outcome: "executed", detail: { report_id: id } });
  });
  return (await getReport(id))!;
}

/** Reports nobody has acknowledged yet (for the HR and COO menu badge). */
export async function unacknowledgedReports(v: Viewer): Promise<number> {
  if (!isManager(v)) return 0;
  return (await db().prepare("SELECT COUNT(*) AS n FROM work_reports WHERE ack_at IS NULL").get() as { n: number }).n;
}
