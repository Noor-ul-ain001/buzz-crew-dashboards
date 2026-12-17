import type { Metadata } from "next";
import { Suspense } from "react";
import { requireRole } from "@/lib/auth/viewer";
import { isSalesPerson, listLeads } from "@/lib/erp/business";
import { today } from "@/lib/erp/dates";
import { LeadsBoard } from "../../_components/business-forms";
import { PageMark } from "../../_components/low-poly";

export const metadata: Metadata = {
  title: "My leads · The Buzz Crew",
};

export default function CrewLeadsPage() {
  return (
    <Suspense fallback={<div className="grid min-h-[40vh] place-items-center text-[0.85rem] font-bold text-[#1b1d45]/50">Loading your leads…</div>}>
      <LeadsView />
    </Suspense>
  );
}

/** Client acquisition and lead generation: their own pipeline, meetings included. */
async function LeadsView() {
  const v = await requireRole("employee");
  const sales = await isSalesPerson(v.employeeId);
  return (
    <div className="bz-stagger flex flex-col gap-5 fit:h-full fit:min-h-0 fit:overflow-y-auto [&>*]:shrink-0">
      <header className="bz-lift rounded-[24px] bg-white px-4 py-3.5 sm:px-5">
        <h1 className="bz-display flex items-center gap-3 text-[1.8rem] font-semibold text-[var(--bz-ink)]">
          <PageMark seed={5} />
          My leads
        </h1>
        <p className="text-[0.75rem] font-semibold text-[var(--bz-muted)]">
          Your pipeline and meetings. The COO sees these in sales figures and the daily report as soon as you save.
        </p>
      </header>
      {sales ? (
        <LeadsBoard leads={await listLeads(v)} area="crew" today={today()} />
      ) : (
        <p className="rounded-[24px] bg-white p-5 text-[0.82rem] font-semibold text-[var(--bz-muted)]">Leads are handled by Client Acquisition and Lead Generation. Your work is on the Tasks page.</p>
      )}
    </div>
  );
}
