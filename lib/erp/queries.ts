import "server-only";
import { db } from "./db";
import { assertCan, ownOnly, type Viewer } from "./access";
import { addDays, daysBetween, iso, monthStart, parse, today, todayDate, weekStart } from "./dates";

/**
 * Company intelligence: the read side of the ERP.
 * Each function checks the viewer's access first and returns plain JSON,
 * so the same functions feed the dashboard and the AI assistant's tools.
 */

export type Avatar = { skin: string; hair: string; hairColor: string; shirt: string };
export type EmployeeRef = { id: number; name: string; job_title: string; department: string; avatar: Avatar };

type Row = Record<string, unknown>;
const all = async <T,>(sql: string, ...p: (string | number | null)[]) => await db().prepare(sql).all(...p) as T[];
const one = async <T,>(sql: string, ...p: (string | number | null)[]) => await db().prepare(sql).get(...p) as T;

const ref = (r: Row): EmployeeRef => ({
  id: r.employee_id as number,
  name: r.employee_name as string,
  job_title: r.job_title as string,
  department: r.department as string,
  avatar: JSON.parse(r.avatar as string),
});

const EMP_COLS = "e.id AS employee_id, e.name AS employee_name, e.job_title, d.name AS department, e.avatar";

const pct = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : 0);

/* People ------------------------------------------------------------------ */

export async function listEmployees(v: Viewer, opts: { department?: string } = {}) {
  assertCan(v, "people");
  const own = ownOnly(v, "people");
  return (await all<Row>(
    `SELECT ${EMP_COLS}, e.email, e.hire_date, e.status, e.is_sales_agent, m.name AS manager
     FROM employees e JOIN departments d ON d.id = e.department_id LEFT JOIN employees m ON m.id = e.manager_id
     WHERE e.status != 'left' AND (?::text IS NULL OR lower(d.name) = lower(?)) AND (?::text IS NULL OR e.id = ?)
     ORDER BY d.name, e.name`,
    opts.department ?? null,
    opts.department ?? null,
    own,
    own,
  )).map((r) => ({ ...ref(r), email: r.email, hire_date: r.hire_date, manager: r.manager, is_sales_agent: !!r.is_sales_agent }));
}

/** Finds employees by (partial) name. Used to resolve names in questions. */
export async function findEmployees(v: Viewer, name: string) {
  return (await listEmployees(v)).filter((e) => e.name.toLowerCase().includes(name.toLowerCase().trim()));
}

export function departments(v: Viewer) {
  assertCan(v, "people");
  return all<{ id: number; name: string; head: string | null; headcount: number }>(
    `SELECT d.id, d.name, h.name AS head, (SELECT COUNT(*) FROM employees e WHERE e.department_id = d.id AND e.status != 'left') AS headcount
     FROM departments d LEFT JOIN employees h ON h.id = d.head_id ORDER BY d.name`,
  );
}

/* Tasks ------------------------------------------------------------------- */

export type TaskFilter = {
  status?: "open" | "overdue" | "done" | "all";
  assignee_id?: number;
  department?: string;
  project?: string;
  limit?: number;
};

export async function listTasks(v: Viewer, f: TaskFilter = {}) {
  assertCan(v, "tasks");
  const own = ownOnly(v, "tasks");
  const t = today();
  const status = f.status ?? "open";
  const statusSql =
    status === "open" ? "t.status != 'done'" : status === "overdue" ? "t.status != 'done' AND t.due_date < ?" : status === "done" ? "t.status = 'done'" : "1=1";
  const params: (string | number | null)[] = status === "overdue" ? [t] : [];
  const assignee = own ?? f.assignee_id ?? null;
  const rows = await all<Row>(
    `SELECT t.id, t.title, t.status, t.priority, t.due_date, t.created_at, t.completed_at, p.name AS project, ${EMP_COLS}
     FROM tasks t JOIN employees e ON e.id = t.assignee_id JOIN departments d ON d.id = e.department_id LEFT JOIN projects p ON p.id = t.project_id
     WHERE ${statusSql} AND (?::text IS NULL OR t.assignee_id = ?) AND (?::text IS NULL OR lower(d.name) = lower(?)) AND (?::text IS NULL OR p.name ILIKE ?)
     ORDER BY t.due_date ASC LIMIT ?`,
    ...params,
    assignee,
    assignee,
    f.department ?? null,
    f.department ?? null,
    f.project ?? null,
    f.project ? `%${f.project}%` : null,
    f.limit ?? 200,
  );
  return rows.map((r) => ({
    id: r.id as number,
    title: r.title as string,
    status: r.status as string,
    priority: r.priority as string,
    due_date: r.due_date as string,
    days_overdue: r.status !== "done" && (r.due_date as string) < t ? daysBetween(r.due_date as string, t) : 0,
    project: (r.project as string) ?? null,
    assignee: ref(r),
  }));
}

