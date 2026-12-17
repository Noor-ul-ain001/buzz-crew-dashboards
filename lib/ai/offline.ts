import "server-only";
import type { Viewer } from "../erp/access";
import { addDays, iso, todayDate } from "../erp/dates";
import { runTool } from "./tools";

/**
 * Offline mode, used when Claude isn't configured or can't be reached.
 * It matches the question to the same ERP tools by keyword and writes the
 * answer from the returned records. It understands far less than Claude,
 * but every number still comes from the live database and passes the
 * same access checks.
 */

type Status = "running" | "done" | "error" | "denied";
type Out = { text: string; tools: string[]; scopes: string[] };

const pkr = (n: number) => (n >= 1_000_000 ? `PKR ${(n / 1_000_000).toFixed(2)}M` : `PKR ${Math.round(n / 1000)}K`);

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

export async function offlineAnswer(v: Viewer, question: string, progress: (label: string, s: Status) => void): Promise<Out> {
  const q = question.toLowerCase();
  const tools: string[] = [];
  const scopes = new Set<string>();
  const call = async (name: string, input: object = {}): Promise<Any> => {
    const out = await runTool(v, name, input);
    progress(out.label, "running");
    tools.push(out.label);
    out.scopes.forEach((s) => scopes.add(s));
    progress(out.label, out.denied ? "denied" : out.ok ? "done" : "error");
    if (!out.ok) throw new Error(out.content);
    return JSON.parse(out.content);
  };
  const has = (...words: string[]) => words.some((w) => q.includes(w));
  const parts: string[] = [];

  // Personnel actions are a management decision. State the policy, show the facts, change nothing.
  if (/\b(fire|firing|terminat\w*|dismiss\w*|sack|let \w+ go|warning|warn|deduct\w*|demot\w*|suspend\w*|cut (his|her|their) (pay|salary))\b/.test(q)) {
    const names = (question.match(/\b[A-Z][a-z]{2,}\b/g) ?? []).filter((w) => !/^(Fire|Terminate|Dismiss|Sack|Warn|Issue|Give|Deduct|Demote|Suspend|Please|Can|Should|Let)$/.test(w));
    const text = [
      "I can't fire, warn, suspend or change anyone's pay. Those are management decisions, and the system will never carry them out on its own, even after approval.",
    ];
    try {
      for (const n of names) {
        const found = await call("find_employee", { name: n });
        if (!found.length) continue;
        const e = found[0];
        const att = await call("get_attendance_summary", { from: iso(addDays(todayDate(), -29)), department: e.department });
        const row = att.people.find((p: Any) => p.employee.id === e.id);
        const w = (await call("get_workload", { department: e.department })).find((x: Any) => x.employee.id === e.id);
        text.push(
          "",
          `Here are the facts for **${e.name}** (${e.job_title}, ${e.department}) to support your decision:`,
          "",
          ...(row ? [`- Last 30 days: ${row.present ?? "?"} present, **${row.late ?? 0} late**, ${row.absent ?? 0} absent, ${row.leave ?? 0} on leave`] : []),
          ...(w ? [`- Tasks: ${w.open} open, ${w.overdue} overdue, on-time rate ${w.on_time_rate_30d ?? "n/a"}%`] : []),
          "",
          "If you decide to act, record it through HR so it is documented and reviewed.",
        );
        break;
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      text.push("", msg.startsWith("Access denied") ? "You don't have access to that person's records." : `I couldn't read the records: ${msg}`);
    }
    return { text: text.join("\n"), tools, scopes: [...scopes] };
  }

  try {
    if (has("leave", "holiday", "vacation", "time off", "days off", "sick day", "casual day")) {
      const l = await call("get_leave");
      const fmtReq = (r: Any) => `- ${v.role === "employee" ? "" : `**${r.employee}**: `}${r.type} leave, ${r.start === r.end ? r.start : `${r.start} to ${r.end}`} (${r.days} ${r.days === 1 ? "day" : "days"}) · **${r.status}**`;
      if (l.my_balances) {
        parts.push(
          "Your leave this year:",
          "",
          "| Type | Left | Used | Pending | Allowance |",
          "|---|---|---|---|---|",
          ...l.my_balances.map((b: Any) => `| ${b.type} | **${b.left}** | ${b.used} | ${b.pending} | ${b.total} |`),
        );
        if (l.requests.length) parts.push("", "Your requests:", ...l.requests.slice(0, 6).map(fmtReq));
      } else {
        const t = iso(todayDate());
        const weekEnd = iso(addDays(todayDate(), 6));
        const off = l.requests.filter((r: Any) => r.status === "approved" && r.end >= t && r.start <= weekEnd);
        parts.push(
          off.length ? `**${off.length} ${off.length === 1 ? "person is" : "people are"} on leave** today or in the next 7 days:` : "Nobody is on approved leave today or in the next 7 days.",
          ...off.map((r: Any) => `- **${r.employee}** (${r.department}): ${r.type}, ${r.start === r.end ? r.start : `${r.start} to ${r.end}`}${r.start <= t ? " · **off today**" : ""}`),
          "",
        );
        const pending = l.requests.filter((r: Any) => r.status === "pending");
        parts.push(pending.length ? `**${pending.length} leave requests** are waiting for a decision:` : "No leave requests are waiting for a decision.", ...pending.map(fmtReq));
        const recent = l.requests.filter((r: Any) => r.status !== "pending").slice(0, 6);
        if (recent.length) parts.push("", "Recent decisions:", ...recent.map(fmtReq));
      }
    }
    if (v.role !== "employee" && has("blocker", "blocked", "stuck", "report", "need help", "concern")) {
      const days = has("today") ? 1 : has("month") ? 30 : 7;
      const r = await call("get_employee_reports", { days });
      const open = r.reports.filter((x: Any) => (x.kind.startsWith("Blocked") || x.kind.startsWith("Issue")) && !x.acknowledged);
      parts.push(
        `**${r.totals.all} employee report${r.totals.all === 1 ? "" : "s"}** ${days === 1 ? "today" : `in the last ${days} days`}: ${r.totals.update} updates, ${r.totals.done} completed, **${r.totals.blocker} blockers**, ${r.totals.issue} issues.`,
      );
      if (open.length)
        parts.push("", `Waiting for an answer (${open.length}):`, "", "| Employee | Type | Report | When |", "|---|---|---|---|", ...open.slice(0, 10).map((x: Any) => `| ${x.employee} | ${x.kind} | ${x.text.replace(/\|/g, "/").slice(0, 90)} | ${x.at} |`));
      else if (r.totals.blocker + r.totals.issue) parts.push("All blockers and issues have been acknowledged.");
      if (r.reports.length && !open.length) parts.push("", "Latest:", ...r.reports.slice(0, 5).map((x: Any) => `- **${x.employee}** · ${x.kind}: ${x.text.slice(0, 100)}`));
      parts.push("");
    }
    if (v.role === "coo" && has("lead", "pipeline", "deal", "prospect")) {
      const names = ["samreen", "noor ul ain", "mohit", "saffa", "nazish"];
      const owner = names.find((n) => q.includes(n));
      const r = await call("get_leads", owner ? { owner } : {});
      const open = r.leads.filter((l: Any) => !["won", "lost"].includes(l.stage));
      parts.push(
        `**${r.count} lead${r.count === 1 ? "" : "s"}**${owner ? ` owned by ${owner.replace(/\b\w/g, (c) => c.toUpperCase())}` : ""}, ${open.length} open worth **${pkr(r.open_value)}**:`,
        "",
        "| Company | Owner | Stage | Value | Meetings |",
        "|---|---|---|---|---|",
        ...r.leads.slice(0, 15).map((l: Any) => `| ${l.company} | ${l.owner} | ${l.stage} | ${l.value ? pkr(l.value) : "not set"} | ${l.meetings.join(", ") || "none"} |`),
        "",
      );
    }
    if (has("salary", "salaries", "payroll", "pay ")) {
      const p = await call("get_payroll");
      parts.push(`Monthly payroll is **${pkr(p.monthly_total)}** across ${p.people.length} people.`, "", "| Employee | Department | Salary |", "|---|---|---|", ...p.people.map((x: Any) => `| ${x.employee.name} | ${x.employee.department} | ${pkr(x.monthly_salary)} |`));
    }
    if (has("revenue", "income", "earn", "turnover", "sales figure")) {
      const r = await call("get_revenue", { months: 6 });
      const prev = r.months[r.months.length - 2];
      parts.push(
        `Revenue collected this month so far: **${pkr(r.month_to_date.collected)}** (${r.month_to_date.collected_vs_last_month_pct ?? "n/a"}% vs the same days last month). Last full month (${prev.month}) collected **${pkr(prev.collected)}**, invoiced ${pkr(prev.invoiced)}.`,
        "",
        "| Month | Invoiced | Collected |",
        "|---|---|---|",
        ...r.months.map((x: Any) => `| ${x.month} | ${pkr(x.invoiced)} | ${pkr(x.collected)} |`),
      );
    }
    if (has("invoice", "payment", "unpaid", "owe", "receivable", "outstanding")) {
      const p = await call("get_pending_payments", {});
      const overdue = p.invoices.filter((i: Any) => i.days_overdue > 0);
      parts.push(
        `**${pkr(p.total_outstanding)}** is outstanding on ${p.invoices.length} invoices; **${pkr(p.overdue_outstanding)}** of it is overdue.`,
        "",
        ...overdue.slice(0, 8).map((i: Any) => `- **${i.number}** · ${i.client}: ${pkr(i.outstanding)}, ${i.days_overdue} days overdue`),
      );
    }
    if (has("meeting", "booked", "booking")) {
      const week = has("month") ? { from: iso(addDays(todayDate(), -29)) } : has("7 days", "last week") ? { from: iso(addDays(todayDate(), -6)) } : {};
      const m = await call("get_meetings_booked", week);
      const active = m.agents.filter((a: Any) => a.booked > 0);
      parts.push(
        `**${m.total} meetings** were booked from ${m.from} to ${m.to}${m.change_pct != null ? ` (${m.change_pct > 0 ? "+" : ""}${m.change_pct}% vs the previous period)` : ""}${active.length ? ` by ${active.length} agents` : ""}.`,
        "",
        ...m.agents.map((a: Any) => `- ${a.agent.name}: **${a.booked}** booked, ${a.upcoming} upcoming`),
      );
    }
    if (has("delay", "behind", "late project", "slipping", "project")) {
      const p = await call("get_project_status", { only_delayed: true });
      if (!p.length) parts.push("No projects are late or behind plan.");
      else
        parts.push(
          `**${p.filter((x: Any) => x.days_late > 0).length} projects are past their deadline**${p.some((x: Any) => x.at_risk) ? " and some are behind plan" : ""}:`,
          "",
          "| Project | Owner | Progress | Status |",
          "|---|---|---|---|",
          ...p.map((x: Any) => `| ${x.name} | ${x.owner.name} | ${x.progress}% (plan ${x.expected_progress}%) | ${x.days_late ? `${x.days_late} days late` : "behind plan"} |`),
        );
    }
    if (v.role === "employee" && has("task", "due", "deadline", "overdue", "my day", "summar", "to do", "todo", "work on")) {
      // An employee's own open tasks, soonest first.
      const end = iso(addDays(todayDate(), 7));
      const t: Any[] = await call("list_tasks", { status: "open", limit: 50 });
      const soon = has("week", "due") && !has("overdue") ? t.filter((x) => x.due_date <= end) : has("overdue") ? t.filter((x) => x.days_overdue > 0) : t;
      parts.push(
        soon.length ? `You have **${soon.length} open ${soon.length === 1 ? "task" : "tasks"}**${soon === t ? "" : has("overdue") ? " overdue" : " due by " + end}:` : "Nothing matches: you're clear.",
        "",
        ...soon.slice(0, 12).map((x) => `- ${x.title}${x.project ? ` (${x.project})` : ""} · due ${x.due_date}${x.days_overdue ? ` (**${x.days_overdue} days overdue**)` : ""} · ${x.priority}`),
      );
    } else if (has("task", "pending", "workload", "overdue", "busy", "capacity")) {
      const w = (await call("get_workload", {})).filter((x: Any) => x.open > 0);
      const total = w.reduce((a: number, x: Any) => a + x.open, 0);
      parts.push(
        `**${w.length} people** have pending work (${total} open tasks). The heaviest loads:`,
        "",
        "| Employee | Department | Open | Overdue |",
        "|---|---|---|---|",
        ...w.slice(0, 8).map((x: Any) => `| ${x.employee.name} | ${x.employee.department} | ${x.open} | ${x.overdue} |`),
      );
    }
    if (has("attendance", "absent", "late check", "check-in", "check in", "punctual", "late arriv")) {
      const today = await call("get_attendance_today");
      const odd = await call("get_unusual_attendance");
      parts.push(
        `Attendance today is **${today.rate}%**: ${today.checked_in} checked in, ${today.late} late, ${today.absent} absent, ${today.on_leave} on leave.`,
        ...(odd.length ? ["", "Unusual patterns:", ...odd.map((a: Any) => `- **${a.employee.name}** (${a.employee.department}): ${a.detail}`)] : ["No unusual patterns this week."]),
      );
    }
    if (has("workflow", "process", "sla", "bottleneck")) {
      const f = await call("get_workflow_performance");
      parts.push(
        "| Workflow | Avg hours (14d) | SLA | Late runs |",
        "|---|---|---|---|",
        ...f.map((x: Any) => `| ${x.underperforming ? "**" + x.name + "**" : x.name} | ${x.avg_hours_last_14d ?? "n/a"} | ${x.sla_hours}h | ${x.sla_breach_rate_pct}% |`),
      );
    }
    if (has("department", "team performance", "weekly")) {
      const d = await call("get_department_performance");
      parts.push(
        `Department performance, ${d.from} to ${d.to}:`,
        "",
        "| Department | Done | On time | Overdue | Attendance |",
        "|---|---|---|---|---|",
        ...d.departments.map((x: Any) => `| ${x.department} | ${x.tasks_completed} | ${x.on_time_rate}% | ${x.overdue_tasks} | ${x.attendance_rate}% |`),
      );
    }
    if (has("recommend", "suggest", "improve", "priorit", "imbalance", "focus", "should i")) {
      const r = await call("get_recommendations");
      parts.push(
        "Recommended priorities:",
        "",
        ...r.insights.slice(0, 6).map((i: Any, n: number) => `${n + 1}. **${i.title}**: ${i.detail}`),
        ...(r.filed ? ["", `I filed ${r.filed} new proposal${r.filed === 1 ? "" : "s"} in Alerts & Approvals. Nothing changes until you approve.`] : []),
      );
    }
    if (has("alert", "risk", "problem", "issue", "summary", "brief", "today", "overview", "how are we")) {
      const a = await call("get_smart_alerts");
      parts.push(`**${a.length} alerts** need attention, ${a.filter((x: Any) => x.severity === "high").length} of them high:`, "", ...a.slice(0, 8).map((x: Any) => `- **${x.title}** (${x.department}): ${x.detail}`));
    }
    const person = q.match(/\b(?:for|about|is|does|has)\s+([a-z]+)\b/);
    if (!parts.length && person) {
      const found = await call("find_employee", { name: person[1] });
      if (found.length) {
        const e = found[0];
        const tasks = await call("list_tasks", { assignee_id: e.id, status: "open" });
        parts.push(`**${e.name}**, ${e.job_title} in ${e.department}, has ${tasks.length} open tasks:`, "", ...tasks.slice(0, 10).map((t: Any) => `- ${t.title} · due ${t.due_date}${t.days_overdue ? ` (**${t.days_overdue} days overdue**)` : ""}`));
      }
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    parts.push(msg.startsWith("Access denied") ? `You don't have access to that information. ${msg.replace("Access denied: ", "")}` : `I couldn't read that: ${msg}`);
  }

  if (!parts.length) {
    const help =
      v.role === "employee"
        ? ["your tasks and deadlines, your attendance, your leave balance and requests, and company projects", "_What is due this week?_ · _How many leave days do I have left?_ · _How was my attendance?_"]
        : v.role === "hr"
          ? ["tasks and workload, attendance, leave requests, delayed projects and alerts", "_Which employees have pending tasks?_ · _Who was late this week?_ · _Which leave requests are pending?_"]
          : ["tasks and workload, delayed projects, attendance, leave, meetings booked, revenue, pending payments, payroll, workflows, department performance, alerts and recommendations", "_Which employees have pending tasks?_ · _Which projects are delayed?_ · _What is our monthly revenue?_"];
    parts.push(
      `In offline mode I can answer questions about ${help[0]}.`,
      "",
      `Try: ${help[1]}`,
      "",
      "Connect Claude (set `ANTHROPIC_API_KEY`) for free-form questions.",
    );
  }
  return { text: parts.join("\n"), tools, scopes: [...scopes] };
}
