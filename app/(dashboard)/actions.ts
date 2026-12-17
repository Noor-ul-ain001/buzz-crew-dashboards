"use server";

import { refresh } from "next/cache";
import { approveAccess, declineAccess, revokeAccess } from "@/lib/auth/accounts";
import type { Role } from "@/lib/auth/token";
import { requireRole } from "@/lib/auth/viewer";
import { cancelLeave, decideLeave, leaveToday, requestLeave, type LeaveChange } from "@/lib/erp/leave";
import { assignTask, checkIn, checkOut, updateTask, type Priority, type TaskStatus } from "@/lib/erp/work";

/*
 * Actions behind the HR ↔ employee ↔ COO work loop. Each one checks the
 * signed-in role here, and the data layer checks ownership again.
 */

export type ActionResult = { ok: boolean; message?: string; error?: string };

const fail = (e: unknown): ActionResult => ({ ok: false, error: e instanceof Error ? e.message : "Something went wrong." });

/** HR assigns a task (form fields: domain, title, details, project, due, priority, assignee[]). */
export async function assignTaskAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const v = await requireRole("hr", "coo");
  try {
    const domain = String(form.get("domain") ?? "").trim();
    if (!domain) throw new Error("Pick the domain first.");
    const created = await assignTask(v, {
      domain,
      title: String(form.get("title") ?? ""),
      details: String(form.get("details") ?? ""),
      projectId: Number(form.get("project")) || null,
      due: String(form.get("due") ?? ""),
      priority: String(form.get("priority") ?? "Normal") as Priority,
      assigneeIds: form.getAll("assignee").map(Number),
    });
    refresh();
    const names = created.map((t) => t.assignee.name).join(", ");
    return { ok: true, message: `“${created[0]?.title}” assigned to ${names}` };
  } catch (e) {
    return fail(e);
  }
}

/** An employee adds a task for themselves. */
export async function addMyTaskAction(title: string, status: TaskStatus = "todo"): Promise<ActionResult> {
  const v = await requireRole("employee", "hr", "coo");
  try {
    const [t] = await assignTask(v, { title, assigneeIds: [v.employeeId], priority: "Normal" });
    if (status !== "todo") await updateTask(v, t.id, { status });
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Move a task or set its progress. Employees: own tasks only. HR/COO: any. */
export async function updateTaskAction(id: number, patch: { status?: TaskStatus; progress?: number }): Promise<ActionResult> {
  const v = await requireRole("employee", "hr", "coo");
  try {
    await updateTask(v, id, patch);
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;
const returnedMsg = (c: LeaveChange) =>
  c.kind === "ended_early"
    ? `Welcome back. ${days(c.used)} counted as leave, ${days(c.returned)} returned to your ${c.type} balance.`
    : c.returned
      ? `Leave cancelled. ${days(c.returned)} returned to your ${c.type} balance.`
      : "Request withdrawn.";

/** Check in. On a day of approved leave this ends the leave first (unused days go back to the balance). */
export async function checkInAction(): Promise<ActionResult> {
  const v = await requireRole("employee", "hr");
  try {
    const onLeave = await leaveToday(v);
    const change = onLeave ? await cancelLeave(v, onLeave.id) : null;
    await checkIn(v);
    refresh();
    return { ok: true, message: change ? returnedMsg(change) : undefined };
  } catch (e) {
    return fail(e);
  }
}

export async function checkOutAction(): Promise<ActionResult> {
  const v = await requireRole("employee", "hr");
  try {
    await checkOut(v);
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/* Access requests (HR and the COO) ----------------------------------------- */

/** Approve: form fields id, role, link ("new" or an employee id), and for "new": name, title, department. */
export async function approveAccessAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const v = await requireRole("hr", "coo");
  try {
    const requestId = Number(form.get("id"));
    const role = String(form.get("role") ?? "employee") as Role;
    const link = String(form.get("link") ?? "");
    const message =
      link === "new"
        ? await approveAccess(v, {
            requestId,
            role,
            newEmployee: { name: String(form.get("name") ?? ""), title: String(form.get("title") ?? ""), department: String(form.get("department") ?? "") },
          })
        : await approveAccess(v, { requestId, role, employeeId: Number(link) });
    refresh();
    return { ok: true, message };
  } catch (e) {
    return fail(e);
  }
}

export async function declineAccessAction(requestId: number): Promise<ActionResult> {
  const v = await requireRole("hr", "coo");
  try {
    const message = await declineAccess(v, requestId);
    refresh();
    return { ok: true, message };
  } catch (e) {
    return fail(e);
  }
}

export async function revokeAccessAction(employeeId: number): Promise<ActionResult> {
  const v = await requireRole("hr", "coo");
  try {
    const message = await revokeAccess(v, employeeId);
    refresh();
    return { ok: true, message };
  } catch (e) {
    return fail(e);
  }
}

/* Leave ---------------------------------------------------------------------- */

export async function requestLeaveAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const v = await requireRole("employee", "hr");
  try {
    const r = await requestLeave(v, { type: String(form.get("type") ?? ""), start: String(form.get("start") ?? ""), end: String(form.get("end") ?? ""), reason: String(form.get("reason") ?? "") });
    refresh();
    return { ok: true, message: `Sent: ${r.days} ${r.days === 1 ? "day" : "days"} of ${r.type} leave. HR will review it.` };
  } catch (e) {
    return fail(e);
  }
}

export async function cancelLeaveAction(id: number): Promise<ActionResult> {
  const v = await requireRole("employee", "hr");
  try {
    const change = await cancelLeave(v, id);
    refresh();
    return { ok: true, message: returnedMsg(change) };
  } catch (e) {
    return fail(e);
  }
}

/** HR or the COO decides a request. `area` is the dashboard it's decided from, so the right person is recorded. */
export async function decideLeaveAction(area: "hr" | "coo", id: number, decision: "approved" | "declined", note?: string): Promise<ActionResult> {
  const v = await requireRole(area === "coo" ? "coo" : "hr");
  try {
    const message = await decideLeave(v, id, decision === "approved" ? "approved" : "declined", note);
    refresh();
    return { ok: true, message };
  } catch (e) {
    return fail(e);
  }
}
