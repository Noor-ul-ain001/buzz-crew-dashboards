import "server-only";
import { z } from "zod";
import { db, tx } from "./db";
import { assertCan, type Viewer } from "./access";
import { audit } from "./audit";
import { addDays, iso, todayDate } from "./dates";

/**
 * Human approval. The AI and the rule engine can only *propose* actions.
 * Nothing changes in the ERP until a manager with governance access approves.
 *
 * Sensitive kinds (salary changes, warnings, termination) are different:
 * the system never carries them out, approved or not. Approving one only
 * records the decision; a person has to act on it outside the system.
 */

const id = z.number().int().positive();

export const actionSchemas = {
  reassign_tasks: z.object({ task_ids: z.array(id).min(1).max(20), from_employee_id: id, to_employee_id: id }),
  reschedule_task: z.object({ task_id: id, new_due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
  create_follow_up_task: z.object({ assignee_id: id, title: z.string().min(3).max(140), due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), priority: z.enum(["Low", "Normal", "High", "Urgent"]).default("Normal") }),
  reassign_leads: z.object({ lead_ids: z.array(id).min(1).max(20), from_employee_id: id, to_employee_id: id }),
  payment_reminder: z.object({ invoice_number: z.string().min(3) }),
  // Sensitive: recorded only, never executed
  salary_change: z.object({ employee_id: id, note: z.string().max(500).optional() }),
  disciplinary_warning: z.object({ employee_id: id, note: z.string().max(500).optional() }),
  termination: z.object({ employee_id: id, note: z.string().max(500).optional() }),
} as const;

export type ActionKind = keyof typeof actionSchemas;
export const SENSITIVE_KINDS: ActionKind[] = ["salary_change", "disciplinary_warning", "termination"];
export const ACTION_KINDS = Object.keys(actionSchemas) as ActionKind[];

export const kindLabel: Record<ActionKind, string> = {
  reassign_tasks: "Reassign tasks",
  reschedule_task: "Reschedule task",
  create_follow_up_task: "Follow-up task",
  reassign_leads: "Reassign leads",
  payment_reminder: "Payment reminder",
  salary_change: "Salary change",
  disciplinary_warning: "Warning",
  termination: "Termination",
};

export type Approval = {
  id: number;
  kind: ActionKind;
  title: string;
  rationale: string;
  payload: Record<string, unknown>;
  department: string | null;
  subject: { id: number; name: string; avatar: string } | null;
  target: { id: number; name: string; avatar: string } | null;
  sensitive: boolean;
  source: "ai" | "rules";
  status: "pending" | "approved" | "declined";
  created_at: string;
  decided_at: string | null;
  decided_by: string | null;
  decision_note: string | null;
  execution_result: string | null;
};

const emp = async (eid: number) =>
  await db().prepare("SELECT e.id, e.name, e.avatar, d.name AS department FROM employees e JOIN departments d ON d.id = e.department_id WHERE e.id = ?").get(eid) as
    | { id: number; name: string; avatar: string; department: string }
    | undefined;

/** Checks a proposal against the live data so nothing stale or invented gets filed. */
async function validate(kind: ActionKind, payload: Record<string, unknown>): Promise<{ subject?: number; target?: number; department?: string }> {
  const d = db();
  switch (kind) {
    case "reassign_tasks": {
      const p = actionSchemas.reassign_tasks.parse(payload);
      const from = await emp(p.from_employee_id);
      const to = await emp(p.to_employee_id);
      if (!from || !to) throw new Error("Unknown employee id.");
      if (from.id === to.id) throw new Error("From and to are the same person.");
      const rows = await d.prepare(`SELECT id, assignee_id, status FROM tasks WHERE id IN (${p.task_ids.map(() => "?").join(",")})`).all(...p.task_ids) as { id: number; assignee_id: number; status: string }[];
      if (rows.length !== p.task_ids.length) throw new Error("Some task ids do not exist.");
      if (rows.some((r) => r.assignee_id !== from.id)) throw new Error(`Every task must currently be assigned to ${from.name}.`);
      if (rows.some((r) => r.status === "done")) throw new Error("Completed tasks cannot be reassigned.");
      return { subject: from.id, target: to.id, department: from.department };
    }
    case "reschedule_task": {
      const p = actionSchemas.reschedule_task.parse(payload);
      const t = await d.prepare("SELECT t.assignee_id FROM tasks t WHERE t.id = ? AND t.status != 'done'").get(p.task_id) as { assignee_id: number } | undefined;
      if (!t) throw new Error("Task not found or already done.");
      if (p.new_due_date < iso(todayDate())) throw new Error("The new due date is in the past.");
      return { subject: t.assignee_id, department: (await emp(t.assignee_id))?.department };
    }
    case "create_follow_up_task": {
      const p = actionSchemas.create_follow_up_task.parse(payload);
      const who = await emp(p.assignee_id);
      if (!who) throw new Error("Unknown employee id.");
      return { subject: who.id, department: who.department };
    }
    case "reassign_leads": {
      const p = actionSchemas.reassign_leads.parse(payload);
      const from = await emp(p.from_employee_id);
      const to = await emp(p.to_employee_id);
      if (!from || !to) throw new Error("Unknown employee id.");
      const isAgent = await d.prepare("SELECT is_sales_agent FROM employees WHERE id = ?").get(to.id) as { is_sales_agent: number };
      if (!isAgent.is_sales_agent) throw new Error(`${to.name} is not a sales agent.`);
      const rows = await d.prepare(`SELECT agent_id, stage FROM leads WHERE id IN (${p.lead_ids.map(() => "?").join(",")})`).all(...p.lead_ids) as { agent_id: number; stage: string }[];
      if (rows.length !== p.lead_ids.length || rows.some((r) => r.agent_id !== from.id)) throw new Error(`Every lead must exist and belong to ${from.name}.`);
      if (rows.some((r) => r.stage === "won" || r.stage === "lost")) throw new Error("Closed leads cannot be reassigned.");
      return { subject: from.id, target: to.id, department: "Sales" };
    }
    case "payment_reminder": {
      const p = actionSchemas.payment_reminder.parse(payload);
      const inv = await d.prepare("SELECT status FROM invoices WHERE number = ?").get(p.invoice_number) as { status: string } | undefined;
      if (!inv) throw new Error("Unknown invoice.");
      if (inv.status === "paid") throw new Error("That invoice is already paid.");
      return { department: "Finance" };
    }
    default: {
      const p = actionSchemas[kind].parse(payload) as { employee_id: number };
      const who = await emp(p.employee_id);
      if (!who) throw new Error("Unknown employee id.");
      return { subject: who.id, department: who.department };
    }
  }
}

export async function propose(
  by: { source: "ai" | "rules"; viewer?: Viewer | null },
  p: { kind: ActionKind; title: string; rationale: string; payload: Record<string, unknown>; fingerprint?: string },
): Promise<{ id: number; duplicate: boolean; status: string; sensitive: boolean }> {
  if (by.viewer) assertCan(by.viewer, "governance");
  const parsed = actionSchemas[p.kind].parse(p.payload) as Record<string, unknown>;
  const info = await validate(p.kind, parsed);
  const sensitive = SENSITIVE_KINDS.includes(p.kind);
  const fingerprint = p.fingerprint ?? `${p.kind}:${JSON.stringify(parsed)}`;

  // The same suggestion is never filed twice, and one that was declined stays declined.
  const existing = await db().prepare("SELECT id, status FROM approvals WHERE fingerprint = ?").get(fingerprint) as { id: number; status: string } | undefined;
  if (existing) return { id: existing.id, duplicate: true, status: existing.status, sensitive };

  const res = await db()
    .prepare(
      `INSERT INTO approvals (kind, title, rationale, payload, department, subject_employee_id, target_employee_id, sensitive, source, fingerprint, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(p.kind, p.title.slice(0, 160), p.rationale.slice(0, 1200), JSON.stringify(parsed), info.department ?? null, info.subject ?? null, info.target ?? null, sensitive ? 1 : 0, by.source, fingerprint, new Date().toISOString());
  const newId = Number(res.lastInsertRowid);
  await audit({
    actor: by.source === "ai" ? "ai" : "system",
    viewer: by.viewer,
    action: `Proposed: ${p.title}${sensitive ? " (sensitive, record only)" : ""}`,
    scopes: ["governance", p.kind.includes("lead") ? "sales" : p.kind === "payment_reminder" ? "finance" : "tasks"],
    outcome: "proposed",
    detail: { approval_id: newId, kind: p.kind, payload: parsed },
  });
  return { id: newId, duplicate: false, status: "pending", sensitive };
}

/** Carries out an approved, non-sensitive action. Runs inside the decision's transaction. */
async function execute(a: { kind: ActionKind; payload: Record<string, unknown> }, v: Viewer): Promise<string> {
  const d = db();
  switch (a.kind) {
    case "reassign_tasks": {
      const p = actionSchemas.reassign_tasks.parse(a.payload);
      const ids = p.task_ids;
      const r = await d.prepare(`UPDATE tasks SET assignee_id = ? WHERE assignee_id = ? AND status != 'done' AND id IN (${ids.map(() => "?").join(",")})`).run(p.to_employee_id, p.from_employee_id, ...ids);
      return `${r.changes} of ${ids.length} task(s) moved to ${(await emp(p.to_employee_id))?.name}.`;
    }
    case "reschedule_task": {
      const p = actionSchemas.reschedule_task.parse(a.payload);
      const r = await d.prepare("UPDATE tasks SET due_date = ? WHERE id = ? AND status != 'done'").run(p.new_due_date, p.task_id);
      return r.changes ? `Due date moved to ${p.new_due_date}.` : "Task was already done; nothing changed.";
    }
    case "create_follow_up_task": {
      const p = actionSchemas.create_follow_up_task.parse(a.payload);
      await d.prepare("INSERT INTO tasks (title, assignee_id, status, priority, due_date, created_at) VALUES (?, ?, 'todo', ?, ?, ?)").run(p.title, p.assignee_id, p.priority, p.due_date, iso(todayDate()));
      return `Task created for ${(await emp(p.assignee_id))?.name}.`;
    }
    case "reassign_leads": {
      const p = actionSchemas.reassign_leads.parse(a.payload);
      const ids = p.lead_ids;
      const r = await d.prepare(`UPDATE leads SET agent_id = ?, updated_at = ? WHERE agent_id = ? AND stage NOT IN ('won','lost') AND id IN (${ids.map(() => "?").join(",")})`).run(p.to_employee_id, iso(todayDate()), p.from_employee_id, ...ids);
      return `${r.changes} lead(s) moved to ${(await emp(p.to_employee_id))?.name}.`;
    }
    case "payment_reminder": {
      const p = actionSchemas.payment_reminder.parse(a.payload);
      // Finance if the company has one, otherwise the executive team.
      const fin = await d.prepare("SELECT head_id FROM departments WHERE name IN ('Finance', 'Executive') AND head_id IS NOT NULL ORDER BY name = 'Finance' DESC LIMIT 1").get() as { head_id: number };
      await d.prepare("INSERT INTO tasks (title, assignee_id, status, priority, due_date, created_at) VALUES (?, ?, 'todo', 'High', ?, ?)").run(
        `Send payment reminder for ${p.invoice_number} (approved by ${v.name})`,
        fin.head_id,
        iso(addDays(todayDate(), 1)),
        iso(todayDate()),
      );
      return `Reminder task created for ${(await emp(fin.head_id))?.name}.`;
    }
    default:
      // Unreachable for sensitive kinds; kept as a hard stop.
      throw new Error("This kind of action is never executed by the system.");
  }
}

export function decide(v: Viewer, approvalId: number, decision: "approved" | "declined", note?: string) {
  assertCan(v, "governance");
  return tx(async () => {
    const row = await db().prepare("SELECT * FROM approvals WHERE id = ?").get(approvalId) as
      | { id: number; kind: ActionKind; title: string; payload: string; status: string; sensitive: number }
      | undefined;
    if (!row) throw new Error("Approval not found.");
    if (row.status !== "pending") throw new Error(`Already ${row.status}.`);
    const payload = JSON.parse(row.payload) as Record<string, unknown>;

    let result: string | null = null;
    if (decision === "approved") {
      if (row.sensitive) {
        result = "Decision recorded only. The system never changes salaries, issues warnings or ends employment; HR must act on this in person.";
      } else {
        await validate(row.kind, payload); // the data may have moved since it was proposed
        result = await execute({ kind: row.kind, payload }, v);
      }
    }
    await db()
      .prepare("UPDATE approvals SET status = ?, decided_at = ?, decided_by = ?, decision_note = ?, execution_result = ? WHERE id = ?")
      .run(decision, new Date().toISOString(), v.userId, note?.slice(0, 500) ?? null, result, approvalId);
    await audit({
      actor: "user",
      viewer: v,
      action: `${decision === "approved" ? "Approved" : "Declined"}: ${row.title}`,
      scopes: ["governance"],
      outcome: decision,
      detail: { approval_id: approvalId, kind: row.kind, result },
    });
    if (decision === "approved" && !row.sensitive && result) {
      await audit({ actor: "system", viewer: v, action: `Executed: ${row.title}. ${result}`, scopes: ["tasks"], outcome: "executed", detail: { approval_id: approvalId } });
    }
    return { status: decision, result };
  });
}

type ApprovalRow = Omit<Approval, "payload" | "sensitive" | "subject" | "target" | "decided_by"> & {
  payload: string;
  sensitive: number;
  s_id: number | null;
  s_name: string | null;
  s_avatar: string | null;
  t_id: number | null;
  t_name: string | null;
  t_avatar: string | null;
  decider: string | null;
};

export async function listApprovals(v: Viewer, opts: { status?: "pending" | "decided" | "all"; limit?: number } = {}): Promise<Approval[]> {
  assertCan(v, "governance");
  const where = opts.status === "pending" ? "a.status = 'pending'" : opts.status === "decided" ? "a.status != 'pending'" : "1=1";
  const rows = await db()
    .prepare(
      `SELECT a.*, s.id AS s_id, s.name AS s_name, s.avatar AS s_avatar, t.id AS t_id, t.name AS t_name, t.avatar AS t_avatar, de.name AS decider
       FROM approvals a LEFT JOIN employees s ON s.id = a.subject_employee_id LEFT JOIN employees t ON t.id = a.target_employee_id
       LEFT JOIN users u ON u.id = a.decided_by LEFT JOIN employees de ON de.id = u.employee_id
       WHERE ${where} ORDER BY a.status = 'pending' DESC, a.created_at DESC LIMIT ?`,
    )
    .all(opts.limit ?? 100) as ApprovalRow[];
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    title: r.title,
    rationale: r.rationale,
    payload: JSON.parse(r.payload),
    department: r.department,
    subject: r.s_id ? { id: r.s_id, name: r.s_name!, avatar: r.s_avatar! } : null,
    target: r.t_id ? { id: r.t_id, name: r.t_name!, avatar: r.t_avatar! } : null,
    sensitive: !!r.sensitive,
    source: r.source,
    status: r.status,
    created_at: r.created_at,
    decided_at: r.decided_at,
    decided_by: r.decider,
    decision_note: r.decision_note,
    execution_result: r.execution_result,
  }));
}
