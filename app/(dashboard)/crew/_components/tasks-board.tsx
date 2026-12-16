"use client";

import Link from "next/link";
import { useEffect, useOptimistic, useState, useTransition } from "react";
import { AvatarChip, type Person } from "../../_components/avatar";
import { Icon } from "../../_components/icon";
import { Overlay } from "../../_components/overlay";
import { PageMark } from "../../_components/low-poly";
import { ProgressSlider } from "../../_components/progress-slider";
import { addMyTaskAction, updateTaskAction } from "../../actions";
import type { AssignedTask, Status } from "../../hr/_components/hr-data";

const tabs = ["All", "Today", "This week", "Done"] as const;
type Tab = (typeof tabs)[number];

const columns: { key: Exclude<Status, "done">; title: string; dot: string }[] = [
  { key: "todo", title: "To do", dot: "#c8acdf" },
  { key: "doing", title: "In progress", dot: "#3f97ab" },
  { key: "review", title: "In review", dot: "#e5bd2e" },
];

const statusMeta: Record<Status, { label: string; dot: string; chip: string }> = {
  todo: { label: "To do", dot: "#c8acdf", chip: "bg-[#c8acdf]/40 text-[#5b3f86]" },
  doing: { label: "In progress", dot: "#3f97ab", chip: "bg-[#3f97ab]/18 text-[#25788c]" },
  review: { label: "In review", dot: "#e5bd2e", chip: "bg-[#e5bd2e]/30 text-[#8a6a0c]" },
  done: { label: "Done", dot: "#3fbf7f", chip: "bg-[#3fbf7f]/18 text-[#1f7a4d]" },
};
const order: Status[] = ["todo", "doing", "review", "done"];

const urgent = (t: AssignedTask) => t.dueToday || t.overdue;
const dueLabel = (t: AssignedTask) => (t.status === "done" ? `Due ${t.due}` : t.dueToday ? "Due today" : t.overdue ? t.due : `Due ${t.due}`);
const fromLabel = (t: AssignedTask) => (t.by ? `From ${t.by.name}` : "Added by you");

type Patch = { id: number; status?: Status; progress?: number };

/** Same rules as the server (lib/erp/work.ts updateTask), applied instantly while the save runs. */
function applyPatch(list: AssignedTask[], p: Patch): AssignedTask[] {
  return list.map((t) => {
    if (t.id !== p.id) return t;
    let { status, progress } = t;
    if (p.progress !== undefined) {
      progress = p.progress;
      status = progress === 100 ? "done" : status === "done" ? "doing" : status === "todo" && progress > 0 ? "doing" : status;
    }
    if (p.status) {
      if (p.status === "done") progress = 100;
      else if (t.status === "done") progress = Math.min(progress, 80);
      status = p.status;
    }
    return { ...t, status, progress };
  });
}

