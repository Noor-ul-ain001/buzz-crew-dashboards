"use server";

import { refresh } from "next/cache";
import type { Role } from "@/lib/auth/token";
import { requireRole } from "@/lib/auth/viewer";
import { markNotificationsRead, myNotifications, type AppNotification } from "@/lib/erp/notify";
import { acknowledgeReport, submitReport } from "@/lib/erp/updates";
import type { ActionResult } from "./actions";

/* Work reports and the live notification bell. `area` is the dashboard the call comes from. */

export type Area = "coo" | "hr" | "crew";
const roleOf: Record<Area, Role> = { coo: "coo", hr: "hr", crew: "employee" };
const viewer = (area: Area) => requireRole(roleOf[area] ?? "employee");

/** An employee sends a report (form fields: kind, body, task, progress). */
export async function submitReportAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  const v = await requireRole("employee");
  try {
    const task = Number(form.get("task")) || null;
    const raw = form.get("progress");
    const r = await submitReport(v, {
      kind: String(form.get("kind") ?? ""),
      body: String(form.get("body") ?? ""),
      taskId: task,
      progress: task && raw !== null && raw !== "" ? Number(raw) : null,
    });
    refresh();
    return { ok: true, message: `Report sent${r.task ? ` for “${r.task.title}”` : ""}. HR and the COO have been notified.` };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't send the report." };
  }
}

/** HR or the COO acknowledges a report; the employee gets a notification. */
export async function acknowledgeReportAction(area: Area, id: number, note: string): Promise<ActionResult> {
  if (area === "crew") return { ok: false, error: "Only HR and the COO can acknowledge reports." };
  const v = await viewer(area);
  try {
    await acknowledgeReport(v, id, note);
    refresh();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't acknowledge it." };
  }
}

/** The viewer's latest notifications. Polled by the bell every few seconds. */
export async function notificationsState(area: Area): Promise<AppNotification[]> {
  return myNotifications(await viewer(area));
}

/** Marks notifications read: the given ids, or all of them. */
export async function readNotifications(area: Area, ids?: number[]): Promise<void> {
  await markNotificationsRead(await viewer(area), ids);
}
