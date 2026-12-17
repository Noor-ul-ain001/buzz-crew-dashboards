import "server-only";
import { assertCan, type Viewer } from "./access";
import { listApprovals } from "./approvals";
import { audit, AI_NAME } from "./audit";
import { db } from "./db";
import { addDays, fmtMonth, iso, monthEnd, officeDay, officeTime, parse, today, todayDate } from "./dates";
import { recommend, smartAlerts } from "./intelligence";
import { allLeave } from "./leave";
import { listReports as listWorkReports, reportLabel, type WorkReport } from "./updates";
import {
  attendanceSummary,
  companySnapshot,
  departmentPerformance,
  meetingsBooked,
  payroll,
  pendingPayments,
  projectStatus,
  revenue,
  salesPipeline,
  workflowPerformance,
  workload,
} from "./queries";
import { writeNarrative } from "../ai/narrate";

/**
 * Automated reporting. A report is a JSON snapshot of live ERP numbers for a
 * period plus a short narrative (written by Claude when it is configured,
 * otherwise assembled from the same numbers). Reports are stored so they can
 * be compared and downloaded later.
 */

export type ReportKind = "daily" | "weekly" | "monthly";

export type Report = {
  id: number;
  kind: ReportKind;
  title: string;
  period_start: string;
  period_end: string;
  created_at: string;
  created_by: string;
  content: ReportContent;
  narrative: string | null;
};

export type Metric = { label: string; value: string; note?: string };
export type Section = { heading: string; rows: (string | number)[][]; columns: string[] };
export type ReportContent = {
  headline: Metric;
  metrics: Metric[];
  highlights: string[];
  chart: { label: string; value: number }[];
  sections: Section[];
};

const pkr = (n: number) => (n >= 1_000_000 ? `PKR ${(n / 1_000_000).toFixed(2)}M` : `PKR ${Math.round(n / 1000)}K`);
const sign = (n: number | null) => (n == null ? "n/a" : `${n > 0 ? "+" : ""}${n}%`);

/** Employee reports sent since a date (inclusive, local time). */
async function reportsSince(v: Viewer, from: string): Promise<WorkReport[]> {
  return (await listWorkReports(v, 500)).filter((r) => officeDay(r.at) >= from);
}

const clip = (s: string, n = 110) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