/** Open, overdue and recently completed work per employee. */
export async function workload(v: Viewer, opts: { department?: string } = {}) {
  assertCan(v, "tasks", "people");
  const own = ownOnly(v, "tasks");
  const t = today();
  const since = iso(addDays(todayDate(), -30));
  const rows = await all<Row>(
    `SELECT ${EMP_COLS},
       SUM(CASE WHEN t.status != 'done' THEN 1 ELSE 0 END) AS open,
       SUM(CASE WHEN t.status != 'done' AND t.due_date < ? THEN 1 ELSE 0 END) AS overdue,
       SUM(CASE WHEN t.status != 'done' AND t.due_date = ? THEN 1 ELSE 0 END) AS due_today,
       SUM(CASE WHEN t.status != 'done' AND t.priority IN ('High','Urgent') THEN 1 ELSE 0 END) AS high_priority,
       SUM(CASE WHEN t.status = 'done' AND t.completed_at >= ? THEN 1 ELSE 0 END) AS done_30d,
       SUM(CASE WHEN t.status = 'done' AND t.completed_at >= ? AND t.completed_at <= t.due_date THEN 1 ELSE 0 END) AS on_time_30d
     FROM employees e JOIN departments d ON d.id = e.department_id LEFT JOIN tasks t ON t.assignee_id = e.id
     WHERE e.status != 'left' AND (?::text IS NULL OR lower(d.name) = lower(?)) AND (?::text IS NULL OR e.id = ?)
     GROUP BY e.id, d.name ORDER BY open DESC, overdue DESC`,
    t,
    t,
    since,
    since,
    opts.department ?? null,
    opts.department ?? null,
    own,
    own,
  );
  return rows.map((r) => ({
    employee: ref(r),
    open: Number(r.open ?? 0),
    overdue: Number(r.overdue ?? 0),
    due_today: Number(r.due_today ?? 0),
    high_priority: Number(r.high_priority ?? 0),
    done_30d: Number(r.done_30d ?? 0),
    on_time_rate_30d: pct(Number(r.on_time_30d ?? 0), Number(r.done_30d ?? 0)),
  }));
}

/* Projects ---------------------------------------------------------------- */

export async function projectStatus(v: Viewer, opts: { only_delayed?: boolean; department?: string } = {}) {
  assertCan(v, "projects");
  const t = today();
  const rows = await all<Row>(
    `SELECT p.id, p.name, p.status, p.progress, p.start_date, p.due_date, p.budget, c.name AS client, ${EMP_COLS},
       (SELECT COUNT(*) FROM tasks x WHERE x.project_id = p.id AND x.status != 'done') AS open_tasks,
       (SELECT COUNT(*) FROM tasks x WHERE x.project_id = p.id AND x.status != 'done' AND x.due_date < ?) AS overdue_tasks
     FROM projects p JOIN employees e ON e.id = p.owner_id JOIN departments d ON d.id = p.department_id LEFT JOIN clients c ON c.id = p.client_id
     WHERE (?::text IS NULL OR lower(d.name) = lower(?))
     ORDER BY p.due_date`,
    t,
    opts.department ?? null,
    opts.department ?? null,
  );
  const out = rows.map((r) => {
    const start = r.start_date as string;
    const due = r.due_date as string;
    const span = Math.max(1, daysBetween(start, due));
    const elapsed = Math.min(1, Math.max(0, daysBetween(start, t) / span));
    const active = r.status === "active";
    const daysLate = active && due < t ? daysBetween(due, t) : 0;
    const expected = Math.round(elapsed * 100);
    const progress = r.progress as number;
    return {
      id: r.id as number,
      name: r.name as string,
      status: r.status as string,
      client: (r.client as string) ?? null,
      owner: ref(r),
      start_date: start,
      due_date: due,
      progress,
      expected_progress: expected,
      days_late: daysLate,
      at_risk: active && daysLate === 0 && expected - progress >= 20,
      open_tasks: Number(r.open_tasks),
      overdue_tasks: Number(r.overdue_tasks),
      budget: r.budget as number | null,
    };
  });
  return opts.only_delayed ? out.filter((p) => p.days_late > 0 || p.at_risk) : out;
}

