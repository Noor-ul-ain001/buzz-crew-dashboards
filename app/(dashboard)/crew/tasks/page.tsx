import type { Metadata } from "next";
import { AvatarChip } from "../../_components/avatar";
import { Icon } from "../../_components/icon";
import { PageMark } from "../../_components/low-poly";
import { tasks, type Task } from "../_components/tasks";

export const metadata: Metadata = {
  title: "Tasks · The Buzz Crew",
};

const tabs = [
  { label: "All", count: 8 },
  { label: "Today", count: 1 },
  { label: "This week", count: 6 },
  { label: "Done", count: 23 },
];

const columns = [
  { key: "todo", title: "To do", dot: "#c8acdf", test: (t: Task) => t.progress < 25 },
  { key: "doing", title: "In progress", dot: "#3f97ab", test: (t: Task) => t.progress >= 25 && t.progress < 50 },
  { key: "review", title: "Almost done", dot: "#e5bd2e", test: (t: Task) => t.progress >= 50 },
];

const focusSteps = [
  { label: "Update login screen tokens", done: true },
  { label: "Fix login flow", done: false },
  { label: "QA on mobile", done: false },
];

function TaskTile({ task }: { task: Task }) {
  const today = task.day === "Today";
  return (
    <li>
      <button
        type="button"
        className={`bz-pane group block w-full rounded-[20px] p-3 text-left transition-transform hover:-translate-y-0.5 ${
          today ? "ring-2 ring-[#e5bd2e]/70" : ""
        }`}
      >
        <span className="flex items-center gap-2.5">
          <AvatarChip person={task.by} size="h-9 w-9" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[0.88rem] font-extrabold">{task.title}</span>
            <span className="block truncate text-[0.7rem] font-semibold text-[#1b1d45]/50">{task.meta}</span>
          </span>
        </span>
        <span className="mt-2.5 block truncate text-[0.74rem] font-bold">{task.next}</span>
        <span className="mt-1.5 flex items-center justify-between gap-2 text-[0.68rem] font-bold">
          <span
            className={`rounded-full px-2 py-0.5 text-[0.64rem] font-extrabold ${
              today ? "bg-[#e5bd2e] text-[#1b1d45]" : "bg-[#1b1d45]/[0.06] text-[#1b1d45]/70"
            }`}
          >
            {today ? "Due today" : `Due ${task.day} ${task.month}`}
          </span>
          <span className="flex shrink-0 items-center gap-1 text-[#1b1d45]/50">
            <Icon name="clock" className="h-3.5 w-3.5" /> {task.time}
          </span>
        </span>
        <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-[#1b1d45]/[0.06]">
          <span className="bz-grow block h-full rounded-full" style={{ width: `${Math.max(task.progress, 4)}%`, background: "linear-gradient(90deg,#8c62b3,#3f97ab)" }} />
        </span>
      </button>
    </li>
  );
}

export default function CrewTasksPage() {
  const focus = tasks.find((t) => t.day === "Today") ?? tasks[0];
  const ring = 2 * Math.PI * 34;

  return (
    <div className="grid gap-5 lg:h-full lg:min-h-0 xl:grid-cols-[minmax(0,1fr)_300px] xl:gap-6">
      <section className="flex min-w-0 flex-col gap-4 lg:min-h-0">
        {/* title, filters, view switch */}
        <header className="bz-rise flex flex-wrap items-center justify-between gap-3">
          <h1 className="bz-display flex items-center gap-3 text-[1.7rem] font-semibold">
            <PageMark seed={4} />
            Tasks
          </h1>
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            <div className="bz-pane bz-noscrollbar flex max-w-full gap-1 overflow-x-auto rounded-full p-1">
              {tabs.map((t, i) => (
                <button
                  type="button"
                  key={t.label}
                  aria-pressed={i === 0}
                  className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-[0.75rem] font-extrabold transition-colors ${
                    i === 0 ? "bz-glow text-[var(--bz-violet)]" : "text-[#1b1d45]/55 hover:text-[#1b1d45]"
                  }`}
                >
                  {t.label}
                  <span className="rounded-full bg-[#1b1d45]/[0.06] px-1.5 text-[0.64rem]">{t.count}</span>
                </button>
              ))}
            </div>
            <div className="bz-pane hidden gap-1 rounded-full p-1 sm:flex">
              <button type="button" aria-pressed="true" aria-label="Board view" className="bz-glow grid h-8 w-8 place-items-center rounded-full text-[var(--bz-violet)]">
                <Icon name="bars" className="h-4 w-4" />
              </button>
              <button type="button" aria-pressed="false" aria-label="List view" className="grid h-8 w-8 place-items-center rounded-full text-[#1b1d45]/55 hover:text-[#1b1d45]">
                <Icon name="log" className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        {/* board */}
        <div className="bz-stagger grid gap-4 md:grid-cols-3 lg:min-h-0 lg:flex-1">
          {columns.map((c) => {
            const items = tasks.filter(c.test);
            return (
              <div key={c.key} className="flex min-h-0 flex-col rounded-[24px] bg-white/35 p-3 ring-1 ring-white/80">
                <div className="flex items-center justify-between px-1 pb-3">
                  <h2 className="flex items-center gap-2 text-[0.82rem] font-extrabold">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.dot }} />
                    {c.title}
                    <span className="rounded-full bg-[#1b1d45]/[0.06] px-2 text-[0.66rem]">{items.length}</span>
                  </h2>
                  <button type="button" aria-label={`Add to ${c.title}`} className="grid h-7 w-7 place-items-center rounded-full text-[#1b1d45]/50 hover:bg-white hover:text-[#1b1d45]">
                    <Icon name="plus" className="h-4 w-4" />
                  </button>
                </div>
                <ul className="bz-stagger flex min-h-0 flex-col gap-2.5 lg:overflow-hidden">
                  {items.map((t) => (
                    <TaskTile key={t.title} task={t} />
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      {/* focus task */}
      <aside className="bz-stagger flex flex-col gap-3 md:grid md:grid-cols-2 md:items-start lg:max-xl:hidden xl:flex xl:min-h-0 xl:items-stretch">
        <section className="bz-pane relative flex flex-col overflow-hidden rounded-[24px] p-5">
          <span aria-hidden="true" className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-[#e5bd2e]/25 blur-2xl" />
          <p className="relative flex items-center gap-1.5 text-[0.7rem] font-extrabold uppercase tracking-[0.12em] text-[var(--bz-plum)]">
            <Icon name="sparkles" className="h-3.5 w-3.5 text-[var(--bz-gold)]" /> Focus now
          </p>
          <div className="relative mt-3 flex items-center gap-4">
            <svg viewBox="0 0 80 80" className="h-[84px] w-[84px] shrink-0 -rotate-90" aria-hidden="true">
              <circle cx="40" cy="40" r="34" fill="none" stroke="#1b1d45" strokeOpacity="0.07" strokeWidth="9" />
              <circle cx="40" cy="40" r="34" fill="none" stroke="url(#bz-focus)" strokeWidth="9" className="bz-ring-anim" strokeLinecap="round" strokeDasharray={`${(focus.progress / 100) * ring} ${ring}`} />
              <defs>
                <linearGradient id="bz-focus" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#8c62b3" />
                  <stop offset="100%" stopColor="#3f97ab" />
                </linearGradient>
              </defs>
            </svg>
            <div className="min-w-0">
              <p className="bz-display text-[1.3rem] font-semibold leading-tight">{focus.title}</p>
              <p className="text-[0.72rem] font-semibold text-[#1b1d45]/55">{focus.meta}</p>
              <p className="mt-1 text-[0.72rem] font-extrabold text-[#c0563f]">Due today · 17:00</p>
            </div>
          </div>

          <ul className="relative mt-4 space-y-2">
            {focusSteps.map((s) => (
              <li key={s.label} className="flex items-center gap-2.5 text-[0.78rem] font-bold">
                <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full ${s.done ? "bg-[#3f97ab] text-[#fff]" : "ring-2 ring-[#1b1d45]/15"}`}>
                  {s.done ? <Icon name="check" className="h-3 w-3" /> : null}
                </span>
                <span className={s.done ? "text-[#1b1d45]/45 line-through" : ""}>{s.label}</span>
              </li>
            ))}
          </ul>

          <div className="relative mt-5 flex gap-2">
            <button type="button" className="bz-glow-btn flex h-11 flex-1 items-center justify-center gap-2 rounded-full text-[0.8rem] font-extrabold text-[#fff]">
              <Icon name="check" className="h-4 w-4" /> Mark step done
            </button>
            <button type="button" aria-label="Ask AI about this task" className="bz-pane grid h-11 w-11 place-items-center rounded-full text-[var(--bz-violet)]">
              <Icon name="sparkles" className="h-[18px] w-[18px]" />
            </button>
          </div>
        </section>

        <section className="bz-pane bz-h760 rounded-[24px] p-4">
          <h2 className="text-[0.85rem] font-extrabold">This week</h2>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            {[
              { v: "8", l: "Open" },
              { v: "6", l: "Due" },
              { v: "23", l: "Done" },
            ].map((s) => (
              <div key={s.l} className="rounded-2xl bg-[#1b1d45]/[0.04] py-2.5">
                <p className="bz-display text-[1.25rem] font-semibold leading-none text-[var(--bz-violet)]">{s.v}</p>
                <p className="mt-1 text-[0.64rem] font-bold text-[#1b1d45]/50">{s.l}</p>
              </div>
            ))}
          </div>
        </section>
      </aside>
    </div>
  );
}
