import type { Activity, TeamDay } from "@/lib/erp/work";
import { PageMark } from "./low-poly";
import { ActivityFeed, AttendanceSummary, TeamTodayList } from "./team-pulse";

/** Today's attendance for everyone plus the live activity feed. Used by HR and the COO. */
export function TeamPulsePage({ title, seed, team, activity, message, selfId }: { title: string; seed: number; team: TeamDay[]; activity: Activity[]; message?: string; selfId?: number }) {
  const date = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  return (
    <div className="bz-stagger grid grid-cols-1 gap-5 fit:h-full fit:min-h-0 lg:grid-cols-[minmax(0,1fr)_340px] xl:gap-6">
      <main className="flex min-h-0 flex-col gap-5">
        <div className="bz-lift rounded-[24px] bg-white px-4 py-3.5 sm:px-5">
          <h1 className="bz-display flex items-center gap-3 text-[1.8rem] font-semibold text-[var(--bz-ink)]">
            <PageMark seed={seed} />
            {title}
          </h1>
          <p className="text-[0.75rem] font-semibold text-[var(--bz-muted)]">{date} · updates live as people check in and move their tasks.</p>
        </div>
        <AttendanceSummary team={team} />
        <section className="bz-lift min-h-0 rounded-[24px] bg-white p-5 fit:flex-1 fit:overflow-y-auto">
          <h2 className="mb-1 text-[0.95rem] font-extrabold text-[var(--bz-ink)]">Today</h2>
          <TeamTodayList team={team} message={message} selfId={selfId} />
        </section>
      </main>
      <aside className="bz-pane flex min-h-0 flex-col rounded-[24px] p-4">
        <h2 className="mb-2 text-[0.95rem] font-extrabold">Live activity</h2>
        {/* capped outside fit mode so a long feed doesn't stretch the page */}
        <div className="max-h-[440px] min-h-0 flex-1 overflow-y-auto fit:max-h-none">
          <ActivityFeed items={activity} />
        </div>
      </aside>
    </div>
  );
}
