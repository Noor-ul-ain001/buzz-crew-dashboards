"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AvatarChip } from "../../_components/avatar";
import { Icon } from "../../_components/icon";
import { PageMark } from "../../_components/low-poly";
import { isDueToday, tasksFor, type AssignedTask, type Staff } from "./hr-data";

type SortKey = "open" | "due" | "name" | "done";

const sorts: { key: SortKey; label: string }[] = [
  { key: "open", label: "Most open" },
  { key: "due", label: "Due today" },
  { key: "name", label: "Name A–Z" },
  { key: "done", label: "Completion" },
];

/** People & workload: searchable, sortable cards that deep-link into the task board and assign form. */
const dayChip: Record<string, { label: string; cls: string }> = {
  present: { label: "In today", cls: "bg-[#dff1f2] text-[#25788c]" },
  late: { label: "Late today", cls: "bg-[#fbf0c8] text-[#8a6a0c]" },
  remote: { label: "Remote", cls: "bg-[#efe5fa] text-[#6b3f98]" },
  leave: { label: "On leave", cls: "bg-[#c8acdf]/40 text-[#5b3f86]" },
  absent: { label: "Absent", cls: "bg-[#c0563f]/15 text-[#c0563f]" },
  not_in: { label: "Not in yet", cls: "bg-[#1b1d45]/[0.06] text-[#1b1d45]/55" },
};

type Props = { people: Staff[]; tasks: AssignedTask[]; attendance: Record<number, string> };