/** The employee's own tasks, from HR or added by themselves. Every change is saved and shows up for HR and the COO. */
export function TasksBoard({ tasks, me }: { tasks: AssignedTask[]; me: Person }) {
  const [items, apply] = useOptimistic(tasks, applyPatch);
  const [, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("All");
  const [view, setView] = useState<"board" | "list">("board");
  const [adding, setAdding] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [openId, setOpenId] = useState<number | null>(null);

  const open = items.filter((t) => t.status !== "done");
  const thisWeek = (t: AssignedTask) => t.overdue || t.dueIn <= 7;
  const counts: Record<Tab, number> = {
    All: open.length,
    Today: open.filter(urgent).length,
    "This week": open.filter(thisWeek).length,
    Done: items.length - open.length,
  };

  const visible = (() => {
    switch (tab) {
      case "Today":
        return open.filter(urgent);
      case "This week":
        return open.filter(thisWeek);
      case "Done":
        return items.filter((t) => t.status === "done");
      default:
        return open;
    }
  })();

  const focus = open.find(urgent) ?? open[0] ?? null;
  const ring = 2 * Math.PI * 34;
  const selected = openId ? (items.find((t) => t.id === openId) ?? null) : null;
  const showBoard = view === "board" && tab !== "Done";

  useEffect(() => {
    if (!openId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openId]);

  function save(p: Patch) {
    setError("");
    startTransition(async () => {
      apply(p);
      const r = await updateTaskAction(p.id, { status: p.status, progress: p.progress });
      if (!r.ok) setError(r.error ?? "Could not save the change.");
    });
  }

  function addTask(status: Status) {
    const title = draft.trim();
    setDraft("");
    setAdding(null);
    if (!title) return;
    startTransition(async () => {
      const r = await addMyTaskAction(title, status);
      if (!r.ok) setError(r.error ?? "Could not add the task.");
    });
  }

  /** The next step for a task: start it, send it for review, or finish it. */
  const nextStep = (t: AssignedTask): { label: string; status: Status } =>
    t.status === "todo" ? { label: "Start task", status: "doing" } : t.status === "doing" ? { label: "Send for review", status: "review" } : { label: "Mark as done", status: "done" };

  return (
    <div className="grid gap-5 fit:h-full fit:min-h-0 xl:grid-cols-[minmax(0,1fr)_300px] xl:gap-6">
      <section className="flex min-w-0 flex-col gap-4 fit:min-h-0">
        <header className="bz-rise flex flex-wrap items-center justify-between gap-3">
          <h1 className="bz-display flex items-center gap-3 text-[1.7rem] font-semibold">
            <PageMark seed={4} />
            Tasks
          </h1>
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            <div className="bz-pane bz-noscrollbar flex max-w-full gap-1 overflow-x-auto rounded-full p-1" role="tablist" aria-label="Filter tasks">
              {tabs.map((t) => (
                <button
                  type="button"
                  role="tab"
                  key={t}
                  aria-selected={tab === t}
                  onClick={() => setTab(t)}
                  className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-[0.75rem] font-extrabold transition-colors ${
                    tab === t ? "bz-glow text-[var(--bz-violet)]" : "text-[#1b1d45]/55 hover:text-[#1b1d45]"
                  }`}
                >
                  {t}
                  <span className="rounded-full bg-[#1b1d45]/[0.06] px-1.5 text-[0.64rem]">{counts[t]}</span>
                </button>
              ))}
            </div>
            <div className="bz-pane flex gap-1 rounded-full p-1">
              <button
                type="button"
                aria-pressed={showBoard}
                aria-label="Board view"
                onClick={() => setView("board")}
                className={`grid h-8 w-8 place-items-center rounded-full ${showBoard ? "bz-glow text-[var(--bz-violet)]" : "text-[#1b1d45]/55 hover:text-[#1b1d45]"}`}
              >
                <Icon name="bars" className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-pressed={!showBoard}
                aria-label="List view"
                onClick={() => setView("list")}
                className={`grid h-8 w-8 place-items-center rounded-full ${!showBoard ? "bz-glow text-[var(--bz-violet)]" : "text-[#1b1d45]/55 hover:text-[#1b1d45]"}`}
              >
                <Icon name="log" className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        {error ? (
          <p role="alert" className="flex items-center gap-2 rounded-2xl bg-[#c0563f]/10 px-4 py-2.5 text-[0.76rem] font-extrabold text-[#c0563f]">
            <Icon name="alert" className="h-4 w-4 shrink-0" /> {error}
          </p>
        ) : null}

        {showBoard ? (
          <div className="bz-stagger -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0 fit:min-h-0 fit:flex-1">
            {columns.map((c) => {
              const colItems = visible.filter((t) => t.status === c.key);
              return (
                <div key={c.key} className="flex min-h-0 min-w-[264px] shrink-0 snap-start flex-col rounded-[24px] bg-white/35 p-3 ring-1 ring-white/80 md:min-w-0">
                  <div className="flex items-center justify-between px-1 pb-3">
                    <h2 className="flex items-center gap-2 text-[0.82rem] font-extrabold">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.dot }} />
                      {c.title}
                      <span className="rounded-full bg-[#1b1d45]/[0.06] px-2 text-[0.66rem]">{colItems.length}</span>
                    </h2>
                    <button
                      type="button"
                      aria-label={`Add to ${c.title}`}
                      onClick={() => setAdding((a) => (a === c.key ? null : c.key))}
                      className="grid h-7 w-7 place-items-center rounded-full text-[#1b1d45]/50 hover:bg-white hover:text-[#1b1d45]"
                    >
                      <Icon name={adding === c.key ? "x" : "plus"} className="h-4 w-4" />
                    </button>
                  </div>

                  {adding === c.key ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        addTask(c.key);
                      }}
                      className="mb-2.5 flex items-center gap-1.5 rounded-2xl bg-white px-3 py-2 shadow-sm ring-1 ring-white/90"
                    >
                      <input
                        autoFocus
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => e.key === "Escape" && (setAdding(null), setDraft(""))}
                        placeholder="Task title…"
                        aria-label={`New task in ${c.title}`}
                        className="min-w-0 flex-1 bg-transparent text-[0.78rem] font-bold outline-none placeholder:text-[#1b1d45]/40"
                      />
                      <button type="submit" aria-label="Add task" className="bz-glow-btn grid h-7 w-7 shrink-0 place-items-center rounded-full text-white">
                        <Icon name="arrowRight" className="h-3.5 w-3.5" />
                      </button>
                    </form>
                  ) : null}

                  <ul className="bz-stagger flex min-h-0 flex-col gap-2.5 fit:flex-1 fit:overflow-y-auto">
                    {colItems.map((t) => (
                      <TaskTile key={t.id} task={t} me={me} onOpen={() => setOpenId(t.id)} />
                    ))}
                    {colItems.length === 0 ? (
                      <li className="rounded-[20px] border border-dashed border-[#1b1d45]/15 p-4 text-center text-[0.72rem] font-bold text-[#1b1d45]/45">Nothing here yet.</li>
                    ) : null}
                  </ul>
                </div>
              );
            })}
          </div>
        ) : (
          <ul className="bz-stagger flex min-w-0 flex-col gap-2.5 fit:min-h-0 fit:flex-1 fit:overflow-y-auto">
            {visible.map((t) => (
              <TaskRow key={t.id} task={t} me={me} onOpen={() => setOpenId(t.id)} />
            ))}
            {visible.length === 0 ? (
              <li className="rounded-[22px] bg-white/35 p-6 text-center text-[0.78rem] font-bold text-[#1b1d45]/45 ring-1 ring-white/80">
                {tab === "Done" ? "Nothing finished yet. Mark a task done and it lands here." : "No tasks in this filter."}
              </li>
            ) : null}
          </ul>
        )}
      </section>

      <aside className="bz-stagger flex flex-col gap-3 md:grid md:grid-cols-2 md:items-start lg:max-xl:hidden xl:flex xl:min-h-0 xl:items-stretch">
        <section className="bz-pane relative flex flex-col overflow-hidden rounded-[24px] p-5">
          <span aria-hidden="true" className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-[#e5bd2e]/25 blur-2xl" />
          <p className="relative flex items-center gap-1.5 text-[0.7rem] font-extrabold uppercase tracking-[0.12em] text-[var(--bz-plum)]">
            <Icon name="sparkles" className="h-3.5 w-3.5 text-[var(--bz-gold)]" /> Focus now
          </p>
          {focus ? (
            <>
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
                  <p className="text-[0.72rem] font-semibold text-[#1b1d45]/55">{fromLabel(focus)}</p>
                  <p className={`mt-1 text-[0.72rem] font-extrabold ${urgent(focus) ? "text-[#c0563f]" : "text-[#1b1d45]/55"}`}>
                    {dueLabel(focus)} · {focus.progress}%
                  </p>
                </div>
              </div>
              <div className="relative mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={() => save({ id: focus.id, status: nextStep(focus).status })}
                  className="bz-glow-btn flex h-11 flex-1 items-center justify-center gap-2 rounded-full text-[0.8rem] font-extrabold text-[#fff]"
                >
                  <Icon name="check" className="h-4 w-4" /> {nextStep(focus).label}
                </button>
                <button type="button" onClick={() => setOpenId(focus.id)} aria-label="Open task" className="bz-pane grid h-11 w-11 place-items-center rounded-full text-[var(--bz-violet)]">
                  <Icon name="arrowRight" className="h-[18px] w-[18px]" />
                </button>
              </div>
            </>
          ) : (
            <p className="relative mt-3 text-[0.8rem] font-bold text-[#1b1d45]/55">All clear. New tasks from HR will show up here.</p>
          )}
        </section>

        <section className="bz-pane rounded-[24px] p-4">
          <h2 className="text-[0.85rem] font-extrabold">This week</h2>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            {[
              { v: String(open.length), l: "Open" },
              { v: String(counts["This week"]), l: "Due" },
              { v: String(counts.Done), l: "Done" },
            ].map((s) => (
              <div key={s.l} className="rounded-2xl bg-[#1b1d45]/[0.04] py-2.5">
                <p className="bz-display text-[1.25rem] font-semibold leading-none text-[var(--bz-violet)]">{s.v}</p>
                <p className="mt-1 text-[0.64rem] font-bold text-[#1b1d45]/50">{s.l}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 flex items-start gap-1.5 text-[0.66rem] font-semibold leading-relaxed text-[#1b1d45]/50">
            <Icon name="lock" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--bz-gold)]" />
            HR and the COO see every status change you make.
          </p>
        </section>
      </aside>

      {selected ? (
        <Overlay>
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#1b1d45]/40 backdrop-blur-[2px] sm:items-center sm:p-4" onClick={() => setOpenId(null)} role="presentation">
            <div role="dialog" aria-modal="true" aria-label={selected.title} onClick={(e) => e.stopPropagation()} className="bz-pane w-full max-w-md rounded-t-[28px] p-5 sm:rounded-[28px]">
              <div className="flex items-start gap-3">
                <AvatarChip person={selected.by ?? me} size="h-10 w-10" />
                <div className="min-w-0 flex-1">
                  <p className="text-[0.98rem] font-extrabold leading-snug">{selected.title}</p>
                  <p className="text-[0.72rem] font-semibold text-[#1b1d45]/50">
                    {fromLabel(selected)} · {selected.project} · assigned {selected.assigned}
                  </p>
                </div>
                <button type="button" aria-label="Close" onClick={() => setOpenId(null)} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[#1b1d45]/50 hover:bg-white">
                  <Icon name="x" className="h-4 w-4" />
                </button>
              </div>

              {selected.details ? (
                <p className="mt-3 whitespace-pre-line rounded-2xl bg-[#1b1d45]/[0.04] p-3 text-[0.74rem] font-semibold leading-relaxed text-[#1b1d45]/70">{selected.details}</p>
              ) : null}

              <dl className="mt-4 grid grid-cols-2 gap-2">
                <div className="rounded-2xl bg-[#1b1d45]/[0.04] p-3">
                  <dt className="text-[0.64rem] font-bold text-[#1b1d45]/50">Due</dt>
                  <dd className={`mt-0.5 truncate text-[0.78rem] font-extrabold ${urgent(selected) ? "text-[#c0563f]" : ""}`}>{dueLabel(selected)}</dd>
                </div>
                <div className="rounded-2xl bg-[#1b1d45]/[0.04] p-3">
                  <dt className="text-[0.64rem] font-bold text-[#1b1d45]/50">Priority</dt>
                  <dd className="mt-0.5 truncate text-[0.78rem] font-extrabold">{selected.priority}</dd>
                </div>
              </dl>

              <ProgressSlider value={selected.progress} onCommit={(n) => save({ id: selected.id, progress: n })} />

              <div className="mt-4">
                <p className="mb-1.5 text-[0.68rem] font-bold text-[#1b1d45]/55">Status</p>
                <div className="bz-pane flex gap-1 rounded-full p-1">
                  {order.map((s) => (
                    <button
                      key={s}
                      type="button"
                      aria-pressed={selected.status === s}
                      onClick={() => save({ id: selected.id, status: s })}
                      className={`flex min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2 py-1.5 text-[0.7rem] font-extrabold transition-colors ${
                        selected.status === s ? statusMeta[s].chip : "text-[#1b1d45]/55 hover:text-[#1b1d45]"
                      }`}
                    >
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: statusMeta[s].dot }} />
                      <span className="truncate">{statusMeta[s].label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-5 flex gap-2">
                {selected.status === "done" ? (
                  <button type="button" onClick={() => save({ id: selected.id, status: "doing" })} className="bz-pane flex h-11 flex-1 items-center justify-center gap-2 rounded-full text-[0.8rem] font-extrabold text-[var(--bz-violet)]">
                    <Icon name="x" className="h-4 w-4" /> Reopen task
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      save({ id: selected.id, status: "done" });
                      setOpenId(null);
                    }}
                    className="bz-glow-btn flex h-11 flex-1 items-center justify-center gap-2 rounded-full text-[0.8rem] font-extrabold text-[#fff]"
                  >
                    <Icon name="check" className="h-4 w-4" /> Mark as done
                  </button>
                )}
                <Link
                  href={`/crew/assistant?q=${encodeURIComponent(`Tell me about ${selected.title}`)}`}
                  className="bz-pane flex h-11 flex-1 items-center justify-center gap-2 rounded-full text-[0.8rem] font-extrabold text-[var(--bz-violet)]"
                >
                  <Icon name="sparkles" className="h-4 w-4" /> Ask Buzz AI
                </Link>
              </div>
            </div>
          </div>
        </Overlay>
      ) : null}
    </div>
  );
}

function TaskTile({ task, me, onOpen }: { task: AssignedTask; me: Person; onOpen: () => void }) {
  const hot = urgent(task);
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Open ${task.title}`}
        className={`bz-pane group block w-full rounded-[20px] p-3 text-left transition-transform hover:-translate-y-0.5 ${hot ? "ring-2 ring-[#e5bd2e]/70" : ""}`}
      >
        <span className="flex items-center gap-2.5">
          <AvatarChip person={task.by ?? me} size="h-9 w-9" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[0.88rem] font-extrabold">{task.title}</span>
            <span className="block truncate text-[0.7rem] font-semibold text-[#1b1d45]/50">{fromLabel(task)}</span>
          </span>
        </span>
        <span className="mt-2.5 block truncate text-[0.74rem] font-bold">{task.project}</span>
        <span className="mt-1.5 flex items-center justify-between gap-2 text-[0.68rem] font-bold">
          <span className={`rounded-full px-2 py-0.5 text-[0.64rem] font-extrabold ${hot ? "bg-[#e5bd2e] text-[#1b1d45]" : "bg-[#1b1d45]/[0.06] text-[#1b1d45]/70"}`}>{dueLabel(task)}</span>
          <span className="shrink-0 text-[#1b1d45]/50">{task.priority}</span>
        </span>
        <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-[#1b1d45]/[0.06]">
          <span className="bz-grow block h-full rounded-full" style={{ width: `${Math.max(task.progress, 4)}%`, background: "linear-gradient(90deg,#8c62b3,#3f97ab)" }} />
        </span>
      </button>
    </li>
  );
}

function TaskRow({ task, me, onOpen }: { task: AssignedTask; me: Person; onOpen: () => void }) {
  const hot = urgent(task);
  const m = statusMeta[task.status];
  return (
    <li>
      <button type="button" onClick={onOpen} aria-label={`Open ${task.title}`} className="bz-pane flex w-full items-center gap-3 rounded-[20px] p-3 text-left transition-transform hover:-translate-y-0.5">
        <AvatarChip person={task.by ?? me} size="h-9 w-9" />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className={`truncate text-[0.88rem] font-extrabold ${task.status === "done" ? "text-[#1b1d45]/55 line-through" : ""}`}>{task.title}</span>
            <span className="hidden shrink-0 text-[0.68rem] font-semibold text-[#1b1d45]/45 sm:inline">{fromLabel(task)}</span>
          </span>
          <span className="mt-1 flex items-center gap-2 text-[0.7rem] font-bold text-[#1b1d45]/55">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: m.dot }} />
            {m.label}
            <span className="text-[#1b1d45]/30">·</span>
            <span className="truncate">{task.project}</span>
          </span>
        </span>
        <span className={`hidden shrink-0 rounded-full px-2 py-0.5 text-[0.64rem] font-extrabold sm:block ${hot ? "bg-[#e5bd2e] text-[#1b1d45]" : "bg-[#1b1d45]/[0.06] text-[#1b1d45]/70"}`}>{dueLabel(task)}</span>
        <span className="flex w-16 shrink-0 flex-col items-end gap-1">
          <span className="text-[0.66rem] font-extrabold text-[#1b1d45]/55">{task.progress}%</span>
          <span className="block h-1.5 w-full overflow-hidden rounded-full bg-[#1b1d45]/[0.06]">
            <span className="block h-full rounded-full" style={{ width: `${Math.max(task.progress, 4)}%`, background: "linear-gradient(90deg,#8c62b3,#3f97ab)" }} />
          </span>
        </span>
        <Icon name="arrowRight" className="h-4 w-4 shrink-0 text-[#1b1d45]/35" />
      </button>
    </li>
  );
}
