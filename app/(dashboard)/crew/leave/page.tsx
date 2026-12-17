import type { Metadata } from "next";
import { Suspense } from "react";
import { requireRole } from "@/lib/auth/viewer";
import { today } from "@/lib/erp/dates";
import { balances, myLeave } from "@/lib/erp/leave";
import { LeaveHistory } from "../../_components/leave-history";
import { PageMark } from "../../_components/low-poly";
import { LeaveForm } from "../_components/leave-form";

export const metadata: Metadata = {
  title: "Leave · The Buzz Crew",
};

const tone: Record<string, { bg: string; ink: string }> = {
  annual: { bg: "linear-gradient(160deg,#efe5fa 0%,#d6c2ee 100%)", ink: "#6b3f98" },
  sick: { bg: "linear-gradient(160deg,#dff1f2 0%,#b3dde1 100%)", ink: "#25788c" },
  casual: { bg: "linear-gradient(160deg,#fbf3d6 0%,#efdc98 100%)", ink: "#8a6a0c" },
};

export default function CrewLeavePage({ searchParams }: PageProps<"/crew/leave">) {
  return (
    <Suspense fallback={<div className="grid min-h-[40vh] place-items-center text-[0.85rem] font-bold text-[#1b1d45]/50">Loading your leave…</div>}>
      <LeaveView searchParams={searchParams} />
    </Suspense>
  );
}

/** Reads `?l=` so a notification (approved / declined) opens on its request. */
async function LeaveView({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const v = await requireRole("employee");
  const sp = await searchParams;
  const focus = Number(Array.isArray(sp.l) ? sp.l[0] : sp.l) || undefined;
  const bal = await balances(v.employeeId);
  const history = await myLeave(v);
  const year = today().slice(0, 4);

  return (
    <div className="bz-stagger grid grid-cols-1 gap-5 fit:h-full fit:min-h-0 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_380px] xl:gap-6">
      <main className="bz-stagger flex min-h-0 flex-col gap-5 fit:overflow-y-auto [&>*]:shrink-0">
        <div className="bz-lift rounded-[24px] bg-white px-4 py-3.5 sm:px-5">
          <h1 className="bz-display flex items-center gap-3 text-[1.8rem] font-semibold text-[var(--bz-ink)]">
            <PageMark seed={7} />
            Leave
          </h1>
          <p className="text-[0.75rem] font-semibold text-[var(--bz-muted)]">Balances for {year}. Requests go to HR for approval.</p>
        </div>

        <div className="bz-stagger grid gap-4 sm:grid-cols-3">
          {bal.map((b) => (
            <div key={b.type} className="bz-keep-light rounded-[24px] p-5 text-[var(--bz-ink)]" style={{ background: tone[b.type].bg }}>
              <p className="text-[0.85rem] font-extrabold capitalize">{b.type} leave</p>
              <p className="bz-display mt-3 text-[2.4rem] font-semibold leading-none" style={{ color: tone[b.type].ink }}>
                {b.left}
              </p>
              <p className="text-[0.72rem] font-bold text-black/50">
                of {b.total} days left{b.pending ? ` · ${b.pending} pending` : ""}
              </p>
              <div className="mt-3 h-2 rounded-full bg-white/60">
                <div className="h-full rounded-full" style={{ width: `${(b.left / b.total) * 100}%`, background: tone[b.type].ink }} />
              </div>
            </div>
          ))}
        </div>

        <section className="bz-lift rounded-[24px] bg-white p-5">
          <h2 className="text-[0.95rem] font-extrabold text-[var(--bz-ink)]">Your requests</h2>
          <LeaveHistory requests={history} mode="mine" today={today()} focus={focus} />
        </section>
      </main>

      <aside className="flex flex-col gap-4 fit:min-h-0 fit:overflow-y-auto [&>*]:shrink-0">
        <LeaveForm today={today()} balances={bal} />
      </aside>
    </div>
  );
}
