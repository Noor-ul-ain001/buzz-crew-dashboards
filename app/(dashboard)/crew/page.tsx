import type { Metadata } from "next";
import { ActivityCard, CtaCard, FeatureCard, GlassCard, HomeGrid, PromptHero, RailCard } from "../_components/glass";
import { Icon } from "../_components/icon";
import { tasks } from "./_components/tasks";

export const metadata: Metadata = {
  title: "My Desk · The Buzz Crew",
};

const chips = [
  { label: "My deadlines", icon: "clock", href: "/crew/tasks", tint: "#6b3f98" },
  { label: "Leave balance", icon: "calendar", href: "/crew/leave", tint: "#8a6a0c" },
  { label: "Attendance", icon: "fingerprint", href: "/crew/attendance", tint: "#3f97ab" },
  { label: "More", icon: "sliders", href: "/crew/assistant", tint: "#24407a" },
] as const;

const today = [
  { label: "Checked in · 09:02", done: true },
  { label: "Daily stand-up", done: true },
  { label: "Fix login flow", done: false },
  { label: "Review client slides", done: false },
];

const tints = ["#c0563f", "#6b3f98", "#3f97ab", "#8a6a0c"];

export default function CrewDeskPage() {
  const featured = tasks[3];
  const upcoming = [featured, tasks[0], tasks[1], tasks[2]];

  return (
    <HomeGrid
      rail={
        <>
          <FeatureCard title="Your Daily Briefing" text="Today's tasks and deadlines, read out in 30 seconds." href="/crew/assistant" badge="AI summary · 00:30" />
          <RailCard title="Today">
            <ul className="space-y-2">
              {today.map((t) => (
                <li key={t.label} className="flex items-center gap-2.5 text-[0.76rem] font-bold">
                  <span
                    className={`grid h-5 w-5 shrink-0 place-items-center rounded-full ${
                      t.done ? "bg-[#3f97ab] text-[#fff]" : "ring-2 ring-[#1b1d45]/15"
                    }`}
                  >
                    {t.done ? <Icon name="check" className="h-3 w-3" /> : null}
                  </span>
                  <span className={t.done ? "text-[#1b1d45]/50 line-through" : ""}>{t.label}</span>
                </li>
              ))}
            </ul>
          </RailCard>
          <div className="bz-h760">
            <ActivityCard
              title="Your week"
              rows={[
                { label: "Tasks done", value: "12 / 18" },
                { label: "Focus time", value: "21 h" },
                { label: "On-time streak", value: "5 days" },
              ]}
              points={[3, 5, 4, 7, 6, 8, 7, 9, 8, 10, 11, 12]}
            />
          </div>
          <div className="lg:mt-auto">
            <CtaCard icon="bars" title="Crew Leaderboard" text="You're #3 this week · 91% done" href="/crew/tasks" />
          </div>
        </>
      }
    >
      <PromptHero
        title={["Good morning, Ayesha.", "What’s next on your desk?"]}
        placeholder={["Ask about your tasks, leave or attendance…", "What’s due before Friday?", "How many leave days do I have left?", "Summarise my day in 30 seconds"]}
        chips={[...chips]}
      />

      <div className="bz-stagger mx-auto grid w-full max-w-[760px] grid-cols-2 gap-3 md:grid-cols-4">
        {upcoming.map((t, i) => (
          <GlassCard
            key={t.title}
            title={t.title}
            note={`${t.next} · ${t.time}`}
            value={i === 0 ? "Today" : t.day}
            icon={i === 0 ? "alert" : "tasks"}
            tint={tints[i]}
            href="/crew/tasks"
          />
        ))}
      </div>

      <p className="flex items-center justify-center gap-1.5 text-[0.68rem] font-semibold text-[#1b1d45]/45">
        <Icon name="lock" className="h-3.5 w-3.5 shrink-0" />
        You see your own tasks, attendance and team progress.
      </p>
    </HomeGrid>
  );
}
