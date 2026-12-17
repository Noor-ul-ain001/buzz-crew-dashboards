import type { Metadata } from "next";
import { Suspense } from "react";
import { requireRole } from "@/lib/auth/viewer";
import { roster } from "@/lib/erp/business";
import { RosterBoard } from "../../_components/business-forms";
import { PageMark } from "../../_components/low-poly";

export const metadata: Metadata = {
  title: "Team roster · The Buzz Crew",
};

export default function HrRosterPage() {
  return (
    <Suspense fallback={<div className="grid min-h-[40vh] place-items-center text-[0.85rem] font-bold text-[#1b1d45]/50">Loading the team…</div>}>
      <RosterView />
    </Suspense>
  );
}

async function RosterView() {
  const v = await requireRole("hr");
  const r = await roster(v);
  return (
    <div className="bz-stagger flex flex-col gap-5 fit:h-full fit:min-h-0 fit:overflow-y-auto [&>*]:shrink-0">
      <header className="bz-lift rounded-[24px] bg-white px-4 py-3.5 sm:px-5">
        <h1 className="bz-display flex items-center gap-3 text-[1.8rem] font-semibold text-[var(--bz-ink)]">
          <PageMark seed={2} />
          Team roster
        </h1>
        <p className="text-[0.75rem] font-semibold text-[var(--bz-muted)]">{r.people.length} people. Edit a designation or department and every dashboard follows.</p>
      </header>
      <RosterBoard people={r.people} departments={r.departments} area="hr" />
    </div>
  );
}
