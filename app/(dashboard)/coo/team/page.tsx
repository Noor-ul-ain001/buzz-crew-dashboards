import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth/viewer";
import { today } from "@/lib/erp/dates";
import { listWork, recentActivity, teamToday, workSummary } from "@/lib/erp/work";
import { AvatarChip } from "../../_components/avatar";
import { LiveRefresh } from "../../_components/live-refresh";
import { PageMark } from "../../_components/low-poly";
import { ActivityFeed, AttendanceSummary, TeamTodayList } from "../../_components/team-pulse";
import { toAssignedTask } from "../../hr/_components/hr-data";

export const metadata: Metadata = {
  title: "Team today · The Buzz Crew",
};

const statusMeta = {
  todo: { label: "To do", chip: "bg-[#c8acdf]/40 text-[#5b3f86]" },
  doing: { label: "In progress", chip: "bg-[#3f97ab]/18 text-[#25788c]" },
  review: { label: "In review", chip: "bg-[#e5bd2e]/30 text-[#8a6a0c]" },
  done: { label: "Done", chip: "bg-[#3fbf7f]/18 text-[#1f7a4d]" },
} as const;

/** The COO's live view of the floor: attendance today, task progress and every update as it happens. */
export default async function CooTeamPage() {
  const v = await requireRole("coo");
  const t = today();
  const team = await teamToday(v);
  const sum = await workSummary(v);
  const activity = await recentActivity(v, 40);
  // Tasks that moved most recently first: newest activity, then open work by due date.
  const touched = new Set(activity.map((a) => a.task_id).filter(Boolean));
  const tasks = (await listWork(v))
    .map((x) => toAssignedTask(x, t))
    .sort((a, b) => Number(touched.has(b.id)) - Number(touched.has(a.id)))
    .slice(0, 25);
  const date = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="bz-stagger grid grid-cols-1 gap-5 fit:h-full fit:min-h-0 lg:grid-cols-[minmax(0,1fr)_340px] xl:gap-6">
      <LiveRefresh />
      <main className="flex min-h-0 flex-col gap-4 fit:overflow-y-auto">
        <div className="bz-lift rounded-[24px] bg-white px-4 py-3.5 sm:px-5">
          <h1 className="bz-display flex items-center gap-3 text-[1.8rem] font-semibold text-[var(--bz-ink)]">
            <PageMark seed={11} />
            Team today
          </h1>
          <p className="text-[0.75rem] font-semibold text-[var(--bz-muted)]">
            {date} · {sum.open} open tasks, {sum.in_progress} in progress, {sum.done_7d} completed this week · updates live
          </p>
        </div>

        <AttendanceSummary team={team} />

        <section className="bz-lift rounded-[24px] bg-white p-5">
          <h2 className="mb-1 text-[0.95rem] font-extrabold">Attendance</h2>
          <TeamTodayList team={team} message="/coo/messages" selfId={v.employeeId} />
        </section>

        <section className="bz-lift rounded-[24px] bg-white p-5">
          <div className="mb-1 flex items-center justify-between">
            <h2 className="text-[0.95rem] font-extrabold">Task progress</h2>
            <Link href={`/coo/assistant?q=${encodeURIComponent("Show workload and overdue tasks by person")}`} className="text-[0.7rem] font-extrabold text-[var(--bz-violet)] hover:underline">
              Ask Buzz AI
            </Link>
          </div>
          <ul>
            {tasks.map((x) => (
              <li key={x.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-t border-black/[0.05] py-2.5 first:border-t-0 sm:grid-cols-[minmax(0,1fr)_120px_90px_auto]">
                <span className="flex min-w-0 items-center gap-2.5">
                  <AvatarChip person={x.assignee} size="h-8 w-8" ring="ring-0" />
                  <span className="min-w-0 leading-tight">
                    <span className="block truncate text-[0.8rem] font-extrabold">{x.title}</span>
                    <span className="block truncate text-[0.66rem] font-semibold text-[#1b1d45]/50">
                      {x.assignee.name}
                      {x.by ? ` · from ${x.by.name}` : ""}
                    </span>
                  </span>
                </span>
                <span className="hidden items-center gap-2 sm:flex">
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#1b1d45]/[0.06]">
                    <span className="block h-full rounded-full" style={{ width: `${Math.max(x.progress, 4)}%`, background: "linear-gradient(90deg,#8c62b3,#3f97ab)" }} />
                  </span>
                  <span className="w-8 text-right text-[0.66rem] font-extrabold text-[#1b1d45]/50">{x.progress}%</span>
                </span>
                <span className={`hidden whitespace-nowrap text-[0.72rem] font-bold sm:block ${x.overdue ? "text-[#c0563f]" : x.dueToday ? "text-[#8a6a0c]" : "text-[#1b1d45]/55"}`}>{x.due}</span>
                <span className={`justify-self-end whitespace-nowrap rounded-full px-2.5 py-1 text-[0.64rem] font-extrabold ${statusMeta[x.status].chip}`}>{statusMeta[x.status].label}</span>
              </li>
            ))}
          </ul>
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