async function buildDaily(v: Viewer): Promise<Omit<Report, "id" | "created_at" | "created_by" | "narrative">> {
  const t = today();
  const sent = await reportsSince(v, t);
  const openBlockers = (await listWorkReports(v, 500)).filter((r) => (r.kind === "blocker" || r.kind === "issue") && !r.ack);
  const off = (await allLeave(v, 300)).filter((r) => r.status === "approved" && r.end_date >= t && r.start_date <= iso(addDays(todayDate(), 6)));
  const snap = await companySnapshot(v);
  const alerts = await smartAlerts(v);
  const { insights } = await recommend(v);
  const pending = await listApprovals(v, { status: "pending" });
  const delayed = await projectStatus(v, { only_delayed: true });
  const att14 = await attendanceSummary(v, { from: iso(addDays(todayDate(), -13)), to: t });
  const busiest = (await workload(v)).slice(0, 6);
  return {
    kind: "daily",
    title: "Daily Management Report",
    period_start: t,
    period_end: t,
    content: {
      headline: { label: "Attendance today", value: `${snap.attendance.rate}%`, note: `${snap.attendance.checked_in} of ${snap.attendance.headcount - snap.attendance.on_leave} in, ${snap.attendance.late} late` },
      metrics: [
        { label: "Overdue tasks", value: String(snap.overdue_tasks), note: `across ${snap.overdue_teams} teams` },
        { label: "Delayed projects", value: String(snap.delayed_projects) },
        { label: "Revenue MTD (collected)", value: pkr(snap.revenue.month_to_date.collected), note: `${sign(snap.revenue.month_to_date.collected_vs_last_month_pct)} vs same days last month` },
        { label: "Pending payments", value: pkr(snap.pending_payments.total), note: `${snap.pending_payments.invoices} invoices, ${pkr(snap.pending_payments.overdue)} overdue` },
        { label: "Meetings booked (7 days)", value: String(snap.meetings_last_7d.total), note: `${sign(snap.meetings_last_7d.change_pct)} vs prior 7 days` },
        { label: "Awaiting approval", value: String(pending.length) },
        { label: "Employee reports today", value: String(sent.length), note: `${openBlockers.length} blocker${openBlockers.length === 1 ? "" : "s"} or issues not yet answered` },
        { label: "On leave (next 7 days)", value: String(new Set(off.map((r) => r.person.id)).size), note: `${off.filter((r) => r.start_date <= t).length} off today` },
      ],
      highlights: [
        ...openBlockers.slice(0, 2).map((r) => `${r.person.name} reported: ${clip(r.body, 70)}`),
        ...alerts.filter((a) => a.severity === "high" && a.category !== "blocker").slice(0, 3).map((a) => a.title),
        ...insights.slice(0, 2).map((i) => i.title),
      ].slice(0, 5),
      chart: att14.people.length
        ? (
            await Promise.all(
              Array.from({ length: 7 }, async (_, i) => {
                const d = iso(addDays(todayDate(), i - 6));
                const r = await attendanceSummary(v, { from: d, to: d });
                return { label: d.slice(5), value: r.attendance_rate };
              }),
            )
          ).filter((x) => x.value > 0)
        : [],
      sections: [
        { heading: "Alerts", columns: ["Severity", "Alert", "Detail", "Department"], rows: alerts.slice(0, 12).map((a) => [a.severity, a.title, a.detail, a.department]) },
        { heading: "Delayed or at-risk projects", columns: ["Project", "Owner", "Due", "Progress", "Days late"], rows: delayed.map((p) => [p.name, p.owner.name, p.due_date, `${p.progress}% (plan ${p.expected_progress}%)`, p.days_late]) },
        { heading: "Heaviest workloads", columns: ["Employee", "Department", "Open", "Overdue"], rows: busiest.map((w) => [w.employee.name, w.employee.department, w.open, w.overdue]) },
        {
          heading: "Employee reports today",
          columns: ["Time", "Employee", "Type", "Report", "Task", "Seen"],
          rows: sent.map((r) => [officeTime(r.at).toTimeString().slice(0, 5), r.person.name, reportLabel[r.kind], clip(r.body), r.task?.title ?? "", r.ack ? `by ${r.ack.by}` : "not yet"]),
        },
        {
          heading: "Unanswered blockers and issues",
          columns: ["Reported", "Employee", "Department", "Type", "Report"],
          rows: openBlockers.map((r) => [officeDay(r.at), r.person.name, r.person.department, reportLabel[r.kind], clip(r.body)]),
        },
        {
          heading: "On leave (today and next 7 days)",
          columns: ["Employee", "Department", "Type", "From", "To", "Days"],
          rows: off.map((r) => [r.person.name, r.person.department, r.type, r.start_date, r.end_date, r.days]),
        },
        { heading: "Recommended priorities", columns: ["Area", "Recommendation", "Why"], rows: insights.slice(0, 6).map((i) => [i.area, i.title, i.detail]) },
        { heading: "Awaiting your approval", columns: ["Proposal", "Department", "Source"], rows: pending.map((p) => [p.title, p.department ?? "", p.source === "ai" ? "Buzz AI" : "Rules"]) },
      ],
    },
  };
}

