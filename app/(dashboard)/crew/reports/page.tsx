import type { Metadata } from "next";
import { Suspense } from "react";
import { requireRole } from "@/lib/auth/viewer";
import { listReports } from "@/lib/erp/updates";
import { listWork } from "@/lib/erp/work";
import { PageMark } from "../../_components/low-poly";
import { MyReports } from "../../_components/work-reports";
import { ReportForm } from "../_components/report-form";

export const metadata: Metadata = {
  title: "Report · The Buzz Crew",
};

export default function CrewReportsPage({ searchParams }: PageProps<"/crew/reports">) {
  return (
    <Suspense fallback={<div className="grid min-h-[40vh] place-items-center text-[0.85rem] font-bold text-[#1b1d45]/50">Loading your reports…</div>}>
      <ReportsView searchParams={searchParams} />
    </Suspense>
  );
}

/** Reads `?r=` (a report to highlight) and `?task=` (a task to pre-select). */
async function ReportsView({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const v = await requireRole("employee");
  const sp = await searchParams;
  const num = (k: string) => Number(Array.isArray(sp[k]) ? sp[k][0] : sp[k]) || undefined;
  const tasks = (await listWork(v))
    .filter((t) => t.status !== "done")
    .map((t) => ({ id: t.id, title: t.title, progress: t.progress }));
  const mine = await listReports(v, 50);
  const reviewed = mine.filter((r) => r.ack).length;

  return (
    <div className="bz-stagger grid grid-cols-1 gap-5 fit:h-full fit:min-h-0 lg:grid-cols-[minmax(0,1fr)_380px] xl:gap-6">
      <main className="bz-stagger flex min-h-0 flex-col gap-5 fit:overflow-y-auto">
        <div className="bz-lift rounded-[24px] bg-white px-4 py-3.5 sm:px-5">
          <h1 className="bz-display flex items-center gap-3 text-[1.8rem] font-semibold text-[var(--bz-ink)]">
            <PageMark seed={11} />
            Report
          </h1>
          <p className="text-[0.75rem] font-semibold text-[var(--bz-muted)]">Tell HR and the COO how your work is going. They see it straight away.</p>
        </div>
        <section className="bz-lift rounded-[24px] bg-white p-5">
          <h2 className="flex items-center justify-between text-[0.95rem] font-extrabold text-[var(--bz-ink)]">
            Your reports
            {mine.length ? (
              <span className="text-[0.7rem] font-bold text-[var(--bz-muted)]">
                {reviewed} of {mine.length} reviewed
              </span>
            ) : null}
          </h2>
          <MyReports reports={mine} focus={num("r")} />
        </section>
      </main>
      <aside className="flex flex-col gap-4 fit:min-h-0 fit:overflow-y-auto">
        <ReportForm tasks={tasks} initialTask={num("task")} />
      </aside>
    </div>
  );
}
