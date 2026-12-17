import "server-only";
import { assertCan, type Viewer } from "./access";
import { propose } from "./approvals";
import { db } from "./db";
import { addDays, iso, officeDay, today, todayDate, weekStart } from "./dates";
import { listTasks, pendingPayments, projectStatus, salesPipeline, unusualAttendance, workflowPerformance, workload, type EmployeeRef } from "./queries";

/**
 * Smart alerts and recommendations, computed from live ERP data by rules.
 * The rules flag and suggest; they never change anything. Suggestions that
 * would change data are filed as approvals for a manager to decide.
 */

export type AlertCategory = "overdue" | "attendance" | "payment" | "workflow" | "blocker";
export type Severity = "high" | "medium" | "low";

export type Alert = {
  key: string;
  category: AlertCategory;
  severity: Severity;
  title: string;
  detail: string;
  department: string;
  people: EmployeeRef[];
  client?: string;
  date: string;
};

const fmtPkr = (n: number) => (n >= 1_000_000 ? `PKR ${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `PKR ${Math.round(n / 1000)}K` : `PKR ${n}`);

export async function smartAlerts(v: Viewer): Promise<Alert[]> {
  assertCan(v, "tasks", "attendance", "finance", "workflows");
  const t = today();
  const alerts: Alert[] = [];

  for (const p of await projectStatus(v)) {
    if (p.days_late > 0) {
      alerts.push({
        key: `project-late-${p.id}`,
        category: "overdue",
        severity: p.days_late >= 5 ? "high" : "medium",
        title: `${p.name}, ${p.days_late} day${p.days_late === 1 ? "" : "s"} late`,
        detail: `${p.progress}% done, ${p.overdue_tasks} overdue of ${p.open_tasks} open tasks. Owner ${p.owner.name}.`,
        department: p.owner.department,
        people: [p.owner],
        date: p.due_date,
      });
    } else if (p.at_risk) {
      alerts.push({
        key: `project-risk-${p.id}`,
        category: "overdue",
        severity: "low",
        title: `${p.name} is behind plan`,
        detail: `${p.progress}% done against ${p.expected_progress}% expected by now.`,
        department: p.owner.department,
        people: [p.owner],
        date: t,
      });
    }
  }

  for (const w of await workload(v)) {
    if (w.overdue >= 3) {
      alerts.push({
        key: `overdue-${w.employee.id}`,
        category: "overdue",
        severity: w.overdue >= 5 ? "high" : "medium",
        title: `${w.employee.name.split(" ")[0]} has ${w.overdue} overdue tasks`,
        detail: `${w.open} open tasks, ${w.high_priority} high priority.`,
        department: w.employee.department,
        people: [w.employee],
        date: t,
      });
    }
  }

  for (const a of await unusualAttendance(v)) {
    alerts.push({
      key: `att-${a.pattern}-${a.employee.id}`,
      category: "attendance",
      severity: a.count >= 4 ? "medium" : "low",
      title: a.pattern === "late_streak" ? `Late check-ins ×${a.count} this week` : a.pattern === "weekday_absence" ? "Repeated same-day absences" : "Frequent absences",
      detail: `${a.employee.name}: ${a.detail}.`,
      department: a.employee.department,
      people: [a.employee],
      date: t,
    });
  }

  for (const i of (await pendingPayments(v, { overdue_only: true })).invoices) {
    alerts.push({
      key: `inv-${i.number}`,
      category: "payment",
      severity: i.days_overdue >= 30 ? "high" : i.days_overdue >= 14 ? "medium" : "low",
      title: `${i.number} unpaid for ${i.days_overdue} days`,
      detail: `${i.client} owes ${fmtPkr(i.outstanding)}${i.status === "partial" ? " (part paid)" : ""}. Due ${i.due_date}.`,
      department: "Finance",
      people: [],
      client: i.client,
      date: i.due_date,
    });
  }

  for (const w of await workflowPerformance(v)) {
    if (w.underperforming) {
      alerts.push({
        key: `wf-${w.name}`,
        category: "workflow",
        severity: w.sla_breach_rate_pct >= 50 ? "high" : "medium",
        title: `${w.name} workflow slowing`,
        detail: `Avg ${w.avg_hours_last_14d}h vs ${w.sla_hours}h SLA, ${w.sla_breach_rate_pct}% of runs late in 14 days${w.trend_pct != null ? `, ${w.trend_pct > 0 ? "+" : ""}${w.trend_pct}% vs prior fortnight` : ""}. Owner ${w.owner}.`,
        department: w.department,
        people: [],
        date: t,
      });
    }
  }

  // Blockers and issues employees reported that nobody has acknowledged yet (last 14 days).
  const reported = await db()
    .prepare(
      `SELECT r.id, r.kind, r.body, r.created_at, e.id AS eid, e.name, e.job_title, e.avatar, d.name AS department, t.title AS task
       FROM work_reports r JOIN employees e ON e.id = r.employee_id JOIN departments d ON d.id = e.department_id
       LEFT JOIN tasks t ON t.id = r.task_id
       WHERE r.kind IN ('blocker', 'issue') AND r.ack_at IS NULL AND r.created_at >= ?
       ORDER BY r.id DESC`,
    )
    .all(iso(addDays(todayDate(), -14))) as { id: number; kind: string; body: string; created_at: string; eid: number; name: string; job_title: string; avatar: string; department: string; task: string | null }[];
  for (const r of reported) {
    const hours = Math.max(0, Math.round((Date.now() - new Date(r.created_at).getTime()) / 3_600_000));
    const waiting = hours < 1 ? "just now" : hours < 24 ? `${hours}h ago` : `${Math.round(hours / 24)}d ago`;
    const text = r.body.length > 120 ? `${r.body.slice(0, 119).trimEnd()}…` : r.body;
    alerts.push({
      key: `report-${r.id}`,
      category: "blocker",
      severity: r.kind === "blocker" ? (hours >= 24 ? "high" : "medium") : hours >= 48 ? "medium" : "low",
      title: `${r.name.split(" ")[0]} ${r.kind === "blocker" ? "is blocked" : "raised an issue"}${r.task ? ` on ${r.task}` : ""}`,
      detail: `“${text}” Reported ${waiting}, not acknowledged yet.`,
      department: r.department,
      people: [{ id: r.eid, name: r.name, job_title: r.job_title, department: r.department, avatar: JSON.parse(r.avatar) }],
      date: officeDay(r.created_at),
    });
  }

  const rank = { high: 0, medium: 1, low: 2 };
  return alerts.sort((a, b) => rank[a.severity] - rank[b.severity] || b.date.localeCompare(a.date));
}

export type Insight = { title: string; detail: string; area: string; priority: number };

/**
 * Recommendations. Text insights are returned; concrete changes (moving
 * tasks or leads, payment reminders) are filed as pending approvals.
 */
export async function recommend(v: Viewer): Promise<{ insights: Insight[]; filed: number }> {
  assertCan(v, "governance", "tasks", "sales", "finance", "workflows");
  const insights: Insight[] = [];
  let filed = 0;
  const week = iso(weekStart());

  // 1. Workload imbalance inside a department
  const load = await workload(v);
  const byDept = new Map<string, typeof load>();
  for (const w of load) byDept.set(w.employee.department, [...(byDept.get(w.employee.department) ?? []), w]);
  for (const [dept, people] of byDept) {
    if (people.length < 2) continue;
    const sorted = [...people].sort((a, b) => b.open + b.overdue - (a.open + a.overdue));
    const heavy = sorted[0];
    // the lightest teammate who isn't the department head
    const light = [...sorted].reverse().find((p) => p.employee.id !== heavy.employee.id && !/lead|chief/i.test(p.employee.job_title));
    if (!light || heavy.open - light.open < 5) continue;
    const avg = people.reduce((a, p) => a + p.open, 0) / people.length;
    insights.push({
      title: `Workload imbalance in ${dept}`,
      detail: `${heavy.employee.name} has ${heavy.open} open tasks (${heavy.overdue} overdue) against a team average of ${avg.toFixed(1)}; ${light.employee.name} has ${light.open}.`,
      area: "Workload",
      priority: heavy.overdue >= 4 ? 1 : 2,
    });
    const movable = (await listTasks(v, { assignee_id: heavy.employee.id, status: "open" }))
      .filter((t) => t.priority !== "Urgent")
      .sort((a, b) => (a.priority === "Low" ? -1 : 0) - (b.priority === "Low" ? -1 : 0) || a.due_date.localeCompare(b.due_date))
      .slice(0, Math.min(6, Math.floor((heavy.open - light.open) / 2)));
    if (movable.length) {
      const r = await propose(
        { source: "rules" },
        {
          kind: "reassign_tasks",
          title: `Rebalance ${movable.length} task${movable.length === 1 ? "" : "s"}: ${heavy.employee.name.split(" ")[0]} → ${light.employee.name.split(" ")[0]}`,
          rationale: `${heavy.employee.name} carries ${heavy.open} open tasks (${heavy.overdue} overdue); ${light.employee.name} has ${light.open}. Moving: ${movable.map((t) => t.title).join(", ")}.`,
          payload: { task_ids: movable.map((t) => t.id), from_employee_id: heavy.employee.id, to_employee_id: light.employee.id },
          fingerprint: `rules:rebalance:${heavy.employee.id}:${light.employee.id}:${week}`,
        },
      );
      if (!r.duplicate) filed++;
    }
  }

  // 2. Sales agent near capacity
  const pipe = await salesPipeline(v);
  const agents = [...pipe.agents].sort((a, b) => b.open_leads - a.open_leads);
  const busiest = agents[0];
  const idlest = agents[agents.length - 1];
  if (busiest && idlest && busiest.open_leads - idlest.open_leads >= 6) {
    insights.push({
      title: `${busiest.agent.name.split(" ")[0]} is close to capacity`,
      detail: `${busiest.open_leads} open leads against ${idlest.open_leads} for ${idlest.agent.name}. Win rates: ${busiest.win_rate}% vs ${idlest.win_rate}%.`,
      area: "Sales",
      priority: 2,
    });
    const leads = await db()
      .prepare("SELECT id FROM leads WHERE agent_id = ? AND stage IN ('new','contacted') ORDER BY created_at DESC LIMIT 2")
      .all(busiest.agent.id) as { id: number }[];
    if (leads.length) {
      const r = await propose(
        { source: "rules" },
        {
          kind: "reassign_leads",
          title: `Move ${leads.length} new lead${leads.length === 1 ? "" : "s"} to ${idlest.agent.name.split(" ")[0]}`,
          rationale: `${busiest.agent.name} has ${busiest.open_leads} open leads; ${idlest.agent.name} has ${idlest.open_leads}. Only early-stage leads are moved.`,
          payload: { lead_ids: leads.map((l) => l.id), from_employee_id: busiest.agent.id, to_employee_id: idlest.agent.id },
          fingerprint: `rules:leads:${busiest.agent.id}:${idlest.agent.id}:${week}`,
        },
      );
      if (!r.duplicate) filed++;
    }
  }

  // 3. Overdue payments: reminders through Finance
  for (const inv of (await pendingPayments(v, { min_days_overdue: 30 })).invoices) {
    const r = await propose(
      { source: "rules" },
      {
        kind: "payment_reminder",
        title: `Chase ${inv.client} for ${inv.number}`,
        rationale: `${inv.number} (${fmtPkr(inv.outstanding)}) is ${inv.days_overdue} days past due.`,
        payload: { invoice_number: inv.number },
        fingerprint: `rules:remind:${inv.number}:${week}`,
      },
    );
    if (!r.duplicate) filed++;
  }

  // 4. Delayed projects and slow workflows: priorities, not actions
  for (const p of (await projectStatus(v, { only_delayed: true })).filter((x) => x.days_late > 0)) {
    insights.push({
      title: `Unblock ${p.name}`,
      detail: `${p.days_late} days late at ${p.progress}%. ${p.overdue_tasks} overdue tasks; review scope or add capacity with ${p.owner.name}.`,
      area: "Projects",
      priority: p.days_late >= 5 ? 1 : 2,
    });
  }
  for (const w of (await workflowPerformance(v)).filter((x) => x.underperforming)) {
    insights.push({
      title: `Review the ${w.name} workflow`,
      detail: `${w.sla_breach_rate_pct}% of runs missed the ${w.sla_hours}h SLA in the last 14 days (avg ${w.avg_hours_last_14d}h). Check hand-offs with ${w.owner}.`,
      area: "Workflows",
      priority: w.sla_breach_rate_pct >= 50 ? 1 : 3,
    });
  }
  const att = await unusualAttendance(v);
  if (att.length) {
    insights.push({
      title: "Have a supportive check-in on attendance",
      detail: `${att.map((a) => a.employee.name).join(", ")} show unusual patterns. A conversation comes first; no automatic action is taken.`,
      area: "People",
      priority: 3,
    });
  }

  return { insights: insights.sort((a, b) => a.priority - b.priority), filed };
}

/** Runs the daily automation once per day: recommendations and the daily report. */
export async function lastRun(key: string): Promise<string | null> {
  const r = await db().prepare("SELECT value FROM meta WHERE key = ?").get(key) as { value: string } | undefined;
  return r?.value ?? null;
}

export async function markRun(key: string) {
  await db().prepare("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, today());
}

export const sinceDays = (n: number) => iso(addDays(todayDate(), -n));
