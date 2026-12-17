import type { Metadata } from "next";
import { Suspense } from "react";
import { requireRole } from "@/lib/auth/viewer";
import { clientNames, listProjects } from "@/lib/erp/business";
import { today } from "@/lib/erp/dates";
import { assignablePeople } from "@/lib/erp/work";
import { ProjectsBoard } from "../../_components/business-forms";
import { PageMark } from "../../_components/low-poly";

export const metadata: Metadata = {
  title: "Projects · The Buzz Crew",
};

export default function HrProjectsPage() {
  return (
    <Suspense fallback={<div className="grid min-h-[40vh] place-items-center text-[0.85rem] font-bold text-[#1b1d45]/50">Loading projects…</div>}>
      <ProjectsView />
    </Suspense>
  );
}

async function ProjectsView() {
  const v = await requireRole("hr");
  const owners = (await assignablePeople(v)).map((p) => ({ id: p.id, name: p.name, department: p.department }));
  return (
    <div className="bz-stagger flex flex-col gap-5 fit:h-full fit:min-h-0 fit:overflow-y-auto [&>*]:shrink-0">
      <header className="bz-lift rounded-[24px] bg-white px-4 py-3.5 sm:px-5">
        <h1 className="bz-display flex items-center gap-3 text-[1.8rem] font-semibold text-[var(--bz-ink)]">
          <PageMark seed={3} />
          Projects
        </h1>
        <p className="text-[0.75rem] font-semibold text-[var(--bz-muted)]">Create projects per department, then assign tasks under them from Assign Tasks.</p>
      </header>
      <ProjectsBoard projects={await listProjects(v)} area="hr" owners={owners} clients={await clientNames(v)} today={today()} />
    </div>
  );
}
