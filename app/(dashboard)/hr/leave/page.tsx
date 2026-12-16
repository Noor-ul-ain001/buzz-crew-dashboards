import type { Metadata } from "next";
import { Suspense } from "react";
import { requireRole } from "@/lib/auth/viewer";
import { LeaveReview } from "../../_components/leave-review";

export const metadata: Metadata = {
  title: "Leave · The Buzz Crew",
};

export default function HrLeavePage({ searchParams }: PageProps<"/hr/leave">) {
  return (
    <Suspense fallback={<div className="grid min-h-[40vh] place-items-center text-[0.85rem] font-bold text-[#1b1d45]/50">Loading leave…</div>}>
      <LeaveView searchParams={searchParams} />
    </Suspense>
  );
}

/** Reads `?l=` so a notification opens on its request. */
async function LeaveView({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const v = await requireRole("hr");
  const sp = await searchParams;
  const l = Number(Array.isArray(sp.l) ? sp.l[0] : sp.l) || undefined;
  return <LeaveReview v={v} area="hr" focus={l} />;
}