async function buildWeekly(v: Viewer): Promise<Omit<Report, "id" | "created_at" | "created_by" | "narrative">> {
  const to = today();
  const from = iso(addDays(todayDate(), -6));
  const perf = await departmentPerformance(v, { from, to });
  const meetings = await meetingsBooked(v, { from, to });
  const flows = await workflowPerformance(v);
  const onTarget = perf.departments.filter((d) => d.overdue_tasks <= 3 && d.attendance_rate >= 90);
  const weekReports = await reportsSince(v, from);
  const byDept = new Map<string, { all: number; done: number; blocker: number; issue: number; people: Set<number> }>();
  for (const r of weekReports) {
    const d = byDept.get(r.person.department) ?? { all: 0, done: 0, blocker: 0, issue: 0, people: new Set<number>() };
    d.all++;
    d.people.add(r.person.id);
    if (r.kind === "done" || r.kind === "blocker" || r.kind === "issue") d[r.kind]++;
    byDept.set(r.person.department, d);
  }
  const best = [...perf.departments].sort((a, b) => b.tasks_completed - a.tasks_completed)[0];
  const worst = [...perf.departments].sort((a, b) => b.overdue_tasks - a.overdue_tasks)[0];
  return {
    kind: "weekly",
    title: "Weekly Department Performance",
    period_start: from,
    period_end: to,
    content: {
      headline: { label: "Departments on target", value: `${onTarget.length} / ${perf.departments.length}`, note: "≤3 overdue tasks and ≥90% attendance" },
      metrics: [
        { label: "Tasks completed", value: String(perf.departments.reduce((a, d) => a + d.tasks_completed, 0)) },
        { label: "Overdue tasks", value: String(perf.departments.reduce((a, d) => a + d.overdue_tasks, 0)) },
        { label: "Meetings booked", value: String(meetings.total), note: `${sign(meetings.change_pct)} vs prior week` },
        { label: "Workflows missing SLA", value: String(flows.filter((f) => f.underperforming).length) },
        { label: "Employee reports", value: String(weekReports.length), note: `${weekReports.filter((r) => r.kind === "blocker").length} blockers` },
      ],
      highlights: [
        best ? `${best.department} completed the most work (${best.tasks_completed} tasks)` : "",
        worst && worst.overdue_tasks ? `${worst.department} carries the most overdue work (${worst.overdue_tasks})` : "",
        meetings.agents[0] ? `${meetings.agents[0].agent.name} booked the most meetings (${meetings.agents[0].booked})` : "",
        ...flows.filter((f) => f.underperforming).map((f) => `${f.name} averages ${f.avg_hours_last_14d}h vs ${f.sla_hours}h SLA`),
      ].filter(Boolean),
      chart: perf.departments.map((d) => ({ label: d.department.slice(0, 3), value: d.on_time_rate })),
      sections: [
        {
          heading: "Departments",
          columns: ["Department", "Headcount", "Completed", "On time", "Open", "Overdue", "Attendance", "Late"],
          rows: perf.departments.map((d) => [d.department, d.headcount, d.tasks_completed, `${d.on_time_rate}%`, d.open_tasks, d.overdue_tasks, `${d.attendance_rate}%`, d.late_arrivals]),
        },
        {
          heading: "Employee reports by department",
          columns: ["Department", "Reports", "People reporting", "Completed", "Blockers", "Issues"],
          rows: [...byDept].sort((a, b) => b[1].all - a[1].all).map(([d, x]) => [d, x.all, x.people.size, x.done, x.blocker, x.issue]),
        },
        { heading: "Sales meetings", columns: ["Agent", "Booked", "Held", "Upcoming", "No-shows"], rows: meetings.agents.map((a) => [a.agent.name, a.booked, a.held, a.upcoming, a.no_shows]) },
        {
          heading: "Workflows",
          columns: ["Workflow", "Department", "Avg hours", "SLA", "Late runs", "Trend"],
          rows: flows.map((f) => [f.name, f.department, f.avg_hours_last_14d ?? "", `${f.sla_hours}h`, `${f.sla_breach_rate_pct}%`, sign(f.trend_pct)]),
        },
      ],
    },
  };
}

