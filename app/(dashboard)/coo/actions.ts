"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth/viewer";
import { decide } from "@/lib/erp/approvals";
import { generateReport, type ReportKind } from "@/lib/erp/reports";

export type DecisionState = { error?: string; result?: string | null };

/** Approve or decline a proposal. Only the COO can decide; the data layer checks again. */
export async function decideAction(_prev: DecisionState, form: FormData): Promise<DecisionState> {
  const v = await requireRole("coo");
  const id = Number(form.get("id"));
  const decision = form.get("decision") === "approved" ? "approved" : "declined";
  const note = String(form.get("note") ?? "").trim() || undefined;
  try {
    const r = await decide(v, id, decision, note);
    refresh();
    return { result: r.result };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not record the decision." };
  }
}

export async function generateReportAction(form: FormData) {
  const v = await requireRole("coo");
  const kind = String(form.get("kind")) as ReportKind;
  if (!["daily", "weekly", "monthly"].includes(kind)) return;
  const id = await generateReport(v, kind);
  redirect(`/coo/reports/${id}`);
}