/* Attendance -------------------------------------------------------------- */

export async function attendanceSummary(v: Viewer, opts: { from?: string; to?: string; department?: string } = {}) {
  assertCan(v, "attendance");
  const own = ownOnly(v, "attendance");
  const to = opts.to ?? today();
  const from = opts.from ?? iso(addDays(parse(to), -13));
  const rows = await all<Row>(
    `SELECT ${EMP_COLS},
       SUM((a.status = 'present')::int) AS present, SUM((a.status = 'late')::int) AS late, SUM((a.status = 'absent')::int) AS absent,
       SUM((a.status = 'leave')::int) AS leave, SUM((a.status = 'remote')::int) AS remote, COUNT(a.id) AS days,
       MAX(CASE WHEN a.status = 'late' THEN a.check_in END) AS latest_check_in
     FROM employees e JOIN departments d ON d.id = e.department_id LEFT JOIN attendance a ON a.employee_id = e.id AND a.date BETWEEN ? AND ?
     WHERE e.status != 'left' AND (?::text IS NULL OR lower(d.name) = lower(?)) AND (?::text IS NULL OR e.id = ?)
     GROUP BY e.id, d.name ORDER BY SUM((a.status IN ('late','absent'))::int) DESC`,
    from,
    to,
    opts.department ?? null,
    opts.department ?? null,
    own,
    own,
  );
  const people = rows.map((r) => {
    const days = Number(r.days);
    const attended = Number(r.present) + Number(r.late) + Number(r.remote);
    return {
      employee: ref(r),
      working_days: days,
      present: Number(r.present),
      late: Number(r.late),
      absent: Number(r.absent),
      leave: Number(r.leave),
      remote: Number(r.remote),
      attendance_rate: pct(attended, days - Number(r.leave)),
      latest_late_check_in: (r.latest_check_in as string) ?? null,
    };
  });
  const tot = people.reduce((a, p) => ({ att: a.att + p.present + p.late + p.remote, days: a.days + p.working_days - p.leave, late: a.late + p.late, absent: a.absent + p.absent }), { att: 0, days: 0, late: 0, absent: 0 });
  return { from, to, attendance_rate: pct(tot.att, tot.days), late_arrivals: tot.late, absences: tot.absent, people };
}

export async function attendanceToday(v: Viewer) {
  assertCan(v, "attendance");
  const t = today();
  // Headcount is everyone employed, so people who haven't checked in yet count as "not in".
  const headcount = (await one<{ n: number }>("SELECT COUNT(*) AS n FROM employees WHERE status != 'left'")).n;
  const r = await one<Row>(
    `SELECT SUM((status IN ('present','late','remote'))::int) AS in_today, SUM((status = 'late')::int) AS late, SUM((status = 'absent')::int) AS absent, SUM((status = 'leave')::int) AS leave
     FROM attendance WHERE date = ?`,
    t,
  );
  const checkedIn = Number(r.in_today ?? 0);
  const leave = Number(r.leave ?? 0);
  return {
    date: t,
    headcount,
    checked_in: checkedIn,
    late: Number(r.late ?? 0),
    absent: Number(r.absent ?? 0),
    on_leave: leave,
    not_in_yet: Math.max(0, headcount - checkedIn - leave - Number(r.absent ?? 0)),
    rate: pct(checkedIn, headcount - leave),
  };
}

