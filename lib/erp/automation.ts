import "server-only";
import type { Viewer } from "./access";
import { audit } from "./audit";
import { db } from "./db";
import { lastRun, markRun, recommend } from "./intelligence";
import { generateReport, isDue, latestReport, type ReportKind } from "./reports";
import { today } from "./dates";
import { markAbsences } from "./work";

/**
 * The scheduled side of the assistant: once a day it refreshes the
 * recommendations (filing any new proposals for approval) and writes the
 * daily report, plus the weekly report on Mondays and the monthly report at
 * the start of each month.
 *
 * It runs from GET /api/cron/daily (for a real scheduler) and, as a fallback,
 * after the first visit to the COO overview each day.
 */

let running: Promise<unknown> | null = null;

export async function recommendationsDue() {
  return await lastRun("recommendations_run") !== today();
}

export async function refreshRecommendations(v: Viewer) {
  if (!await recommendationsDue()) return;
  const r = await recommend(v);
  await markRun("recommendations_run");
  await audit({ actor: "ai", viewer: v, action: `Refreshed recommendations (${r.insights.length} insights, ${r.filed} new proposals)`, scopes: ["tasks", "sales", "finance", "workflows"], outcome: "read" });
}

export async function runScheduled(v: Viewer): Promise<{ absences: number; reports: { kind: ReportKind; id: number }[] }> {
  if (running) {
    await running;
    return { absences: 0, reports: [] };
  }
  const job = (async () => {
    const absences = await markAbsences(); // before the reports, so yesterday's absences are in them
    await refreshRecommendations(v);
    const made: { kind: ReportKind; id: number }[] = [];
    for (const kind of ["daily", "weekly", "monthly"] as ReportKind[]) {
      if (isDue(kind, await latestReport(v, kind))) made.push({ kind, id: await generateReport(v, kind, { scheduled: true }) });
    }
    return { absences, reports: made };
  })();
  running = job;
  try {
    return await job;
  } finally {
    running = null;
  }
}

/** The account scheduled jobs run as: the first COO user. */
export async function systemViewer(): Promise<Viewer | null> {
  const u = await db()
    .prepare("SELECT u.id, u.email, u.employee_id, e.name FROM users u JOIN employees e ON e.id = u.employee_id WHERE u.role = 'coo' ORDER BY u.id LIMIT 1")
    .get() as { id: number; email: string; employee_id: number; name: string } | undefined;
  return u ? { userId: u.id, employeeId: u.employee_id, role: "coo", name: u.name, email: u.email } : null;
}
