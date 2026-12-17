import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { accessLevel, AccessDenied, type Scope, type Viewer } from "../erp/access";
import { ACTION_KINDS, actionSchemas, listApprovals, propose, SENSITIVE_KINDS, type ActionKind } from "../erp/approvals";
import { recommend, smartAlerts } from "../erp/intelligence";
import { allLeave, balances, myLeave } from "../erp/leave";
import * as q from "../erp/queries";
import { listReports, REPORT_KINDS, reportLabel } from "../erp/updates";
import { listLeads } from "../erp/business";
import { runReadonlySql, SCHEMA_GUIDE } from "./sql";
import { officeTime } from "../erp/dates";

/**
 * The assistant's tools. Each maps onto the ERP data layer, declares the
 * data scopes it touches (checked against the viewer's role before running,
 * and recorded in the audit log), and validates its input with zod.
 */

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const dept = z.string().min(2).max(40);

type ToolDef<S extends z.ZodTypeAny> = {
  description: string;
  scopes: Scope[];
  input: S;
  /** shown in the UI while the tool runs */
  label: string;
  run: (v: Viewer, input: z.infer<S>) => unknown;
};

const tool = <S extends z.ZodTypeAny>(d: ToolDef<S>) => d;

/** ISO timestamp -> local 'YYYY-MM-DD HH:MM' (the office's time zone). */
const localStamp = (at: string) => {
  const d = officeTime(at);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

export const TOOLS = {
  list_employees: tool({
    description: "List active employees with job title, department, manager and whether they are a sales agent. Optionally filter by department name.",
    scopes: ["people"],
    label: "Reading the employee directory",
    input: z.object({ department: dept.optional() }),
    run: (v, i) => q.listEmployees(v, i),
  }),
  find_employee: tool({
    description: "Find employees by full or partial name. Use this to turn a name in the question into an employee id.",
    scopes: ["people"],
    label: "Looking up an employee",
    input: z.object({ name: z.string().min(2) }),
    run: (v, i) => q.findEmployees(v, i.name),
  }),
  get_workload: tool({
    description:
      "Per-employee workload: open tasks, overdue tasks, tasks due today, high-priority open tasks, tasks completed in the last 30 days and on-time rate. Answers 'who has pending/overdue tasks', workload balance and productivity questions.",
    scopes: ["tasks", "people"],
    label: "Checking workload per employee",
    input: z.object({ department: dept.optional() }),
    run: (v, i) => q.workload(v, i),
  }),
  list_tasks: tool({
    description: "List individual tasks with assignee, project, priority, due date and days overdue. status: open (default), overdue, done or all.",
    scopes: ["tasks"],
    label: "Reading tasks",
    input: z.object({
      status: z.enum(["open", "overdue", "done", "all"]).optional(),
      assignee_id: z.number().int().optional(),
      department: dept.optional(),
      project: z.string().optional(),
      limit: z.number().int().min(1).max(200).optional(),
    }),
    run: (v, i) => q.listTasks(v, i),
  }),
  get_project_status: tool({
    description: "Project status: owner, client, due date, progress vs expected progress, days late, open and overdue tasks. Set only_delayed to get late or at-risk projects.",
    scopes: ["projects"],
    label: "Checking project status",
    input: z.object({ only_delayed: z.boolean().optional(), department: dept.optional() }),
    run: (v, i) => q.projectStatus(v, i),
  }),
  get_attendance_summary: tool({
    description: "Attendance per employee between two dates (default: last 14 days): present, late, absent, leave, remote, attendance rate. Also company totals.",
    scopes: ["attendance"],
    label: "Reading attendance records",
    input: z.object({ from: date.optional(), to: date.optional(), department: dept.optional() }),
    run: (v, i) => q.attendanceSummary(v, i),
  }),
  get_leave: tool({
    description:
      "Leave requests (annual, sick, casual) with dates, working days, reason and status (pending, approved, declined, cancelled), plus the year's leave balances. Employees see only their own; HR and the COO see everyone's.",
    scopes: ["attendance"],
    label: "Reading leave requests",
    input: z.object({
      status: z.enum(["pending", "approved", "declined", "cancelled"]).optional(),
      off_from: date.optional().describe("With off_to: only leave that overlaps this date range (e.g. who is off this week)."),
      off_to: date.optional(),
    }),
    run: async (v, i) => {
      const mine = v.role === "employee";
      const rows = (mine ? await myLeave(v, 60) : await allLeave(v, 200))
        .filter((r) => !i.status || r.status === i.status)
        .filter((r) => !i.off_from || (r.end_date >= i.off_from && r.start_date <= (i.off_to ?? i.off_from)));
      return {
        requests: rows.map((r) => ({
          id: r.id,
          employee: r.person.name,
          department: r.person.department,
          type: r.type,
          start: r.start_date,
          end: r.end_date,
          days: r.days,
          reason: r.reason,
          status: r.status,
          decided_by: r.decided_by,
          ...(r.original ? { came_back_early: { originally_until: r.original.end_date, original_days: r.original.days } } : {}),
        })),
        ...(mine ? { my_balances: await balances(v.employeeId) } : {}),
      };
    },
  }),
  get_employee_reports: tool({
    description:
      "Reports employees send from their dashboard: progress updates, tasks completed, blockers (need help) and issues/concerns, with the linked task, reported progress, and whether HR or the COO has acknowledged it. Use for 'who is blocked', 'what did the team report today', 'any unanswered issues'. Employees see only their own.",
    scopes: ["tasks"],
    label: "Reading employee reports",
    input: z.object({
      kind: z.enum(REPORT_KINDS as [string, ...string[]]).optional().describe("update, done, blocker or issue"),
      days: z.number().int().min(1).max(90).optional().describe("Look back this many days (default 7; 1 = today only)."),
      unacknowledged_only: z.boolean().optional(),
      employee_id: z.number().int().optional(),
    }),
    run: async (v, i) => {
      const since = new Date(Date.now() - ((i.days ?? 7) - 1) * 86_400_000);
      since.setHours(0, 0, 0, 0);
      const rows = (await listReports(v, 500)).filter(
        (r) =>
          new Date(r.at) >= since &&
          (!i.kind || r.kind === i.kind) &&
          (!i.unacknowledged_only || !r.ack) &&
          (!i.employee_id || r.person.id === i.employee_id),
      );
      const count = (k: string) => rows.filter((r) => r.kind === k).length;
      return {
        since: since.toISOString().slice(0, 10),
        totals: { all: rows.length, update: count("update"), done: count("done"), blocker: count("blocker"), issue: count("issue"), unacknowledged: rows.filter((r) => !r.ack).length },
        reports: rows.slice(0, 80).map((r) => ({
          id: r.id,
          at: localStamp(r.at),
          kind: reportLabel[r.kind],
          employee: r.person.name,
          employee_id: r.person.id,
          department: r.person.department,
          text: r.body,
          task: r.task ? `${r.task.title} (#${r.task.id}, ${r.task.status})` : null,
          progress: r.progress,
          acknowledged: r.ack ? `by ${r.ack.by}${r.ack.note ? `: ${r.ack.note}` : ""}` : false,
        })),
      };
    },
  }),
  get_attendance_today: tool({
    description: "Today's attendance: headcount, checked in, late, absent, on leave and the attendance rate.",
    scopes: ["attendance"],
    label: "Checking today's attendance",
    input: z.object({}),
    run: (v) => q.attendanceToday(v),
  }),
  get_unusual_attendance: tool({
    description: "Unusual attendance patterns: late-arrival streaks (last 7 days), repeated absences on the same weekday (last 5 weeks) and frequent absences (last 14 days).",
    scopes: ["attendance"],
    label: "Looking for unusual attendance",
    input: z.object({}),
    run: (v) => q.unusualAttendance(v),
  }),
  get_meetings_booked: tool({
    description:
      "Sales meetings booked per sales agent in a date range (default: this calendar week, Monday to today) with held, upcoming and no-shows, and the change vs the previous period of the same length.",
    scopes: ["sales"],
    label: "Counting meetings booked",
    input: z.object({ from: date.optional(), to: date.optional() }),
    run: (v, i) => q.meetingsBooked(v, i),
  }),
  get_leads: tool({
    description:
      "Individual leads with company name, industry, owner (client acquisition or lead generation), stage, deal value, last update and their meetings. Filter by owner name and/or stage. Use for 'which leads does X have', 'which deals are in proposal'.",
    scopes: ["sales"],
    label: "Reading leads",
    input: z.object({
      owner: z.string().max(60).optional().describe("Full or partial owner name"),
      stage: z.enum(["new", "contacted", "meeting", "proposal", "won", "lost", "open"]).optional().describe("'open' = not won or lost"),
    }),
    run: async (v, i) => {
      const rows = (await listLeads(v)).filter(
        (l) =>
          (!i.owner || l.agent.name.toLowerCase().includes(i.owner.toLowerCase())) &&
          (!i.stage || (i.stage === "open" ? !["won", "lost"].includes(l.stage) : l.stage === i.stage)),
      );
      return {
        count: rows.length,
        open_value: rows.filter((l) => !["won", "lost"].includes(l.stage)).reduce((a, l) => a + l.value, 0),
        leads: rows.slice(0, 60).map((l) => ({
          company: l.company,
          industry: l.industry,
          owner: l.agent.name,
          stage: l.stage,
          value: l.value,
          updated: l.updated_at,
          meetings: l.meetings.map((m) => `${m.scheduled_for}${m.outcome ? ` (${m.outcome})` : " (upcoming)"}`),
        })),
      };
    },
  }),
  get_sales_pipeline: tool({
    description: "Sales pipeline: leads and value by stage, and per agent open leads, open value, won, lost and win rate.",
    scopes: ["sales"],
    label: "Reading the sales pipeline",
    input: z.object({}),
    run: (v) => q.salesPipeline(v),
  }),
  get_revenue: tool({
    description: "Monthly revenue for the last N months (default 6): invoiced (by issue date) and collected (cash received). Also month-to-date vs the same days of last month. Confidential.",
    scopes: ["finance"],
    label: "Reading revenue",
    input: z.object({ months: z.number().int().min(1).max(24).optional() }),
    run: (v, i) => q.revenue(v, i),
  }),
  get_pending_payments: tool({
    description: "Unpaid and part-paid client invoices with outstanding amount and days overdue. Confidential.",
    scopes: ["finance"],
    label: "Checking pending client payments",
    input: z.object({ overdue_only: z.boolean().optional(), min_days_overdue: z.number().int().min(0).optional() }),
    run: (v, i) => q.pendingPayments(v, i),
  }),
  get_payroll: tool({
    description: "Monthly salaries per employee and the payroll total. Confidential: use only when the question needs salary figures.",
    scopes: ["payroll"],
    label: "Reading payroll (confidential)",
    input: z.object({ department: dept.optional() }),
    run: (v, i) => q.payroll(v, i),
  }),
  get_workflow_performance: tool({
    description: "Business workflows (lead follow-up, invoice approval, ticket triage, ...): average hours vs SLA over the last 14 days, SLA breach rate, trend vs the prior 14 days, open and failed runs.",
    scopes: ["workflows"],
    label: "Measuring workflow performance",
    input: z.object({}),
    run: (v) => q.workflowPerformance(v),
  }),
  get_department_performance: tool({
    description: "Per department for a date range (default last 7 days): headcount, tasks completed, on-time rate, open and overdue tasks, attendance rate, late arrivals.",
    scopes: ["tasks", "attendance", "people"],
    label: "Comparing departments",
    input: z.object({ from: date.optional(), to: date.optional() }),
    run: (v, i) => q.departmentPerformance(v, i),
  }),
  get_smart_alerts: tool({
    description: "Current smart alerts: late projects, people with many overdue tasks, unusual attendance, overdue client payments and workflows missing their SLA, with severity.",
    scopes: ["tasks", "attendance", "finance", "workflows"],
    label: "Collecting smart alerts",
    input: z.object({}),
    run: (v) => smartAlerts(v),
  }),
  get_recommendations: tool({
    description:
      "Rule-based recommendations: workload imbalances, sales agents near capacity, overdue payments, delayed projects and slow workflows, ranked by priority. Concrete changes it finds are filed as pending approvals.",
    scopes: ["tasks", "sales", "finance", "workflows", "governance"],
    label: "Working out recommendations",
    input: z.object({}),
    run: (v) => recommend(v),
  }),
  list_approvals: tool({
    description: "Proposals waiting for (or already given) a management decision.",
    scopes: ["governance"],
    label: "Reading the approval queue",
    input: z.object({ status: z.enum(["pending", "decided", "all"]).optional() }),
    run: async (v, i) => (await listApprovals(v, { status: i.status ?? "pending", limit: 50 })).map(({ subject, target, ...a }) => ({ ...a, subject: subject?.name, target: target?.name })),
  }),
  query_database: tool({
    description: `Run one read-only SELECT against the ERP database when no other tool answers the question. At most 200 rows. Prefer the specific tools.\n\n${SCHEMA_GUIDE}`,
    scopes: [],
    label: "Querying the ERP database",
    input: z.object({ sql: z.string().min(8).max(4000), purpose: z.string().max(200).optional() }),
    run: (v, i) => runReadonlySql(v, i.sql),
  }),
  propose_action: tool({
    description: `File a proposed action for a manager to approve. Nothing changes until a person approves it in Alerts & Approvals.
Kinds and payloads:
- reassign_tasks {task_ids:number[], from_employee_id, to_employee_id}
- reschedule_task {task_id, new_due_date:'YYYY-MM-DD'}
- create_follow_up_task {assignee_id, title, due_date, priority?}
- reassign_leads {lead_ids:number[], from_employee_id, to_employee_id}
- payment_reminder {invoice_number}
- salary_change / disciplinary_warning / termination {employee_id, note?}: SENSITIVE. Record-only; the system never carries these out even when approved. Only file one if the user explicitly asks you to.
Use real ids from other tools. Explain the reason in rationale.`,
    scopes: ["governance"],
    label: "Filing a proposal for approval",
    input: z.object({
      kind: z.enum(ACTION_KINDS as [ActionKind, ...ActionKind[]]),
      title: z.string().min(5).max(160),
      rationale: z.string().min(10).max(1200),
      payload: z.record(z.string(), z.unknown()),
    }),
    run: async (v, i) => {
      const r = await propose({ source: "ai", viewer: v }, i);
      const sensitive = SENSITIVE_KINDS.includes(i.kind);
      return r.duplicate
        ? { approval_id: r.id, filed: false, note: `An identical proposal already exists and is ${r.status}.` }
        : {
            approval_id: r.id,
            filed: true,
            status: "pending",
            note: sensitive
              ? "Filed as a record-only recommendation. The system will not change pay, issue warnings or end employment even if approved."
              : "Filed. It will only run after a manager approves it in Alerts & Approvals.",
          };
    },
  }),
} as const;

export type ToolName = keyof typeof TOOLS;

export const toolLabel = (name: string) => (TOOLS as Record<string, { label: string }>)[name]?.label ?? name;

/** Tool definitions for the Messages API, limited to what the viewer's role may use. */
export function toolsFor(v: Viewer): Anthropic.Beta.BetaTool[] {
  return (Object.entries(TOOLS) as [ToolName, ToolDef<z.ZodTypeAny>][])
    .filter(([name, t]) => (name === "query_database" ? v.role !== "employee" : t.scopes.every((s) => accessLevel(v, s) !== "none")))
    .map(([name, t]) => {
      const { $schema: _drop, ...schema } = z.toJSONSchema(t.input, { target: "draft-7" }) as Record<string, unknown>;
      void _drop;
      return { name, description: t.description, input_schema: schema as Anthropic.Beta.BetaTool.InputSchema };
    });
}

export type ToolOutcome = { ok: boolean; content: string; scopes: string[]; label: string; error?: string; denied?: boolean };

const MAX_RESULT_CHARS = 40_000;

export async function runTool(v: Viewer, name: string, raw: unknown): Promise<ToolOutcome> {
  const t = (TOOLS as Record<string, ToolDef<z.ZodTypeAny>>)[name];
  if (!t) return { ok: false, content: `Unknown tool ${name}.`, scopes: [], label: name, error: "unknown tool" };
  const parsed = t.input.safeParse(raw ?? {});
  if (!parsed.success) {
    return { ok: false, content: `Invalid input: ${z.prettifyError(parsed.error)}`, scopes: t.scopes, label: t.label, error: "invalid input" };
  }
  try {
    for (const s of t.scopes) if (accessLevel(v, s) === "none") throw new AccessDenied(s, v.role);
    if (name === "propose_action") {
      const p = parsed.data as { kind: ActionKind; payload: unknown };
      const check = actionSchemas[p.kind].safeParse(p.payload);
      if (!check.success) return { ok: false, content: `Invalid payload for ${p.kind}: ${z.prettifyError(check.error)}`, scopes: t.scopes, label: t.label, error: "invalid payload" };
    }
    let out = JSON.stringify(await t.run(v, parsed.data));
    if (out.length > MAX_RESULT_CHARS) out = `${out.slice(0, MAX_RESULT_CHARS)}… [truncated: narrow the question or filter further]`;
    const scopes = name === "query_database" ? ["sql query"] : t.scopes;
    return { ok: true, content: out, scopes, label: t.label };
  } catch (e) {
    const denied = e instanceof AccessDenied;
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, content: denied ? `Access denied: ${msg}` : `Error: ${msg}`, scopes: t.scopes, label: t.label, error: msg, denied };
  }
}