/** Patterns worth a manager's look: late streaks, repeated same-weekday absences, many absences. */
export async function unusualAttendance(v: Viewer) {
  assertCan(v, "attendance");
  const t = todayDate();
  const last7 = iso(addDays(t, -7));
  const last14 = iso(addDays(t, -14));
  const last35 = iso(addDays(t, -35));
  const findings: { employee: EmployeeRef; pattern: string; detail: string; count: number; since: string }[] = [];

  for (const r of await all<Row>(
    `SELECT ${EMP_COLS}, COUNT(*) AS n, MAX(a.check_in) AS worst FROM attendance a JOIN employees e ON e.id = a.employee_id JOIN departments d ON d.id = e.department_id
     WHERE a.status = 'late' AND a.date >= ? GROUP BY e.id, d.name HAVING COUNT(*) >= 3 ORDER BY n DESC`,
    last7,
  )) {
    findings.push({ employee: ref(r), pattern: "late_streak", detail: `${r.n} late check-ins in the last 7 days (latest ${r.worst})`, count: Number(r.n), since: last7 });
  }

  const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  for (const r of await all<Row>(
    `SELECT ${EMP_COLS}, EXTRACT(DOW FROM a.date::date)::int AS dow, COUNT(*) AS n FROM attendance a JOIN employees e ON e.id = a.employee_id JOIN departments d ON d.id = e.department_id
     WHERE a.status = 'absent' AND a.date >= ? GROUP BY e.id, d.name, dow HAVING COUNT(*) >= 3 ORDER BY n DESC`,
    last35,
  )) {
    findings.push({ employee: ref(r), pattern: "weekday_absence", detail: `Absent on ${r.n} ${weekdays[Number(r.dow)]}s in the last 5 weeks`, count: Number(r.n), since: last35 });
  }

  for (const r of await all<Row>(
    `SELECT ${EMP_COLS}, COUNT(*) AS n FROM attendance a JOIN employees e ON e.id = a.employee_id JOIN departments d ON d.id = e.department_id
     WHERE a.status = 'absent' AND a.date >= ? GROUP BY e.id, d.name HAVING COUNT(*) >= 3 ORDER BY n DESC`,
    last14,
  )) {
    if (!findings.some((f) => f.employee.id === r.employee_id && f.pattern === "weekday_absence")) {
      findings.push({ employee: ref(r), pattern: "frequent_absence", detail: `${r.n} unplanned absences in the last 14 days`, count: Number(r.n), since: last14 });
    }
  }
  return findings;
}

/* Sales ------------------------------------------------------------------- */

export async function meetingsBooked(v: Viewer, opts: { from?: string; to?: string } = {}) {
  assertCan(v, "sales");
  const to = opts.to ?? today();
  const from = opts.from ?? iso(weekStart(parse(to)));
  const rows = await all<Row>(
    `SELECT ${EMP_COLS}, COUNT(m.id) AS booked, SUM((m.outcome = 'held')::int) AS held, SUM((m.outcome IS NULL)::int) AS upcoming, SUM((m.outcome = 'no_show')::int) AS no_shows
     FROM employees e JOIN departments d ON d.id = e.department_id LEFT JOIN meetings m ON m.agent_id = e.id AND m.booked_at BETWEEN ? AND ?
     WHERE e.is_sales_agent = 1 GROUP BY e.id, d.name ORDER BY booked DESC`,
    from,
    to,
  );
  const agents = rows.map((r) => ({ agent: ref(r), booked: Number(r.booked), held: Number(r.held ?? 0), upcoming: Number(r.upcoming ?? 0), no_shows: Number(r.no_shows ?? 0) }));
  const span = daysBetween(from, to) + 1;
  const prevTo = iso(addDays(parse(from), -1));
  const prevFrom = iso(addDays(parse(from), -span));
  const prev = (await one<{ n: number }>("SELECT COUNT(*) AS n FROM meetings WHERE booked_at BETWEEN ? AND ?", prevFrom, prevTo)).n;
  const total = agents.reduce((a, x) => a + x.booked, 0);
  return { from, to, total, previous_period_total: prev, change_pct: prev ? Math.round(((total - prev) / prev) * 100) : null, agents };
}

