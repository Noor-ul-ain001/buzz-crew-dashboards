import "server-only";
import { AccessDenied, type Viewer } from "./access";
import { audit } from "./audit";
import { addDays, iso, isWeekend, parse, today } from "./dates";
import { db, tx } from "./db";
import { managerIds, notify } from "./notify";
import { log, type PersonRef } from "./work";

/*
 * Leave: an employee requests days off, HR (or the COO) approves or declines.
 * Approved days are written to attendance as "leave", so the attendance
 * pages, team today and the AI assistant all see them.
 */

export type LeaveType = "annual" | "sick" | "casual";
export type LeaveStatus = "pending" | "approved" | "declined" | "cancelled";

export const LEAVE_TYPES: LeaveType[] = ["annual", "sick", "casual"];
export const leaveLabel: Record<LeaveType, string> = { annual: "Annual", sick: "Sick", casual: "Casual" };
/** Days allowed per calendar year. */
export const ALLOWANCE: Record<LeaveType, number> = { annual: 18, sick: 8, casual: 6 };

export type LeaveRequest = {
  id: number;
  type: LeaveType;
  start_date: string;
  end_date: string;
  days: number;
  reason: string;
  status: LeaveStatus;
  created_at: string;
  decided_at: string | null;
  decision_note: string | null;
  /** set when the employee came back early: the leave as first approved */
  original: { end_date: string; days: number } | null;
  person: PersonRef;
  decided_by: string | null;
};

export type LeaveBalance = { type: LeaveType; used: number; pending: number; total: number; left: number };

const isManager = (v: Viewer) => v.role === "hr" || v.role === "coo";

/** Where each role handles leave; `?l=` opens a request. */
const leavePath = { coo: "/coo/leave", hr: "/hr/leave", employee: "/crew/leave" } as const;
const linkTo = (id: number) => (role: keyof typeof leavePath) => `${leavePath[role]}?l=${id}`;

