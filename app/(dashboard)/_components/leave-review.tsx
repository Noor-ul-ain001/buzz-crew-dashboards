import type { Viewer } from "@/lib/erp/access";
import { today } from "@/lib/erp/dates";
import { allLeave, leaveContext, onLeaveToday } from "@/lib/erp/leave";
import { LeaveHistory } from "./leave-history";
import { PageMark } from "./low-poly";

/** Leave approvals for HR and the COO: pending first, then recent decisions. */
export async function LeaveReview({ v, area, focus }: { v: Viewer; area: "hr" | "coo"; focus?: number }) {
  const all = await allLeave(v);
  const pending = all.filter((r) => r.status === "pending");
  const decided = all.filter((r) => r.status !== "pending");
  const t = today();

  return (
    <div className="flex flex-col gap-5 fit:h-full fit:min-h-0 fit:overflow-y-auto [&>*]:shrink-0">
      <header className="bz-lift rounded-[24px] bg-white px-4 py-3.5 sm:px-5">
        <h1 className="bz-display flex items-center gap-3 text-[1.8rem] font-semibold">
          <PageMark seed={7} />
          Leave
        </h1>
        <p className="text-[0.75rem] font-semibold text-[var(--bz-muted)]">
          {pending.length} waiting for a decision · {await onLeaveToday()} off today. New requests pop up here as they arrive; approved days show as leave in attendance.
        </p>
      </header>
      <section className="bz-pane rounded-[24px] p-5">
        <h2 className="text-[0.95rem] font-extrabold">Waiting for approval</h2>
        <LeaveHistory requests={pending} mode="review" today={t} area={area} context={await leaveContext(v, pending)} focus={focus} />
      </section>
      <section className="bz-lift rounded-[24px] bg-white p-5">
        <h2 className="text-[0.95rem] font-extrabold">Recent decisions</h2>
        <LeaveHistory requests={decided} mode="review" today={t} area={area} focus={focus} />
      </section>
    </div>
  );
}