export async function salesPipeline(v: Viewer) {
  assertCan(v, "sales");
  const stages = await all<{ stage: string; leads: number; value: number }>("SELECT stage, COUNT(*) AS leads, SUM(value) AS value FROM leads GROUP BY stage");
  const agents = (await all<Row>(
    `SELECT ${EMP_COLS}, COUNT(l.id) AS leads, SUM((l.stage = 'won')::int) AS won, SUM((l.stage = 'lost')::int) AS lost,
       SUM(CASE WHEN l.stage NOT IN ('won','lost') THEN l.value ELSE 0 END) AS open_value,
       SUM(CASE WHEN l.stage NOT IN ('won','lost') THEN 1 ELSE 0 END) AS open_leads
     FROM employees e JOIN departments d ON d.id = e.department_id LEFT JOIN leads l ON l.agent_id = e.id
     WHERE e.is_sales_agent = 1 GROUP BY e.id, d.name ORDER BY open_leads DESC`,
  )).map((r) => ({
    agent: ref(r),
    leads: Number(r.leads),
    open_leads: Number(r.open_leads),
    open_value: Number(r.open_value ?? 0),
    won: Number(r.won ?? 0),
    lost: Number(r.lost ?? 0),
    win_rate: pct(Number(r.won ?? 0), Number(r.won ?? 0) + Number(r.lost ?? 0)),
  }));
  return { currency: "PKR", stages, agents };
}

/* Finance (confidential) -------------------------------------------------- */

/** Invoiced and collected revenue per month, most recent last. */
export async function revenue(v: Viewer, opts: { months?: number } = {}) {
  assertCan(v, "finance");
  const months = Math.min(24, Math.max(1, opts.months ?? 6));
  const t = todayDate();
  const out: { month: string; invoiced: number; collected: number }[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const s = new Date(t.getFullYear(), t.getMonth() - i, 1);
    const e = new Date(t.getFullYear(), t.getMonth() - i + 1, 0);
    const inv = (await one<{ n: number | null }>("SELECT SUM(amount) AS n FROM invoices WHERE issued_date BETWEEN ? AND ?", iso(s), iso(e))).n ?? 0;
    const col = (await one<{ n: number | null }>("SELECT SUM(paid_amount) AS n FROM invoices WHERE paid_date BETWEEN ? AND ?", iso(s), iso(e))).n ?? 0;
    out.push({ month: iso(s).slice(0, 7), invoiced: inv, collected: col });
  }
  // Month to date vs the same days of last month
  const ms = monthStart(t);
  const lastMs = new Date(t.getFullYear(), t.getMonth() - 1, 1);
  const lastSameDay = new Date(t.getFullYear(), t.getMonth() - 1, Math.min(t.getDate(), new Date(t.getFullYear(), t.getMonth(), 0).getDate()));
  const mtd = (await one<{ n: number | null }>("SELECT SUM(paid_amount) AS n FROM invoices WHERE paid_date BETWEEN ? AND ?", iso(ms), iso(t))).n ?? 0;
  const prevMtd = (await one<{ n: number | null }>("SELECT SUM(paid_amount) AS n FROM invoices WHERE paid_date BETWEEN ? AND ?", iso(lastMs), iso(lastSameDay))).n ?? 0;
  const mtdInv = (await one<{ n: number | null }>("SELECT SUM(amount) AS n FROM invoices WHERE issued_date BETWEEN ? AND ?", iso(ms), iso(t))).n ?? 0;
  const prevMtdInv = (await one<{ n: number | null }>("SELECT SUM(amount) AS n FROM invoices WHERE issued_date BETWEEN ? AND ?", iso(lastMs), iso(lastSameDay))).n ?? 0;
  return {
    currency: "PKR",
    basis: "collected = cash received (paid_date); invoiced = billed (issued_date)",
    months: out,
    month_to_date: {
      collected: mtd,
      invoiced: mtdInv,
      collected_vs_last_month_pct: prevMtd ? Math.round(((mtd - prevMtd) / prevMtd) * 100) : null,
      invoiced_vs_last_month_pct: prevMtdInv ? Math.round(((mtdInv - prevMtdInv) / prevMtdInv) * 100) : null,
    },
  };
}