async function buildMonthly(v: Viewer): Promise<Omit<Report, "id" | "created_at" | "created_by" | "narrative">> {
  // The last full month, unless it's the 1st-3rd and nothing is in yet: always last month.
  const t = todayDate();
  const start = new Date(t.getFullYear(), t.getMonth() - 1, 1);
  const end = monthEnd(start);
  const rev = await revenue(v, { months: 12 });
  const month = rev.months.find((m) => m.month === iso(start).slice(0, 7));
  const prev = rev.months.find((m) => m.month === iso(new Date(start.getFullYear(), start.getMonth() - 1, 1)).slice(0, 7));
  const pay = await payroll(v);
  const pipe = await salesPipeline(v);
  const perf = await departmentPerformance(v, { from: iso(start), to: iso(end) });
  const att = await attendanceSummary(v, { from: iso(start), to: iso(end) });
  const outstanding = await pendingPayments(v);
  const growth = month && prev && prev.collected ? Math.round(((month.collected - prev.collected) / prev.collected) * 100) : null;
  const best = [...rev.months].sort((a, b) => b.collected - a.collected)[0];
  return {
    kind: "monthly",
    title: "Monthly Company Analytics",
    period_start: iso(start),
    period_end: iso(end),
    content: {
      headline: { label: `Revenue collected in ${fmtMonth(start)}`, value: pkr(month?.collected ?? 0), note: `${sign(growth)} vs previous month` },
      metrics: [
        { label: "Invoiced", value: pkr(month?.invoiced ?? 0) },
        { label: "Payroll / revenue", value: month?.collected ? `${Math.round((pay.monthly_total / month.collected) * 100)}%` : "n/a", note: `payroll ${pkr(pay.monthly_total)}` },
        { label: "Outstanding receivables", value: pkr(outstanding.total_outstanding), note: `${pkr(outstanding.overdue_outstanding)} overdue` },
        { label: "Attendance", value: `${att.attendance_rate}%`, note: `${att.late_arrivals} late arrivals` },
        { label: "Open pipeline", value: pkr(pipe.agents.reduce((a, x) => a + x.open_value, 0)) },
        { label: "Tasks completed", value: String(perf.departments.reduce((a, d) => a + d.tasks_completed, 0)) },
      ],
      highlights: [
        best && best.month === iso(start).slice(0, 7) ? "Best month of the last twelve" : `Best month this year: ${best?.month}`,
        month?.collected ? `Payroll is ${Math.round((pay.monthly_total / month.collected) * 100)}% of collected revenue` : "",
        `${outstanding.invoices.filter((i) => i.days_overdue > 0).length} invoices overdue`,
      ].filter(Boolean),
      chart: rev.months.map((m) => ({ label: m.month.slice(5), value: m.collected })),
      sections: [
        { heading: "Revenue by month", columns: ["Month", "Invoiced", "Collected"], rows: rev.months.map((m) => [m.month, pkr(m.invoiced), pkr(m.collected)]) },
        { heading: "Sales agents", columns: ["Agent", "Open leads", "Open value", "Won", "Lost", "Win rate"], rows: pipe.agents.map((a) => [a.agent.name, a.open_leads, pkr(a.open_value), a.won, a.lost, `${a.win_rate}%`]) },
        { heading: "Departments", columns: ["Department", "Completed", "On time", "Attendance"], rows: perf.departments.map((d) => [d.department, d.tasks_completed, `${d.on_time_rate}%`, `${d.attendance_rate}%`]) },
        { heading: "Receivables", columns: ["Invoice", "Client", "Outstanding", "Days overdue"], rows: outstanding.invoices.slice(0, 15).map((i) => [i.number, i.client, pkr(i.outstanding), i.days_overdue]) },
      ],
    },
  };
}

const builders: Record<ReportKind, (v: Viewer) => Promise<Omit<Report, "id" | "created_at" | "created_by" | "narrative">>> = {
  daily: buildDaily,
  weekly: buildWeekly,
  monthly: buildMonthly,
};

export const scopesFor: Record<ReportKind, string[]> = {
  daily: ["attendance", "tasks", "projects", "sales", "finance", "workflows", "governance"],
  weekly: ["attendance", "tasks", "people", "sales", "workflows"],
  monthly: ["finance", "payroll", "sales", "attendance", "tasks"],
};

