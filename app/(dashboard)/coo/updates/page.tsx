import type { Metadata } from "next";
import { Suspense } from "react";
import { requireRole } from "@/lib/auth/viewer";
import { listReports } from "@/lib/erp/updates";
import { ReportsBoard } from "../../_components/work-reports";

export const metadata: Metadata = {
  title: "Employee reports · The Buzz Crew",
};

export default function CooUpdatesPage({ searchParams }: PageProps<"/coo/updates">) {
  return (
    <Suspense fallback={<div className="grid min-h-[40vh] place-items-center text-[0.85rem] font-bold text-[#1b1d45]/50">Loading reports…</div>}>
      <ReportsView searchParams={searchParams} />
    </Suspense>
  );
}

/** Reads `?r=` so a notification can open straight on its report. */
async function ReportsView({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const v = await requireRole("coo");
  const sp = await searchParams;
  const r = Number(Array.isArray(sp.r) ? sp.r[0] : sp.r) || undefined;
  return <ReportsBoard area="coo" reports={await listReports(v)} focus={r} />;
}
