import "server-only";
import { db, tx } from "./db";
import { AccessDenied, assertCan, ownOnly, type Viewer } from "./access";
import { audit } from "./audit";
import { addDays, iso, isWeekend, officeDay, officeTime, parse, today, todayDate } from "./dates";

/**
 * The day-to-day work loop between HR, employees and the COO:
 *
 *   HR assigns a task      -> it shows on the employee's desk
 *   employee moves a task  -> HR and the COO see the new status
 *   employee checks in/out -> HR and the COO see it in today's attendance
 *
 * Every step is written to `activity`, which HR and the COO read as a live feed.
 */

export type TaskStatus = "todo" | "doing" | "review" | "done";
export type Priority = "Low" | "Normal" | "High" | "Urgent";
export const TASK_STATUSES: TaskStatus[] = ["todo", "doing", "review", "done"];
export const PRIORITIES: Priority[] = ["Low", "Normal", "High", "Urgent"];

export const statusLabel: Record<TaskStatus, string> = { todo: "To do", doing: "In progress", review: "In review", done: "Done" };

/** Late after this time (HH:MM). */
export const LATE_AFTER = "09:15";

export type PersonRef = { id: number; name: string; job_title: string; department: string; avatar: string };

export type WorkTask = {
  id: number;
  title: string;
  details: string | null;
  project: string | null;
  status: TaskStatus;
  priority: Priority;
  progress: number;
  due_date: string;
  created_at: string;
  completed_at: string | null;
  assignee: PersonRef;
  assigned_by: PersonRef | null;
};

type Row = Record<string, unknown>;

const TASK_SELECT = `
  SELECT t.id, t.title, t.details, t.status, t.priority, t.progress, t.due_date, t.created_at, t.completed_at, p.name AS project,
    e.id AS a_id, e.name AS a_name, e.job_title AS a_title, ed.name AS a_dept, e.avatar AS a_avatar,
    b.id AS b_id, b.name AS b_name, b.job_title AS b_title, bd.name AS b_dept, b.avatar AS b_avatar
  FROM tasks t
  JOIN employees e ON e.id = t.assignee_id JOIN departments ed ON ed.id = e.department_id
  LEFT JOIN employees b ON b.id = t.assigned_by LEFT JOIN departments bd ON bd.id = b.department_id
  LEFT JOIN projects p ON p.id = t.project_id`;

function toTask(r: Row): WorkTask {
  return {
    id: r.id as number,
    title: r.title as string,
    details: (r.details as string) ?? null,
    project: (r.project as string) ?? null,
    status: r.status as TaskStatus,
    priority: r.priority as Priority,
    progress: Number(r.progress ?? 0),
    due_date: r.due_date as string,
    created_at: r.created_at as string,
    completed_at: (r.completed_at as string) ?? null,
    assignee: { id: r.a_id as number, name: r.a_name as string, job_title: r.a_title as string, department: r.a_dept as string, avatar: r.a_avatar as string },
    assigned_by: r.b_id
      ? { id: r.b_id as number, name: r.b_name as string, job_title: r.b_title as string, department: r.b_dept as string, avatar: r.b_avatar as string }
      : null,
  };
}