export async function generateReport(v: Viewer, kind: ReportKind, opts: { scheduled?: boolean } = {}): Promise<number> {
  assertCan(v, "governance");
  const r = await builders[kind](v);
  const narrative = await writeNarrative(r.title, r.period_start, r.period_end, r.content);
  const res = await db()
    .prepare("INSERT INTO reports (kind, title, period_start, period_end, created_at, created_by, content, narrative) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .run(kind, r.title, r.period_start, r.period_end, new Date().toISOString(), opts.scheduled ? `${AI_NAME} (scheduled)` : `${AI_NAME} for ${v.name}`, JSON.stringify(r.content), narrative.text);
  const id = Number(res.lastInsertRowid);
  await audit({
    actor: "ai",
    viewer: v,
    action: `Generated ${r.title.toLowerCase()} (${r.period_start === r.period_end ? r.period_start : `${r.period_start} to ${r.period_end}`})`,
    scopes: scopesFor[kind],
    outcome: "read",
    detail: { report_id: id, narrative_by: narrative.by },
  });
  return id;
}

const toReport = (r: Omit<Report, "content"> & { content: string }): Report => ({ ...r, content: JSON.parse(r.content) });

export async function listReports(v: Viewer, limit = 30): Promise<Report[]> {
  assertCan(v, "governance");
  return (await db().prepare("SELECT * FROM reports ORDER BY id DESC LIMIT ?").all(limit) as (Omit<Report, "content"> & { content: string })[]).map(toReport);
}

export async function getReport(v: Viewer, id: number): Promise<Report | null> {
  assertCan(v, "governance");
  const r = await db().prepare("SELECT * FROM reports WHERE id = ?").get(id) as (Omit<Report, "content"> & { content: string }) | undefined;
  return r ? toReport(r) : null;
}

export async function latestReport(v: Viewer, kind: ReportKind): Promise<Report | null> {
  assertCan(v, "governance");
  const r = await db().prepare("SELECT * FROM reports WHERE kind = ? ORDER BY id DESC LIMIT 1").get(kind) as (Omit<Report, "content"> & { content: string }) | undefined;
  return r ? toReport(r) : null;
}

/** Markdown export of a stored report. */
export function reportMarkdown(r: Report): string {
  const lines = [`# ${r.title}`, "", `Period: ${r.period_start}${r.period_end !== r.period_start ? ` to ${r.period_end}` : ""}  `, `Generated: ${r.created_at.slice(0, 16).replace("T", " ")} by ${r.created_by}`, ""];
  if (r.narrative) lines.push("## Summary", "", r.narrative, "");
  lines.push("## Key figures", "", `- **${r.content.headline.label}:** ${r.content.headline.value}${r.content.headline.note ? ` (${r.content.headline.note})` : ""}`);
  for (const m of r.content.metrics) lines.push(`- **${m.label}:** ${m.value}${m.note ? ` (${m.note})` : ""}`);
  lines.push("");
  if (r.content.highlights.length) lines.push("## Highlights", "", ...r.content.highlights.map((h) => `- ${h}`), "");
  for (const s of r.content.sections) {
    if (!s.rows.length) continue;
    lines.push(`## ${s.heading}`, "", `| ${s.columns.join(" | ")} |`, `| ${s.columns.map(() => "---").join(" | ")} |`, ...s.rows.map((row) => `| ${row.map((c) => String(c).replace(/\|/g, "/")).join(" | ")} |`), "");
  }
  return lines.join("\n");
}

/** When a scheduled report of this kind is next due, given the last one. */
export function isDue(kind: ReportKind, last: Report | null): boolean {
  const t = todayDate();
  if (!last) return true;
  const made = parse(last.created_at);
  if (kind === "daily") return iso(made) < iso(t);
  if (kind === "weekly") return t.getDay() === 1 ? iso(made) < iso(t) : (t.getTime() - made.getTime()) / 86_400_000 >= 7;
  return made.getMonth() !== t.getMonth() || made.getFullYear() !== t.getFullYear();
}
