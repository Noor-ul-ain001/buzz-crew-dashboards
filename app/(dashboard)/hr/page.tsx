import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth/viewer";
import { officeTime, today } from "@/lib/erp/dates";
import { completionsByDay, listWork, recentActivity, teamToday, workSummary } from "@/lib/erp/work";
import { AvatarChip } from "../_components/avatar";
import { ActivityCard, CtaCard, GlassCard, HomeGrid, PromptHero, RailCard } from "../_components/glass";
import { Icon } from "../_components/icon";
import { ActivityFeed } from "../_components/team-pulse";
import { toAssignedTask } from "./_components/hr-data";

export const metadata: Metadata = {
  title: "HR Desk · The Buzz Crew",
};

const chips = [
  { label: "Assign a task", icon: "plus", href: "/hr/assign", tint: "#6b3f98" },
  { label: "Task status", icon: "tasks", href: "/hr/tasks", tint: "#3f97ab" },
  { label: "Attendance today", icon: "fingerprint", href: "/hr/attendance", tint: "#8a6a0c" },
  { label: "Ask AI", icon: "sparkles", href: "/hr/assistant", tint: "#24407a" },
] as const;

export default async function HrDeskPage() {
  const v = await requireRole("hr");
  const t = today();
  const tasks = (await listWork(v)).map((x) => toAssignedTask(x, t));
  const sum = await workSummary(v);
  const team = await teamToday(v);
  const activity = await recentActivity(v, 6);
  const dueToday = tasks.filter((x) => x.dueToday);
  const checkedIn = team.filter((x) => x.check_in).length;
  const notIn = team.filter((x) => x.status === "not_in");

  const openBy = new Map<number, { name: string; open: number }>();
  for (const x of tasks) {
    if (x.status === "done") continue;
    const cur = openBy.get(x.assignee.id) ?? { name: x.assignee.name, open: 0 };
    cur.open++;
    openBy.set(x.assignee.id, cur);
  }
  const busiest = [...openBy.values()].sort((a, b) => b.open - a.open)[0];

  const hour = officeTime().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  return (
    <HomeGrid
      rail={
        <>
          <RailCard
            title="Live activity"
            action={<Link href="/hr/attendance" className="text-[0.7rem] font-extrabold text-[var(--bz-violet)] hover:underline">View all</Link>}
          >
            <ActivityFeed items={activity} empty="No check-ins or task updates yet." />
          </RailCard>
          <RailCard
            title={`Due today (${dueToday.length})`}
            action={<Link href="/hr/tasks?status=todo" className="text-[0.7rem] font-extrabold text-[var(--bz-violet)] hover:underline">View all</Link>}
          >
            {dueToday.length ? (
              <ul className="space-y-2">
                {dueToday.slice(0, 5).map((x) => (
                  <li key={x.id}>
                    <Link href={`/hr/tasks?q=${encodeURIComponent(x.title)}`} className="flex items-center gap-2 rounded-lg px-1 py-1 transition-colors hover:bg-white/70">
                      <AvatarChip person={x.assignee} size="h-7 w-7" />
                      <span className="min-w-0 flex-1 truncate text-[0.76rem] font-bold">{x.title}</span>
                      <span className="shrink-0 rounded-full bg-[#e5bd2e] px-2 py-0.5 text-[0.62rem] font-extrabold text-[#1b1d45]">{x.progress}%</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[0.74rem] font-semibold text-[#1b1d45]/50">Nothing due today.</p>
            )}
          </RailCard>
          <div className="bz-h760">
            <ActivityCard
              title="This week"
              rows={[
                { label: "Tasks assigned", value: String(sum.assigned_7d) },
                { label: "In progress", value: String(sum.in_progress) },
                { label: "Completed", value: String(sum.done_7d) },
              ]}
              points={await completionsByDay(v)}
            />
          </div>
          <div className="lg:mt-auto">
            <CtaCard icon="plus" title="Assign new task" text="Pick people, set a due date" href="/hr/assign" />
          </div>
        </>
      }
    >
      <PromptHero
        title={[`${greeting}, ${v.name}.`, "Who needs what today?"]}
        placeholder={["Ask about workload, attendance or leave…", "Who has the lightest workload this week?", "Which tasks are due today?", "Who was late this week?"]}
        action="/hr/assistant"
        chips={[...chips]}
      />

      <div className="bz-stagger mx-auto grid w-full max-w-[760px] grid-cols-2 gap-3 md:grid-cols-4">
        <GlassCard title="Checked in" note={`of ${team.length} today`} value={String(checkedIn)} icon="fingerprint" tint="#3f97ab" href="/hr/attendance" />
        <GlassCard title="Due today" note="Needs a push" value={String(sum.due_today)} icon="clock" tint="#c0563f" href="/hr/tasks" />
        <GlassCard title="In progress" note="Being worked on" value={String(sum.in_progress)} icon="trend" tint="#6b3f98" href="/hr/tasks?status=doing" />
        <GlassCard title="Completed" note="Last 7 days" value={String(sum.done_7d)} icon="check" tint="#8a6a0c" href="/hr/tasks?status=done" />
      </div>

      {busiest || notIn.length ? (
        <div className="mx-auto flex w-full max-w-[760px] items-center gap-3 rounded-[22px] bg-white/70 px-4 py-3 backdrop-blur">
          <Icon name="alert" className="h-5 w-5 shrink-0 text-[#c0563f]" />
          <p className="min-w-0 flex-1 text-[0.76rem] font-bold leading-relaxed text-[#1b1d45]/70">
            {notIn.length ? (
              <>
                <b>{notIn.length}</b> not checked in yet ({notIn.slice(0, 3).map((x) => x.person.name).join(", ")}
                {notIn.length > 3 ? "…" : ""}).{" "}
              </>
            ) : null}
            {busiest ? (
              <>
                <b>{busiest.name}</b> carries the most open tasks ({busiest.open}).
              </>
            ) : null}
          </p>
          <Link href="/hr/people" className="shrink-0 rounded-full bg-[#1b1d45] px-3.5 py-1.5 text-[0.7rem] font-extrabold text-white">
            Rebalance
          </Link>
        </div>
      ) : null}
    </HomeGrid>
  );
}