export async function pendingPayments(v: Viewer, opts: { overdue_only?: boolean; min_days_overdue?: number } = {}) {
  assertCan(v, "finance");
  const t = today();
  const rows = (await all<Row>(
    `SELECT i.number, i.amount, i.paid_amount, i.issued_date, i.due_date, i.status, c.name AS client, p.name AS project
     FROM invoices i JOIN clients c ON c.id = i.client_id LEFT JOIN projects p ON p.id = i.project_id
     WHERE i.status != 'paid' ORDER BY i.due_date`,
  )).map((r) => {
    const outstanding = (r.amount as number) - (r.paid_amount as number);
    const overdue = (r.due_date as string) < t ? daysBetween(r.due_date as string, t) : 0;
    return { number: r.number as string, client: r.client as string, project: (r.project as string) ?? null, amount: r.amount as number, outstanding, status: r.status as string, issued_date: r.issued_date as string, due_date: r.due_date as string, days_overdue: overdue };
  });
  const min = opts.min_days_overdue ?? (opts.overdue_only ? 1 : 0);
  const list = min > 0 ? rows.filter((r) => r.days_overdue >= min) : rows;
  return {
    currency: "PKR",
    total_outstanding: list.reduce((a, r) => a + r.outstanding, 0),
    overdue_outstanding: list.filter((r) => r.days_overdue > 0).reduce((a, r) => a + r.outstanding, 0),
    invoices: list,
  };
}

export async function payroll(v: Viewer, opts: { department?: string } = {}) {
  assertCan(v, "payroll");
  const rows = await all<Row>(
    `SELECT ${EMP_COLS}, p.monthly_salary, p.currency FROM payroll p JOIN employees e ON e.id = p.employee_id JOIN departments d ON d.id = e.department_id
     WHERE (?::text IS NULL OR lower(d.name) = lower(?)) ORDER BY d.name, e.name`,
    opts.department ?? null,
    opts.department ?? null,
  );
  const people = rows.map((r) => ({ employee: ref(r), monthly_salary: r.monthly_salary as number }));
  return { currency: "PKR", monthly_total: people.reduce((a, p) => a + p.monthly_salary, 0), people };
}

/* Workflows --------------------------------------------------------------- */

export async function workflowPerformance(v: Viewer) {
  assertCan(v, "workflows");
  const t = todayDate();
  const cut = iso(addDays(t, -14));
  const prevCut = iso(addDays(t, -28));
  return (await all<Row>(
    `SELECT w.id, w.name, w.sla_hours, d.name AS department, o.name AS owner,
       AVG(CASE WHEN r.started_on >= ? THEN r.duration_hours END) AS avg_recent,
       AVG(CASE WHEN r.started_on >= ? AND r.started_on < ? THEN r.duration_hours END) AS avg_prior,
       SUM(CASE WHEN r.started_on >= ? AND r.duration_hours IS NOT NULL THEN 1 ELSE 0 END) AS runs_recent,
       SUM(CASE WHEN r.started_on >= ? AND r.duration_hours > w.sla_hours THEN 1 ELSE 0 END) AS breaches_recent,
       SUM(CASE WHEN r.status = 'open' THEN 1 ELSE 0 END) AS open_runs,
       SUM(CASE WHEN r.started_on >= ? AND r.status = 'failed' THEN 1 ELSE 0 END) AS failed_recent
     FROM workflows w JOIN departments d ON d.id = w.department_id JOIN employees o ON o.id = w.owner_id LEFT JOIN workflow_runs r ON r.workflow_id = w.id
     GROUP BY w.id, d.name, o.name ORDER BY w.name`,
    cut,
    prevCut,
    cut,
    cut,
    cut,
    cut,
  )).map((r) => {
    const recent = r.avg_recent == null ? null : Math.round(Number(r.avg_recent) * 10) / 10;
    const prior = r.avg_prior == null ? null : Math.round(Number(r.avg_prior) * 10) / 10;
    const runs = Number(r.runs_recent);
    const breachRate = pct(Number(r.breaches_recent), runs);
    return {
      name: r.name as string,
      department: r.department as string,
      owner: r.owner as string,
      sla_hours: r.sla_hours as number,
      avg_hours_last_14d: recent,
      avg_hours_prior_14d: prior,
      trend_pct: recent != null && prior ? Math.round(((recent - prior) / prior) * 100) : null,
      runs_last_14d: runs,
      sla_breach_rate_pct: breachRate,
      open_runs: Number(r.open_runs),
      failed_last_14d: Number(r.failed_recent),
      underperforming: breachRate >= 30 || (recent != null && recent > (r.sla_hours as number)),
    };
  });
}