function nowHHMM(d = officeTime()) {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export async function log(actorId: number | null, employeeId: number, kind: string, text: string, taskId: number | null = null) {
  await db()
    .prepare("INSERT INTO activity (at, actor_id, employee_id, kind, task_id, text) VALUES (?, ?, ?, ?, ?, ?)")
    .run(new Date().toISOString(), actorId, employeeId, kind, taskId, text.slice(0, 300));
}

const isManager = (v: Viewer) => v.role === "hr" || v.role === "coo";

/* Tasks -------------------------------------------------------------------- */

/** Tasks the viewer may see: their own for employees, everyone's for HR and the COO. */
export async function listWork(v: Viewer, opts: { assigneeId?: number; limit?: number } = {}): Promise<WorkTask[]> {
  assertCan(v, "tasks");
  const own = ownOnly(v, "tasks");
  const who = own ?? opts.assigneeId ?? null;
  const rows = await db()
    .prepare(
      `${TASK_SELECT}
       WHERE (?::text IS NULL OR t.assignee_id = ?)
       ORDER BY (t.status = 'done'), CASE WHEN t.status = 'done' THEN t.completed_at END DESC, t.due_date ASC, t.id DESC
       LIMIT ?`,
    )
    .all(who, who, opts.limit ?? 500) as Row[];
  return rows.map(toTask);
}

async function getTask(id: number): Promise<WorkTask | null> {
  const r = await db().prepare(`${TASK_SELECT} WHERE t.id = ?`).get(id) as Row | undefined;
  return r ? toTask(r) : null;
}

/** People HR can hand work to: everyone but the COO. */
export async function assignablePeople(v: Viewer): Promise<PersonRef[]> {
  assertCan(v, "people");
  if (!isManager(v)) throw new AccessDenied("people", v.role);
  return (await db()
    .prepare(
      `SELECT e.id, e.name, e.job_title, d.name AS department, e.avatar FROM employees e JOIN departments d ON d.id = e.department_id
       WHERE e.status != 'left' AND e.id NOT IN (SELECT employee_id FROM users WHERE role = 'coo')
       ORDER BY d.name = 'People', d.name, e.name`,
    )
    .all())
    .map((r) => ({ ...(r as PersonRef) })); // plain objects for client components
}

/** Active projects with the domain (department) that runs them. */
export async function activeProjects(v: Viewer): Promise<{ id: number; name: string; department: string }[]> {
  assertCan(v, "projects");
  return (await db()
    .prepare("SELECT p.id, p.name, d.name AS department FROM projects p JOIN departments d ON d.id = p.department_id WHERE p.status = 'active' ORDER BY p.name")
    .all())
    .map((r) => ({ ...(r as { id: number; name: string; department: string }) }));
}

export type NewTask = {
  title: string;
  details?: string;
  projectId?: number | null;
  due?: string;
  priority?: Priority;
  assigneeIds: number[];
  /** The domain (department name) the task belongs to. When set, every assignee and the project must be in it. */
  domain?: string | null;
};

/** HR (or the COO) assigns a task to one or more people. An employee may only add a task for themselves. */
export async function assignTask(v: Viewer, input: NewTask): Promise<WorkTask[]> {
  assertCan(v, "tasks");
  const title = input.title.trim().slice(0, 160);
  if (!title) throw new Error("Give the task a title.");
  const ids = [...new Set(input.assigneeIds.map(Number))].filter((n) => Number.isInteger(n) && n > 0);
  if (!ids.length) throw new Error("Pick at least one employee.");
  if (!isManager(v) && ids.some((id) => id !== v.employeeId)) throw new AccessDenied("tasks", v.role);

  const priority: Priority = PRIORITIES.includes(input.priority as Priority) ? (input.priority as Priority) : "Normal";
  const due = input.due && /^\d{4}-\d{2}-\d{2}$/.test(input.due) ? input.due : iso(addDays(todayDate(), 3));
  const project = input.projectId
    ? (await db().prepare("SELECT p.id, d.name AS department FROM projects p JOIN departments d ON d.id = p.department_id WHERE p.id = ?").get(input.projectId) as
        | { id: number; department: string }
        | undefined)
    : undefined;
  const details = input.details?.trim().slice(0, 2000) || null;

  // Domain rule: work goes to people of that domain, on that domain's projects.
  const domain = input.domain?.trim() || null;
  if (domain) {
    if (!await db().prepare("SELECT 1 FROM departments WHERE name = ?").get(domain)) throw new Error("Pick a valid domain.");
    if (project && project.department !== domain) throw new Error(`That project belongs to ${project.department}, not ${domain}.`);
    const outside = await db()
      .prepare(`SELECT e.name FROM employees e JOIN departments d ON d.id = e.department_id WHERE e.id IN (${ids.map(() => "?").join(",")}) AND d.name != ?`)
      .all(...ids, domain) as { name: string }[];
    if (outside.length) throw new Error(`${outside.map((o) => o.name).join(", ")} ${outside.length === 1 ? "isn't" : "aren't"} in ${domain}.`);
  }

  const created = await tx(async () => {
    const out: number[] = [];
    for (const id of ids) {
      const emp = await db().prepare("SELECT id, name FROM employees WHERE id = ? AND status != 'left'").get(id) as { id: number; name: string } | undefined;
      if (!emp) throw new Error("One of the selected people no longer works here.");
      const r = await db()
        .prepare(
          "INSERT INTO tasks (title, project_id, assignee_id, status, priority, due_date, created_at, progress, details, assigned_by) VALUES (?, ?, ?, 'todo', ?, ?, ?, 0, ?, ?)",
        )
        .run(title, project?.id ?? null, id, priority, due, today(), details, v.employeeId);
      const taskId = Number(r.lastInsertRowid);
      const self = id === v.employeeId;
      await log(v.employeeId, id, "task_assigned", self ? `${emp.name} added “${title}” to their desk` : `${v.name} assigned “${title}” to ${emp.name}`, taskId);
      out.push(taskId);
    }
    return out;
  });
  await audit({ actor: "user", viewer: v, action: `Assigned “${title}” to ${ids.length} ${ids.length === 1 ? "person" : "people"}${domain ? ` in ${domain}` : ""}`, scopes: ["tasks"], outcome: "executed", detail: { task_ids: created } });
  return (await Promise.all(created.map((id) => getTask(id)))).filter((t): t is WorkTask => !!t);
}

/**
 * Moves a task and/or sets its progress. Employees may only change their own
 * tasks; HR and the COO may change any. Status changes go to the activity feed.
 */
export async function updateTask(v: Viewer, id: number, patch: { status?: TaskStatus; progress?: number }): Promise<WorkTask> {
  assertCan(v, "tasks");
  const t = await getTask(id);
  if (!t) throw new Error("That task no longer exists.");
  if (!isManager(v) && t.assignee.id !== v.employeeId) throw new AccessDenied("tasks", v.role);

  let status = t.status;
  let progress = t.progress;
  if (patch.progress !== undefined) {
    progress = Math.max(0, Math.min(100, Math.round(Number(patch.progress) || 0)));
    if (progress === 100) status = "done";
    else if (status === "done") status = "doing";
    else if (status === "todo" && progress > 0) status = "doing";
  }
  if (patch.status && TASK_STATUSES.includes(patch.status)) {
    status = patch.status;
    if (status === "done") progress = 100;
    else if (t.status === "done") progress = Math.min(progress, 80);
  }
  const completed = status === "done" ? (t.status === "done" ? t.completed_at : today()) : null;

  await db().prepare("UPDATE tasks SET status = ?, progress = ?, completed_at = ? WHERE id = ?").run(status, progress, completed, id);

  if (status !== t.status) {
    const by = v.employeeId === t.assignee.id ? t.assignee.name : `${v.name} (for ${t.assignee.name})`;
    const text =
      status === "done"
        ? `${by} completed “${t.title}”`
        : t.status === "done"
          ? `${by} reopened “${t.title}”`
          : `${by} moved “${t.title}” to ${statusLabel[status]}`;
    await log(v.employeeId, t.assignee.id, "task_status", text, id);
    await audit({ actor: "user", viewer: v, action: text, scopes: ["tasks"], outcome: "executed" });
  }
  return (await getTask(id))!;
}

/* Attendance --------------------------------------------------------------- */

export type DayRecord = { date: string; check_in: string | null; check_out: string | null; status: string };

/** The viewer's own attendance row for today, if any. */
export async function myToday(v: Viewer): Promise<DayRecord | null> {
  assertCan(v, "attendance");
  const r = await db().prepare("SELECT date, check_in, check_out, status FROM attendance WHERE employee_id = ? AND date = ?").get(v.employeeId, today()) as DayRecord | undefined;
  return r ? { ...r } : null;
}

/** The viewer's own attendance between two dates (inclusive), oldest first. */
export async function myAttendance(v: Viewer, from: string, to: string): Promise<DayRecord[]> {
  assertCan(v, "attendance");
  return (await db()
    .prepare("SELECT date, check_in, check_out, status FROM attendance WHERE employee_id = ? AND date BETWEEN ? AND ? ORDER BY date")
    .all(v.employeeId, from, to))
    .map((r) => ({ ...(r as DayRecord) }));
}

/** Check in (or resume after checking out). Late after LATE_AFTER. */
export async function checkIn(v: Viewer): Promise<DayRecord> {
  assertCan(v, "attendance");
  const t = today();
  const now = nowHHMM();
  const row = await myToday(v);
  if (row?.check_in && !row.check_out) return row; // already in
  if (row?.check_in && row.check_out) {
    await db().prepare("UPDATE attendance SET check_out = NULL WHERE employee_id = ? AND date = ?").run(v.employeeId, t);
    await log(v.employeeId, v.employeeId, "check_in", `${v.name} checked back in at ${now}`);
  } else {
    const status = now > LATE_AFTER ? "late" : "present";
    await db()
      .prepare(
        `INSERT INTO attendance (employee_id, date, check_in, check_out, status) VALUES (?, ?, ?, NULL, ?)
         ON CONFLICT (employee_id, date) DO UPDATE SET check_in = excluded.check_in, check_out = NULL, status = excluded.status`,
      )
      .run(v.employeeId, t, now, status);
    await log(v.employeeId, v.employeeId, "check_in", `${v.name} checked in at ${now}${status === "late" ? " (late)" : ""}`);
  }
  await audit({ actor: "user", viewer: v, action: "Checked in", scopes: ["attendance"], outcome: "executed" });
  return (await myToday(v))!;
}

export async function checkOut(v: Viewer): Promise<DayRecord> {
  assertCan(v, "attendance");
  const row = await myToday(v);
  if (!row?.check_in) throw new Error("Check in first.");
  if (row.check_out) return row;
  const now = nowHHMM();
  await db().prepare("UPDATE attendance SET check_out = ? WHERE employee_id = ? AND date = ?").run(now, v.employeeId, today());
  await log(v.employeeId, v.employeeId, "check_out", `${v.name} checked out at ${now}`);
  await audit({ actor: "user", viewer: v, action: "Checked out", scopes: ["attendance"], outcome: "executed" });
  return (await myToday(v))!;
}

const ABSENCES_MARKED_THROUGH = "absences_marked_through";

/**
 * Records "absent" for working days (Mon-Fri) before today on which someone who
 * can check in (an employee account) has no attendance row: no check-in, no
 * leave. Without these rows a missed day counted nowhere, so attendance rates
 * only covered days people came in. Runs from the scheduled job and remembers
 * the last day done in `meta`. The first run marks nothing and starts counting
 * from today, so days before absences were tracked are left alone. Returns the
 * rows added.
 */
export async function markAbsences(): Promise<number> {
  const yesterday = addDays(todayDate(), -1);
  const done = (await db().prepare("SELECT value FROM meta WHERE key = ?").get(ABSENCES_MARKED_THROUGH)) as { value: string } | undefined;
  let day = done ? addDays(parse(done.value), 1) : todayDate(); // first run: nothing before today
  const floor = addDays(yesterday, -30); // never reach back more than a month
  if (day < floor) day = floor;
  let added = 0;
  for (; iso(day) <= iso(yesterday); day = addDays(day, 1)) {
    if (isWeekend(day)) continue;
    const d = iso(day);
    const r = await db()
      .prepare(
        `INSERT INTO attendance (employee_id, date, check_in, check_out, status)
         SELECT e.id, ?, NULL, NULL, 'absent' FROM employees e
         WHERE e.status = 'active' AND e.hire_date <= ?
           AND EXISTS (SELECT 1 FROM users u WHERE u.employee_id = e.id AND u.role = 'employee')
           AND NOT EXISTS (SELECT 1 FROM attendance a WHERE a.employee_id = e.id AND a.date = ?)
         ON CONFLICT (employee_id, date) DO NOTHING`,
      )
      .run(d, d, d);
    added += r.changes;
  }
  await db()
    .prepare("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value")
    .run(ABSENCES_MARKED_THROUGH, iso(yesterday));
  return added;
}

export type TeamDay = { person: PersonRef; status: "present" | "late" | "remote" | "absent" | "leave" | "not_in"; check_in: string | null; check_out: string | null };

/** Everyone's attendance today, for HR and the COO. */
export async function teamToday(v: Viewer): Promise<TeamDay[]> {
  assertCan(v, "attendance", "people");
  if (ownOnly(v, "attendance") !== null) throw new AccessDenied("attendance", v.role);
  const rows = await db()
    .prepare(
      `SELECT e.id, e.name, e.job_title, d.name AS department, e.avatar, a.status, a.check_in, a.check_out
       FROM employees e JOIN departments d ON d.id = e.department_id
       LEFT JOIN attendance a ON a.employee_id = e.id AND a.date = ?
       WHERE e.status != 'left'
       ORDER BY a.check_in IS NULL, a.check_in DESC, e.name`,
    )
    .all(today()) as Row[];
  return rows.map((r) => ({
    person: { id: r.id as number, name: r.name as string, job_title: r.job_title as string, department: r.department as string, avatar: r.avatar as string },
    status: ((r.status as string) ?? "not_in") as TeamDay["status"],
    check_in: (r.check_in as string) ?? null,
    check_out: (r.check_out as string) ?? null,
  }));
}

/* Activity feed ------------------------------------------------------------ */

export type Activity = { id: number; at: string; kind: string; text: string; task_id: number | null; person: PersonRef };

/** Latest activity: company-wide for HR and the COO, the viewer's own for employees. */
export async function recentActivity(v: Viewer, limit = 30): Promise<Activity[]> {
  assertCan(v, "tasks", "attendance");
  const own = ownOnly(v, "attendance");
  const rows = await db()
    .prepare(
      `SELECT x.id, x.at, x.kind, x.text, x.task_id, e.id AS eid, e.name, e.job_title, d.name AS department, e.avatar
       FROM activity x JOIN employees e ON e.id = x.employee_id JOIN departments d ON d.id = e.department_id
       WHERE (?::text IS NULL OR x.employee_id = ?)
       ORDER BY x.at DESC, x.id DESC LIMIT ?`,
    )
    .all(own, own, limit) as Row[];
  return rows.map((r) => ({
    id: r.id as number,
    at: r.at as string,
    kind: r.kind as string,
    text: r.text as string,
    task_id: (r.task_id as number) ?? null,
    person: { id: r.eid as number, name: r.name as string, job_title: r.job_title as string, department: r.department as string, avatar: r.avatar as string },
  }));
}

/** Counts for the HR desk and the COO's team page. */
export async function workSummary(v: Viewer) {
  assertCan(v, "tasks");
  const own = ownOnly(v, "tasks");
  const t = today();
  const weekAgo = iso(addDays(todayDate(), -6));
  const r = await db()
    .prepare(
      `SELECT COUNT(*) AS total,
         SUM((status != 'done')::int) AS open,
         SUM((status = 'todo')::int) AS todo,
         SUM((status IN ('doing','review'))::int) AS in_progress,
         SUM((status = 'review')::int) AS review,
         SUM((status != 'done' AND due_date = ?)::int) AS due_today,
         SUM((status != 'done' AND due_date < ?)::int) AS overdue,
         SUM((status = 'done' AND completed_at >= ?)::int) AS done_7d,
         SUM((created_at >= ?)::int) AS assigned_7d
       FROM tasks WHERE (?::text IS NULL OR assignee_id = ?)`,
    )
    .get(t, t, weekAgo, weekAgo, own, own) as Record<string, number | null>;
  const n = (k: string) => Number(r[k] ?? 0);
  return {
    total: n("total"),
    open: n("open"),
    todo: n("todo"),
    in_progress: n("in_progress"),
    review: n("review"),
    due_today: n("due_today"),
    overdue: n("overdue"),
    done_7d: n("done_7d"),
    assigned_7d: n("assigned_7d"),
  };
}

/** Tasks completed per day over the last `days` days (oldest first): the viewer's own for employees, everyone's for HR and the COO. */
export async function completionsByDay(v: Viewer, days = 12): Promise<number[]> {
  const own = isManager(v) ? null : v.employeeId;
  const end = todayDate();
  const start = iso(addDays(end, -(days - 1)));
  const rows = await db()
    .prepare("SELECT completed_at FROM tasks WHERE status = 'done' AND completed_at >= ? AND (?::text IS NULL OR assignee_id = ?)")
    .all(iso(addDays(start, -1)), own, own) as { completed_at: string }[];
  const perDay = new Map<string, number>();
  for (const r of rows) {
    const day = r.completed_at.includes("T") ? officeDay(r.completed_at) : r.completed_at.slice(0, 10);
    perDay.set(day, (perDay.get(day) ?? 0) + 1);
  }
  return Array.from({ length: days }, (_, i) => perDay.get(iso(addDays(start, i))) ?? 0);
}
