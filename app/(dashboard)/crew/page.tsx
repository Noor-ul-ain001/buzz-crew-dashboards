import type { Metadata } from "next";
import { requireRole } from "@/lib/auth/viewer";
import { addDays, iso, officeTime, today, todayDate } from "@/lib/erp/dates";
import { completionsByDay, listWork, myToday } from "@/lib/erp/work";
import { ActivityCard, CtaCard, FeatureCard, GlassCard, HomeGrid, PromptHero, RailCard } from "../_components/glass";
import { Icon } from "../_components/icon";
import { toAssignedTask } from "../hr/_components/hr-data";
import { TodayChecklist, type TodayItem } from "./_components/today-checklist";

export const metadata: Metadata = {
  title: "My Desk · The Buzz Crew",
};

const chips = [
  { label: "My deadlines", icon: "clock", href: "/crew/tasks", tint: "#6b3f98" },
  { label: "Leave balance", icon: "calendar", href: "/crew/leave", tint: "#8a6a0c" },
  { label: "Attendance", icon: "fingerprint", href: "/crew/attendance", tint: "#3f97ab" },
  { label: "More", icon: "sliders", href: "/crew/assistant", tint: "#24407a" },
] as const;

const tints = ["#c0563f", "#6b3f98", "#3f97ab", "#8a6a0c"];

export default async function CrewDeskPage() {
  const v = await requireRole("employee");
  const t = today();
  const raw = await listWork(v);
  const tasks = raw.map((x) => toAssignedTask(x, t));
  const completedOn = new Map(raw.map((x) => [x.id, x.completed_at]));
  const open = tasks.filter((x) => x.status !== "done");
  const att = await myToday(v);
  const weekAgo = iso(addDays(todayDate(), -6));
  const doneWeek = raw.filter((x) => x.status === "done" && (x.completed_at ?? "") >= weekAgo).length;
  const onTime = raw.filter((x) => x.status === "done" && x.completed_at && x.completed_at <= x.due_date).length;
  const doneAll = tasks.length - open.length;

  // Today: attendance first, then anything due today or overdue (and what was finished today).
  const todayItems: TodayItem[] = [
    { id: null, label: att?.check_in ? `Checked in · ${att.check_in}` : "Check in (Attendance page)", done: !!att?.check_in },
    ...tasks
      .filter((x) => x.dueToday || x.overdue || (x.status === "done" && completedOn.get(x.id) === t))
      .slice(0, 6)
      .map((x) => ({ id: x.id, label: x.title, done: x.status === "done" })),
  ];
  const upcoming = open.slice(0, 4);

  const hour = officeTime().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  return (
    <HomeGrid
      rail={
        <>
          <FeatureCard title="Your Daily Briefing" text="Ask Buzz AI to summarise your tasks and deadlines." href="/crew/assistant?q=Summarise%20my%20day" badge={`${open.length} open · ${open.filter((x) => x.dueToday).length} due today`} />
          <RailCard title="Today">
            <TodayChecklist items={todayItems} />
          </RailCard>
          <div className="bz-h760">
            <ActivityCard
              title="Your week"
              rows={[
                { label: "Tasks done (7 days)", value: String(doneWeek) },
                { label: "Open tasks", value: String(open.length) },
                { label: "Done on time", value: `${onTime} / ${doneAll}` },
              ]}
              points={await completionsByDay(v)}
            />
          </div>
          <div className="lg:mt-auto">
            <CtaCard icon="tasks" title="My tasks" text={`${open.length} open · ${open.filter((x) => x.dueToday).length} due today`} href="/crew/tasks" />
          </div>
        </>
      }
    >
      <PromptHero
        title={[`${greeting}, ${v.name}.`, "What’s next on your desk?"]}
        placeholder={["Ask about your tasks, leave or attendance…", "What’s due before Friday?", "How many leave days do I have left?", "Summarise my day in 30 seconds"]}
        action="/crew/assistant"
        chips={[...chips]}
      />

      {upcoming.length ? (
        <div className="bz-stagger mx-auto grid w-full max-w-[760px] grid-cols-2 gap-3 md:grid-cols-4">
          {upcoming.map((x, i) => (
            <GlassCard
              key={x.id}
              title={x.title}
              note={`${x.by ? `From ${x.by.name}` : x.project} · ${x.progress}%`}
              value={x.dueToday ? "Today" : x.overdue ? "Late" : x.due}
              icon={x.dueToday || x.overdue ? "alert" : "tasks"}
              tint={tints[i % tints.length]}
              href="/crew/tasks"
            />
          ))}
        </div>
      ) : (
        <p className="mx-auto rounded-[22px] bg-white/70 px-5 py-4 text-center text-[0.8rem] font-bold text-[#1b1d45]/55">No open tasks. New work from HR lands here.</p>
      )}

      <p className="flex items-center justify-center gap-1.5 text-[0.68rem] font-semibold text-[#1b1d45]/45">
        <Icon name="lock" className="h-3.5 w-3.5 shrink-0" />
        You see your own tasks and attendance. HR and the COO see your updates.
      </p>
    </HomeGrid>
  );
}