/* Department roll-up ------------------------------------------------------ */

export async function departmentPerformance(v: Viewer, opts: { from?: string; to?: string } = {}) {
  assertCan(v, "tasks", "attendance", "people");
  const to = opts.to ?? today();
  const from = opts.from ?? iso(addDays(parse(to), -6));
  const att = await attendanceSummary(v, { from, to });
  const load = await workload(v);
  const rows = await all<Row>(
    `SELECT d.name AS department,
       SUM(CASE WHEN t.status = 'done' AND t.completed_at BETWEEN ? AND ? THEN 1 ELSE 0 END) AS completed,
       SUM(CASE WHEN t.status = 'done' AND t.completed_at BETWEEN ? AND ? AND t.completed_at <= t.due_date THEN 1 ELSE 0 END) AS on_time
     FROM departments d LEFT JOIN employees e ON e.department_id = d.id LEFT JOIN tasks t ON t.assignee_id = e.id
     GROUP BY d.id ORDER BY d.name`,
    from,
    to,
    from,
    to,
  );
  return {
    from,
    to,
    departments: rows.map((r) => {
      const dept = r.department as string;
      const people = att.people.filter((p) => p.employee.department === dept);
      const ppl = load.filter((l) => l.employee.department === dept);
      const attended = people.reduce((a, p) => a + p.present + p.late + p.remote, 0);
      const possible = people.reduce((a, p) => a + p.working_days - p.leave, 0);
      const completed = Number(r.completed);
      return {
        department: dept,
        headcount: people.length,
        tasks_completed: completed,
        on_time_rate: pct(Number(r.on_time), completed),
        open_tasks: ppl.reduce((a, l) => a + l.open, 0),
        overdue_tasks: ppl.reduce((a, l) => a + l.overdue, 0),
        attendance_rate: pct(attended, possible),
        late_arrivals: people.reduce((a, p) => a + p.late, 0),
      };
    }),
  };
}

/* Snapshot for the overview ---------------------------------------------- */

export async function companySnapshot(v: Viewer) {
  assertCan(v, "tasks", "attendance", "projects", "sales", "finance");
  const t = today();
  const overdue = (await one<{ n: number }>("SELECT COUNT(*) AS n FROM tasks WHERE status != 'done' AND due_date < ?", t)).n;
  const overdueTeams = (await one<{ n: number }>(
    "SELECT COUNT(DISTINCT e.department_id) AS n FROM tasks t JOIN employees e ON e.id = t.assignee_id WHERE t.status != 'done' AND t.due_date < ?",
    t,
  )).n;
  const delayed = (await projectStatus(v, { only_delayed: true })).filter((p) => p.days_late > 0);
  const rev = await revenue(v, { months: 12 });
  const payments = await pendingPayments(v);
  // Meetings over the last 7 days, so Mondays aren't empty
  const meetings = await meetingsBooked(v, { from: iso(addDays(todayDate(), -6)), to: t });
  return {
    date: t,
    attendance: await attendanceToday(v),
    overdue_tasks: overdue,
    overdue_teams: overdueTeams,
    delayed_projects: delayed.length,
    revenue: rev,
    pending_payments: { total: payments.total_outstanding, overdue: payments.overdue_outstanding, invoices: payments.invoices.length },
    meetings_last_7d: { total: meetings.total, agents: meetings.agents.filter((a) => a.booked > 0).length, change_pct: meetings.change_pct },
  };
}