export function PeopleBoard({ people, tasks, attendance }: Props) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("open");

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = people
      .filter((person) => !q || person.name.toLowerCase().includes(q) || (person.role ?? "").toLowerCase().includes(q))
      .map((person) => {
        const mine = tasksFor(tasks, person);
        const open = mine.filter((t) => t.status !== "done");
        return {
          person,
          open: open.length,
          done: mine.length - open.length,
          dueToday: mine.filter(isDueToday).length,
          review: mine.filter((t) => t.status === "review").length,
          pct: mine.length ? Math.round(((mine.length - open.length) / mine.length) * 100) : 0,
          next: open[0],
        };
      });

    const by: Record<SortKey, (a: (typeof list)[number], b: (typeof list)[number]) => number> = {
      open: (a, b) => b.open - a.open || b.dueToday - a.dueToday,
      due: (a, b) => b.dueToday - a.dueToday || b.open - a.open,
      name: (a, b) => a.person.name.localeCompare(b.person.name),
      done: (a, b) => b.pct - a.pct || b.open - a.open,
    };
    return list.sort(by[sort]);
  }, [query, sort, people, tasks]);

  const busiest = rows.length ? rows.reduce((a, b) => (b.open > a.open ? b : a)) : null;

  return (
    <div className="flex flex-col gap-4 fit:h-full fit:min-h-0">
      <header className="bz-rise flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="bz-display flex items-center gap-3 text-[1.7rem] font-semibold">
            <PageMark seed={13} />
            People &amp; Workload
          </h1>
          <p className="mt-1 text-[0.76rem] font-semibold text-[#1b1d45]/55">
            Everyone&rsquo;s open tasks, who&rsquo;s due today, and who needs help.
          </p>
        </div>
        <Link
          href="/hr/assign"
          className="bz-glow-btn flex h-11 shrink-0 items-center justify-center gap-2 rounded-full px-5 text-[0.8rem] font-extrabold text-white"
        >
          <Icon name="plus" className="h-4 w-4" strokeWidth={2.4} /> Assign task
        </Link>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <label className="bz-pane flex h-10 min-w-0 flex-1 items-center gap-2 rounded-full px-3.5 sm:max-w-64">
          <Icon name="search" className="h-4 w-4 shrink-0 text-[#1b1d45]/40" />
          <span className="sr-only">Search people</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search people or roles…"
            className="min-w-0 flex-1 bg-transparent text-[0.8rem] font-semibold outline-none placeholder:text-[#1b1d45]/40"
          />
        </label>
        <div className="bz-pane bz-noscrollbar flex max-w-full gap-1 overflow-x-auto rounded-full p-1">
          {sorts.map((s) => (
            <button
              key={s.key}
              type="button"
              aria-pressed={sort === s.key}
              onClick={() => setSort(s.key)}
              className={`flex shrink-0 items-center whitespace-nowrap rounded-full px-3 py-1.5 text-[0.73rem] font-extrabold transition-colors ${
                sort === s.key ? "bz-glow text-[var(--bz-violet)]" : "text-[#1b1d45]/55 hover:text-[#1b1d45]"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div className="bz-stagger grid gap-3 sm:grid-cols-2 fit:min-h-0 fit:flex-1 fit:overflow-y-auto lg:pb-1 xl:grid-cols-3">
        {rows.map(({ person, open, done, dueToday, review, pct, next }) => (
          <article key={person.id} className="bz-pane flex flex-col rounded-[24px] p-4">
            <div className="flex items-center gap-3">
              <AvatarChip person={person} size="h-12 w-12" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[0.92rem] font-extrabold">{person.name}</p>
                <p className="truncate text-[0.7rem] font-semibold text-[#1b1d45]/50">{person.role}</p>
                {attendance[person.id] ? (
                  <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[0.6rem] font-extrabold ${(dayChip[attendance[person.id]] ?? dayChip.not_in).cls}`}>
                    {(dayChip[attendance[person.id]] ?? dayChip.not_in).label}
                  </span>
                ) : null}
              </div>
              {dueToday > 0 ? (
                <span
                  className="grid h-7 min-w-7 shrink-0 place-items-center rounded-full bg-[#e5bd2e] px-1.5 text-[0.66rem] font-extrabold text-[#1b1d45]"
                  title={`${dueToday} due today`}
                >
                  {dueToday}
                </span>
              ) : null}
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-[#1b1d45]/[0.04] py-2">
                <p className="bz-display text-[1.1rem] font-semibold leading-none text-[var(--bz-violet)]">{open}</p>
                <p className="mt-1 text-[0.6rem] font-bold text-[#1b1d45]/50">Open</p>
              </div>
              <div className="rounded-xl bg-[#1b1d45]/[0.04] py-2">
                <p className="bz-display text-[1.1rem] font-semibold leading-none text-[#25788c]">{review}</p>
                <p className="mt-1 text-[0.6rem] font-bold text-[#1b1d45]/50">Review</p>
              </div>
              <div className="rounded-xl bg-[#1b1d45]/[0.04] py-2">
                <p className="bz-display text-[1.1rem] font-semibold leading-none text-[#1f7a4d]">{done}</p>
                <p className="mt-1 text-[0.6rem] font-bold text-[#1b1d45]/50">Done</p>
              </div>
            </div>

            <div className="mt-3">
              <div className="flex items-center justify-between text-[0.66rem] font-bold text-[#1b1d45]/50">
                <span>Completion</span>
                <span>{pct}%</span>
              </div>
              <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-[#1b1d45]/[0.06]">
                <span
                  className="bz-grow block h-full rounded-full"
                  style={{ width: `${Math.max(pct, 3)}%`, background: "linear-gradient(90deg,#8c62b3,#3f97ab)" }}
                />
              </span>
            </div>

            <p className="mt-3 flex items-center gap-1.5 truncate text-[0.7rem] font-bold text-[#1b1d45]/55">
              <Icon name="tasks" className="h-3.5 w-3.5 shrink-0 text-[var(--bz-plum)]" />
              {next ? (
                <>
                  Next: <span className="truncate font-extrabold text-[#1b1d45]/80">{next.title}</span>
                </>
              ) : (
                "All tasks done — free for more"
              )}
            </p>

            <div className="mt-3 flex gap-2">
              <Link
                href={`/hr/tasks?person=${encodeURIComponent(person.name)}`}
                className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#1b1d45]/[0.05] text-[0.72rem] font-extrabold text-[var(--bz-violet)] transition-colors hover:bg-[#1b1d45]/[0.09]"
              >
                View tasks <Icon name="arrowRight" className="h-3.5 w-3.5" />
              </Link>
              <Link
                href={`/hr/messages?to=${person.id}`}
                aria-label={`Message ${person.name}`}
                title="Message privately"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#1b1d45]/[0.05] text-[var(--bz-violet)] transition-colors hover:bg-[#1b1d45]/[0.09]"
              >
                <Icon name="chat" className="h-4 w-4" strokeWidth={2.2} />
              </Link>
              <Link
                href={`/hr/assign?person=${encodeURIComponent(person.name)}`}
                aria-label={`Assign task to ${person.name}`}
                className="bz-glow-btn grid h-9 w-9 shrink-0 place-items-center rounded-full text-white"
              >
                <Icon name="plus" className="h-4 w-4" strokeWidth={2.4} />
              </Link>
            </div>
          </article>
        ))}
        {rows.length === 0 ? (
          <p className="rounded-[22px] bg-white/70 p-6 text-center text-[0.8rem] font-bold text-[#1b1d45]/45 sm:col-span-2 xl:col-span-3">
            No one matches “{query}”.
          </p>
        ) : null}
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-2 text-[0.74rem] font-bold text-[#1b1d45]/50">
        <span>
          {rows.length} of {people.length} employees · {tasks.length} tasks assigned
        </span>
        {busiest && busiest.open > 0 ? (
          <span className="flex items-center gap-1.5 text-[#c0563f]">
            <Icon name="alert" className="h-3.5 w-3.5" />
            {busiest.person.name} has the heaviest load ({busiest.open} open)
          </span>
        ) : null}
      </footer>
    </div>
  );
}
