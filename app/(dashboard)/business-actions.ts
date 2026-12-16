"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth/viewer";
import * as b from "@/lib/erp/business";
import type { ActionResult } from "./actions";

export type Area = "coo" | "hr" | "crew";

const viewer = (area: Area) => requireRole(area === "coo" ? "coo" : area === "hr" ? "hr" : "employee");
const fail = (e: unknown): ActionResult => ({ ok: false, error: e instanceof Error ? e.message : "Something went wrong." });
const fields = (form: FormData) => Object.fromEntries([...form.entries()].map(([k, x]) => [k, typeof x === "string" ? x : ""]));

async function run(area: Area, fn: (v: Awaited<ReturnType<typeof viewer>>) => string): Promise<ActionResult> {
  const v = await viewer(area);
  try {
    const message = fn(v);
    refresh();
    return { ok: true, message };
  } catch (e) {
    return fail(e);
  }
}

/* Leads and meetings (sales people for themselves, the COO for anyone) */

export async function addLeadAction(area: Area, _prev: ActionResult, form: FormData) {
  return run(area, (v) => {
    b.addLead(v, fields(form));
    return `Added ${String(form.get("company")).trim()}.`;
  });
}

export async function updateLeadAction(area: Area, _prev: ActionResult, form: FormData) {
  return run(area, (v) => {
    b.updateLead(v, Number(form.get("id")), fields(form));
    return "Saved.";
  });
}

export async function bookMeetingAction(area: Area, _prev: ActionResult, form: FormData) {
  return run(area, (v) => {
    b.bookMeeting(v, Number(form.get("lead_id")), form.get("date"));
    return `Meeting booked for ${form.get("date")}.`;
  });
}

export async function meetingOutcomeAction(area: Area, meetingId: number, outcome: string) {
  return run(area, (v) => {
    b.setMeetingOutcome(v, meetingId, outcome);
    return "Saved.";
  });
}

/* Projects (COO and HR) */

export async function addProjectAction(area: Area, _prev: ActionResult, form: FormData) {
  return run(area, (v) => {
    b.addProject(v, fields(form));
    return `Created ${String(form.get("name")).trim()}.`;
  });
}

export async function updateProjectAction(area: Area, _prev: ActionResult, form: FormData) {
  return run(area, (v) => {
    b.updateProject(v, Number(form.get("id")), fields(form));
    return "Saved.";
  });
}

/* Clients, invoices, payments and salaries (COO only) */

export async function addClientAction(_prev: ActionResult, form: FormData) {
  return run("coo", (v) => {
    b.addClient(v, fields(form));
    return `Added ${String(form.get("name")).trim()}.`;
  });
}

export async function updateClientAction(_prev: ActionResult, form: FormData) {
  return run("coo", (v) => {
    b.updateClient(v, Number(form.get("id")), fields(form));
    return "Saved.";
  });
}

export async function addInvoiceAction(_prev: ActionResult, form: FormData) {
  return run("coo", (v) => `Issued ${b.addInvoice(v, fields(form))}.`);
}

export async function recordPaymentAction(_prev: ActionResult, form: FormData) {
  return run("coo", (v) => {
    const status = b.recordPayment(v, Number(form.get("id")), { amount: form.get("amount"), date: form.get("date") });
    return status === "paid" ? "Paid in full." : "Part payment recorded.";
  });
}

export async function setSalaryAction(_prev: ActionResult, form: FormData) {
  return run("coo", (v) => {
    b.setSalary(v, Number(form.get("employee_id")), form.get("amount"));
    return "Saved.";
  });
}

/* Team roster (HR and the COO) */

export async function updateEmployeeAction(area: Area, _prev: ActionResult, form: FormData) {
  return run(area, (v) => {
    b.updateEmployee(v, Number(form.get("id")), fields(form));
    return "Saved.";
  });
}