const fmtDate = (d: string) => parse(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const spanOf = (start: string, end: string) => (start === end ? fmtDate(start) : `${fmtDate(start)} to ${fmtDate(end)}`);
const plural = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

/** Working days (Mon-Fri) from start to end, inclusive. */
export function workingDays(start: string, end: string): string[] {
  const out: string[] = [];
  for (let d = parse(start); iso(d) <= end; d = addDays(d, 1)) if (!isWeekend(d)) out.push(iso(d));
  return out;
}

const SELECT = `SELECT l.*, e.id AS eid, e.name, e.job_title, d.name AS department, e.avatar, m.name AS decider
  FROM leave_requests l
  JOIN employees e ON e.id = l.employee_id
  JOIN departments d ON d.id = e.department_id
  LEFT JOIN employees m ON m.id = l.decided_by`;

function toRequest(r: Record<string, unknown>): LeaveRequest {
  return {
    id: r.id as number,
    type: r.type as LeaveType,
    start_date: r.start_date as string,
    end_date: r.end_date as string,
    days: r.days as number,
    reason: r.reason as string,
    status: r.status as LeaveStatus,
    created_at: r.created_at as string,
    decided_at: (r.decided_at as string) ?? null,
    decision_note: (r.decision_note as string) ?? null,
    original: r.original_end_date ? { end_date: r.original_end_date as string, days: Number(r.original_days) } : null,
    decided_by: (r.decider as string) ?? null,
    person: { id: r.eid as number, name: r.name as string, job_title: r.job_title as string, department: r.department as string, avatar: r.avatar as string },
  };
}

/** The viewer's own requests, newest first. */
export async function myLeave(v: Viewer, limit = 30): Promise<LeaveRequest[]> {
  return (await db().prepare(`${SELECT} WHERE l.employee_id = ? ORDER BY l.start_date DESC, l.id DESC LIMIT ?`).all(v.employeeId, limit) as Record<string, unknown>[]).map(toRequest);
}

/** HR / COO: pending requests first, then recent decisions. */
export async function allLeave(v: Viewer, limit = 60): Promise<LeaveRequest[]> {
  if (!isManager(v)) throw new AccessDenied("attendance", v.role);
  return (
    await db()
      .prepare(`${SELECT} ORDER BY l.status = 'pending' DESC, CASE WHEN l.status = 'pending' THEN l.start_date END ASC, l.created_at DESC LIMIT ?`)
      .all(limit) as Record<string, unknown>[]
  ).map(toRequest);
}

export const pendingLeaveCount = async () => (await db().prepare("SELECT COUNT(*) AS n FROM leave_requests WHERE status = 'pending'").get() as { n: number }).n;

/** Used and pending days per type in the current year. */
export async function balances(employeeId: number, year = today().slice(0, 4)): Promise<LeaveBalance[]> {
  const rows = await db()
    .prepare(
      `SELECT type, SUM(CASE WHEN status = 'approved' THEN days ELSE 0 END) AS used, SUM(CASE WHEN status = 'pending' THEN days ELSE 0 END) AS pending
       FROM leave_requests WHERE employee_id = ? AND substr(start_date, 1, 4) = ? GROUP BY type`,
    )
    .all(employeeId, year) as { type: LeaveType; used: number; pending: number }[];
  return LEAVE_TYPES.map((type) => {
    const r = rows.find((x) => x.type === type);
    const used = Number(r?.used ?? 0);
    return { type, used, pending: Number(r?.pending ?? 0), total: ALLOWANCE[type], left: Math.max(ALLOWANCE[type] - used, 0) };
  });
}

/** Who is off today (approved leave covering today). */
export async function onLeaveToday(): Promise<number> {
  const t = today();
  return (await db().prepare("SELECT COUNT(DISTINCT employee_id) AS n FROM leave_requests WHERE status = 'approved' AND start_date <= ? AND end_date >= ?").get(t, t) as { n: number }).n;
}

export async function requestLeave(v: Viewer, input: { type: string; start: string; end: string; reason: string }): Promise<LeaveRequest> {
  const type = input.type as LeaveType;
  if (!LEAVE_TYPES.includes(type)) throw new Error("Pick a leave type.");
  const re = /^\d{4}-\d{2}-\d{2}$/;
  if (!re.test(input.start) || !re.test(input.end)) throw new Error("Pick the first and last day.");
  if (input.end < input.start) throw new Error("The last day must be on or after the first day.");
  if (input.start.slice(0, 4) !== input.end.slice(0, 4)) throw new Error("Split leave that crosses into a new year into two requests.");
  if (type !== "sick" && input.start < today()) throw new Error("Only sick leave can start in the past.");
  const reason = input.reason.trim().slice(0, 500);
  if (reason.length < 3) throw new Error("Add a short reason.");
  const days = workingDays(input.start, input.end).length;
  if (!days) throw new Error("Those dates are all on a weekend.");

  const overlap = await db()
    .prepare("SELECT 1 FROM leave_requests WHERE employee_id = ? AND status IN ('pending','approved') AND start_date <= ? AND end_date >= ?")
    .get(v.employeeId, input.end, input.start);
  if (overlap) throw new Error("You already have leave booked or requested on some of those days.");

  const bal = (await balances(v.employeeId, input.start.slice(0, 4))).find((b) => b.type === type)!;
  if (bal.used + bal.pending + days > bal.total) throw new Error(`That's ${days} days, but you have ${Math.max(bal.total - bal.used - bal.pending, 0)} ${leaveLabel[type].toLowerCase()} days left (counting pending requests).`);

  const id = Number(
    (await db()
      .prepare("INSERT INTO leave_requests (employee_id, type, start_date, end_date, days, reason, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)")
      .run(v.employeeId, type, input.start, input.end, days, reason, new Date().toISOString())).lastInsertRowid,
  );
  const span = spanOf(input.start, input.end);
  await log(v.employeeId, v.employeeId, "leave_requested", `${v.name} requested ${plural(days)} of ${type} leave (${span})`);
  await notify(await managerIds(), {
    actorId: v.employeeId,
    kind: "leave_request",
    title: `${v.name} requested ${plural(days)} of ${type} leave`,
    body: `${span} · ${reason}`,
    href: linkTo(id),
  });
  await audit({ actor: "user", viewer: v, action: `Requested ${type} leave ${span}`, scopes: ["attendance"], outcome: "proposed" });
  return toRequest(await db().prepare(`${SELECT} WHERE l.id = ?`).get(id) as Record<string, unknown>);
}

/** What happened when an employee cancelled or cut short their leave. */
export type LeaveChange = { kind: "cancelled" | "ended_early"; returned: number; used: number; type: LeaveType };

/**
 * The employee cancels or cuts short their own leave:
 *  - pending, or approved and not started yet: cancelled, every day goes back to the balance;
 *  - approved and under way: it now ends yesterday, so only the days already taken count
 *    and the rest go back to the balance (cancelled outright if it started today).
 * Leave days from today on are removed from attendance, so they can check in.
 */
export async function cancelLeave(v: Viewer, id: number): Promise<LeaveChange> {
  const r = await db().prepare(`${SELECT} WHERE l.id = ?`).get(id) as Record<string, unknown> | undefined;
  const req = r ? toRequest(r) : null;
  if (!req || req.person.id !== v.employeeId) throw new Error("That request isn't yours.");
  if (req.status !== "pending" && req.status !== "approved") throw new Error("That request is already closed.");
  const t = today();
  if (req.status === "approved" && req.end_date < t) throw new Error("This leave is already over.");

  const started = req.status === "approved" && req.start_date <= t;
  const newEnd = iso(addDays(parse(t), -1));
  const used = started && newEnd >= req.start_date ? workingDays(req.start_date, newEnd).length : 0;
  const change: LeaveChange = { kind: used > 0 ? "ended_early" : "cancelled", returned: req.days - used, used, type: req.type };

  await tx(async () => {
    if (change.kind === "ended_early") {
      await db()
        .prepare(
          "UPDATE leave_requests SET end_date = ?, days = ?, original_end_date = COALESCE(original_end_date, end_date), original_days = COALESCE(original_days, days) WHERE id = ? AND status = 'approved'",
        )
        .run(newEnd, used, id);
    } else {
      await db().prepare("UPDATE leave_requests SET status = 'cancelled' WHERE id = ? AND status IN ('pending', 'approved')").run(id);
    }
    // Free the days that are no longer leave (never touching a day they already checked in on).
    if (req.status === "approved") {
      const from = change.kind === "ended_early" ? t : req.start_date;
      await db().prepare("DELETE FROM attendance WHERE employee_id = ? AND status = 'leave' AND check_in IS NULL AND date BETWEEN ? AND ?").run(v.employeeId, from, req.end_date);
    }
  });

  const span = spanOf(req.start_date, req.end_date);
  const title =
    change.kind === "ended_early"
      ? `${v.name} is back from ${req.type} leave early`
      : req.status === "approved"
        ? `${v.name} cancelled approved ${req.type} leave`
        : `${v.name} withdrew a ${req.type} leave request`;
  const body =
    change.kind === "ended_early"
      ? `Was ${span} · ${plural(used)} used, ${plural(change.returned)} back to their balance`
      : req.status === "approved"
        ? `${span} · ${plural(change.returned)} back to their balance`
        : span;
  await log(v.employeeId, v.employeeId, "leave_decided", `${title} (${body})`);
  await notify(await managerIds(), { actorId: v.employeeId, kind: "leave_cancelled", title, body, href: linkTo(id) });
  await audit({ actor: "user", viewer: v, action: `${change.kind === "ended_early" ? "Ended leave early" : "Cancelled leave"} #${id}: ${plural(change.returned)} returned`, scopes: ["attendance"], outcome: "executed" });
  return change;
}

/** Approved leave covering today for this employee, if any (checking in ends it). */
export async function leaveToday(v: Viewer): Promise<LeaveRequest | null> {
  const t = today();
  const r = await db().prepare(`${SELECT} WHERE l.employee_id = ? AND l.status = 'approved' AND l.start_date <= ? AND l.end_date >= ?`).get(v.employeeId, t, t) as
    | Record<string, unknown>
    | undefined;
  return r ? toRequest(r) : null;
}

export async function decideLeave(v: Viewer, id: number, decision: "approved" | "declined", note?: string): Promise<string> {
  if (!isManager(v)) throw new AccessDenied("attendance", v.role);
  const r = await db().prepare(`${SELECT} WHERE l.id = ?`).get(id) as Record<string, unknown> | undefined;
  if (!r) throw new Error("Request not found.");
  const req = toRequest(r);
  if (req.status !== "pending") throw new Error("That request was already handled.");
  if (req.person.id === v.employeeId) throw new Error("You can't approve your own leave.");

  const clean = note?.trim().slice(0, 300) || null;
  await tx(async () => {
    // Only a still-pending request changes, so HR and the COO can't both decide it.
    const changed = (await db()
      .prepare("UPDATE leave_requests SET status = ?, decided_at = ?, decided_by = ?, decision_note = ? WHERE id = ? AND status = 'pending'")
      .run(decision, new Date().toISOString(), v.employeeId, clean, id)).changes;
    if (!changed) throw new Error("That request was already handled.");
    if (decision === "approved") {
      const up = db().prepare(
        "INSERT INTO attendance (employee_id, date, status) VALUES (?, ?, 'leave') ON CONFLICT (employee_id, date) DO UPDATE SET status = 'leave' WHERE attendance.check_in IS NULL",
      );
      for (const day of workingDays(req.start_date, req.end_date)) await up.run(req.person.id, day);
    }
  });
  const span = spanOf(req.start_date, req.end_date);
  await log(v.employeeId, req.person.id, "leave_decided", `${v.name} ${decision} ${req.person.name}'s ${req.type} leave (${span})`);
  // The employee hears the answer; the other managers see it was handled.
  await notify([req.person.id], {
    actorId: v.employeeId,
    kind: "leave_decided",
    title: `${v.name} ${decision} your ${req.type} leave (${plural(req.days)})`,
    body: clean ? `${span} · “${clean}”` : span,
    href: linkTo(id),
  });
  await notify(
    (await managerIds()).filter((m) => m !== req.person.id),
    { actorId: v.employeeId, kind: "leave_decided", title: `${v.name} ${decision} ${req.person.name}'s ${req.type} leave`, body: span, href: linkTo(id) },
  );
  const msg = `${decision === "approved" ? "Approved" : "Declined"} ${req.person.name}'s ${req.type} leave (${span})`;
  await audit({ actor: "user", viewer: v, action: msg, scopes: ["attendance"], outcome: decision === "approved" ? "approved" : "declined" });
  return msg;
}

/**
 * For HR and the COO while deciding: how much leave of that type the person has
 * left, and who in the same domain is already off on any of those days.
 */
export async function leaveContext(v: Viewer, reqs: LeaveRequest[]): Promise<Record<number, { left: number; total: number; overlap: string[] }>> {
  if (!isManager(v)) throw new AccessDenied("attendance", v.role);
  const out: Record<number, { left: number; total: number; overlap: string[] }> = {};
  const clash = db().prepare(
    `SELECT DISTINCT e.name FROM leave_requests l JOIN employees e ON e.id = l.employee_id JOIN departments d ON d.id = e.department_id
     WHERE l.status IN ('approved', 'pending') AND l.id != ? AND l.employee_id != ? AND d.name = ? AND l.start_date <= ? AND l.end_date >= ?`,
  );
  for (const r of reqs) {
    if (r.status !== "pending") continue;
    const b = (await balances(r.person.id, r.start_date.slice(0, 4))).find((x) => x.type === r.type)!;
    const others = await clash.all(r.id, r.person.id, r.person.department, r.end_date, r.start_date) as { name: string }[];
    // Balance before this request (its own days are already counted as pending).
    out[r.id] = { left: Math.max(b.total - b.used - (b.pending - r.days), 0), total: b.total, overlap: others.map((o) => o.name) };
  }
  return out;
}
