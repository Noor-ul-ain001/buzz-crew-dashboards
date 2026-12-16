"use client";

import { useEffect, useOptimistic, useState, useTransition } from "react";
import { AvatarChip } from "../../_components/avatar";
import { Icon } from "../../_components/icon";
import { Overlay } from "../../_components/overlay";
import { ProgressSlider } from "../../_components/progress-slider";
import { PageMark } from "../../_components/low-poly";
import { updateTaskAction } from "../../actions";
import type { AssignedTask, Staff, Status } from "./hr-data";

type StatusFilter = "all" | Status;
type WhoFilter = "all" | string;

const statusMeta: Record<Status, { label: string; dot: string; chip: string }> = {
  todo: { label: "To do", dot: "#c8acdf", chip: "bg-[#c8acdf]/40 text-[#5b3f86]" },
  doing: { label: "In progress", dot: "#3f97ab", chip: "bg-[#3f97ab]/18 text-[#25788c]" },
  review: { label: "In review", dot: "#e5bd2e", chip: "bg-[#e5bd2e]/30 text-[#8a6a0c]" },
  done: { label: "Done", dot: "#3fbf7f", chip: "bg-[#3fbf7f]/18 text-[#1f7a4d]" },
};

const tabs: { key: StatusFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "todo", label: "To do" },
  { key: "doing", label: "In progress" },
  { key: "review", label: "In review" },
  { key: "done", label: "Done" },
];

const order: Status[] = ["todo", "doing", "review", "done"];

function StatusPill({ status }: { status: Status }) {
  const m = statusMeta[status];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[0.64rem] font-extrabold ${m.chip}`}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: m.dot }} />
      {m.label}
    </span>
  );
}

function DueCell({ t }: { t: AssignedTask }) {
  const today = t.dueToday;
  const late = t.overdue;
  return (
    <span
      className={`whitespace-nowrap text-[0.74rem] font-bold ${
        today ? "text-[#c0563f]" : late ? "text-[#8a6a0c]" : "text-[#1b1d45]/55"
      }`}
    >
      {today ? "Today" : t.due}
      {today ? <Icon name="alert" className="ml-1 inline h-3.5 w-3.5" /> : null}
    </span>
  );
}

function Progress({ value }: { value: number }) {
  return (
    <span className="flex items-center gap-2">
      <span className="h-1.5 min-w-14 flex-1 overflow-hidden rounded-full bg-[#1b1d45]/[0.06]">
        <span
          className="block h-full rounded-full"
          style={{ width: `${Math.max(value, 4)}%`, background: "linear-gradient(90deg,#8c62b3,#3f97ab)" }}
        />
      </span>
      <span className="w-8 text-right text-[0.66rem] font-extrabold text-[#1b1d45]/50">{value}%</span>
    </span>
  );
}

export type Props = { tasks: AssignedTask[]; people: Staff[]; initialQuery?: string; initialPerson?: string; initialStatus?: StatusFilter };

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

export function TaskStatusBoard({ tasks, people, initialQuery = "", initialPerson = "all", initialStatus = "all" }: Props) {
  const [items, apply] = useOptimistic(tasks, applyPatch);
  const [, startTransition] = useTransition();
  const [saveError, setSaveError] = useState("");
  const [status, setStatus] = useState<StatusFilter>(tabs.some((t) => t.key === initialStatus) ? initialStatus : "all");
  const [who, setWho] = useState<WhoFilter>(initialPerson === "all" || people.some((p) => p.name === initialPerson) ? initialPerson : "all");
  const [query, setQuery] = useState(initialQuery);
  const [openId, setOpenId] = useState<number | null>(null);

  const rows = items.filter(
    (t) =>
      (status === "all" || t.status === status) &&
      (who === "all" || t.assignee.name === who) &&
      t.title.toLowerCase().includes(query.trim().toLowerCase()),
  );

  const counts = (s: StatusFilter) => (s === "all" ? items.length : items.filter((t) => t.status === s).length);

  const selected = openId ? items.find((t) => t.id === openId) ?? null : null;

  useEffect(() => {
    if (!openId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openId]);

  /** Saves a status or progress change; the employee, HR and the COO all see it. */
  function save(p: Patch) {
    setSaveError("");
    startTransition(async () => {
      apply(p);
      const r = await updateTaskAction(p.id, { status: p.status, progress: p.progress });
      if (!r.ok) setSaveError(r.error ?? "Could not save the change.");
    });
  }
  const move = (id: number, next: Status) => save({ id, status: next });
  const setProgress = (id: number, value: number) => save({ id, progress: value });

  return (
    <div className="flex flex-col gap-4 fit:h-full fit:min-h-0">
      {/* header + filters */}
      <header className="bz-rise flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="bz-display flex items-center gap-3 text-[1.7rem] font-semibold">
            <PageMark seed={9} />
            Task Status
          </h1>
          <label className="bz-pane flex h-10 min-w-0 items-center gap-2 rounded-full px-3.5 sm:w-64">
            <Icon name="search" className="h-4 w-4 shrink-0 text-[#1b1d45]/40" />
            <span className="sr-only">Search tasks</span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tasks…"
              className="min-w-0 flex-1 bg-transparent text-[0.8rem] font-semibold outline-none placeholder:text-[#1b1d45]/40"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="bz-pane bz-noscrollbar flex max-w-full gap-1 overflow-x-auto rounded-full p-1">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                aria-pressed={status === t.key}
                onClick={() => setStatus(t.key)}
                className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-[0.75rem] font-extrabold transition-colors ${
                  status === t.key ? "bz-glow text-[var(--bz-violet)]" : "text-[#1b1d45]/55 hover:text-[#1b1d45]"
                }`}
              >
                {t.label}
                <span className="rounded-full bg-[#1b1d45]/[0.06] px-1.5 text-[0.64rem]">{counts(t.key)}</span>
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by employee"
            value={who}
            onChange={(e) => setWho(e.target.value)}
            className="bz-pane h-9 max-w-[45vw] rounded-full px-3 text-[0.75rem] font-extrabold text-[#1b1d45]/70 outline-none sm:max-w-none"
          >
            <option value="all">Everyone</option>
            {people.map((p) => (
              <option key={p.id} value={p.name}>
                {p.name}
              </option>
            ))}
          </select>

          {who !== "all" || query || status !== "all" ? (
            <button
              type="button"
              onClick={() => {
                setWho("all");
                setQuery("");
                setStatus("all");
              }}
              className="flex h-9 items-center gap-1.5 rounded-full px-3 text-[0.72rem] font-extrabold text-[#1b1d45]/55 hover:text-[#1b1d45]"
            >
              <Icon name="x" className="h-3.5 w-3.5" /> Clear
            </button>
          ) : null}
        </div>
      </header>

      {/* table on tablet+ */}
      <div className="bz-scroll hidden min-h-0 flex-1 overflow-y-auto rounded-[24px] bg-white/80 px-5 py-1 shadow-[0_22px_44px_-32px_rgb(27_35_100/0.38),inset_0_1px_0_#fff] backdrop-blur lg:block">
        <table className="w-full table-fixed text-left">
          <colgroup>
            <col className="w-[30%]" />
            <col className="w-[16%]" />
            <col className="w-[13%]" />
            <col className="w-[13%]" />
            <col className="w-[14%]" />
            <col />
          </colgroup>
          <thead className="sticky top-0 bg-white/95 backdrop-blur">
            <tr className="text-[0.7rem] text-[#1b1d45]/45">
              <th className="py-3 font-bold">Task</th>
              <th className="py-3 font-bold">Assignee</th>
              <th className="py-3 font-bold">Priority</th>
              <th className="py-3 font-bold">Due</th>
              <th className="py-3 font-bold">Status</th>
              <th className="py-3 font-bold">Progress</th>
            </tr>
          </thead>
          <tbody className="text-[0.8rem] font-bold">
            {rows.map((t) => (
              <tr
                key={t.id}
                onClick={() => setOpenId(t.id)}
                className="cursor-pointer [&>td]:border-t [&>td]:border-[#1b1d45]/[0.07] hover:bg-white/70"
              >
                <td className="py-3 pr-3">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenId(t.id);
                    }}
                    aria-label={`Open ${t.title}`}
                    className="block w-full truncate text-left font-extrabold hover:text-[var(--bz-violet)]"
                  >
                    {t.title}
                  </button>
                  <span className="block truncate text-[0.68rem] font-semibold text-[#1b1d45]/45">{t.project}</span>
                </td>
                <td className="py-3 pr-3">
                  <span className="flex items-center gap-2">
                    <AvatarChip person={t.assignee} size="h-7 w-7" ring="ring-0" />
                    <span className="truncate text-[0.76rem]">{t.assignee.name}</span>
                  </span>
                </td>
                <td className="py-3 pr-3">
                  <span
                    className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[0.64rem] font-extrabold ${
                      t.priority === "Urgent"
                        ? "bg-[#c0563f]/15 text-[#c0563f]"
                        : t.priority === "High"
                          ? "bg-[#e5bd2e]/30 text-[#8a6a0c]"
                          : "bg-[#1b1d45]/[0.06] text-[#1b1d45]/60"
                    }`}
                  >
                    {t.priority}
                  </span>
                </td>
                <td className="py-3 pr-3">
                  <DueCell t={t} />
                </td>
                <td className="py-3 pr-3">
                  <StatusPill status={t.status} />
                </td>
                <td className="py-3">
                  <Progress value={t.progress} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 ? (
          <p className="py-10 text-center text-[0.8rem] font-bold text-[#1b1d45]/45">No tasks match these filters.</p>
        ) : null}
      </div>

      {/* cards on phones/tablets */}
      <ul className="bz-stagger space-y-2.5 lg:hidden">
        {rows.map((t) => (
          <li key={t.id} className="rounded-[22px] bg-white/85 p-3.5 shadow-[0_18px_36px_-30px_rgb(27_35_100/0.4),inset_0_1px_0_#fff] backdrop-blur">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={() => setOpenId(t.id)}
                  aria-label={`Open ${t.title}`}
                  className="block max-w-full truncate text-left text-[0.85rem] font-extrabold hover:text-[var(--bz-violet)]"
                >
                  {t.title}
                </button>
                <p className="truncate text-[0.68rem] font-semibold text-[#1b1d45]/45">{t.project}</p>
              </div>
              <StatusPill status={t.status} />
            </div>
            <div className="mt-2.5 flex items-center gap-2">
              <AvatarChip person={t.assignee} size="h-7 w-7" ring="ring-0" />
              <span className="text-[0.74rem] font-bold">{t.assignee.name}</span>
              <span className="ml-auto flex items-center gap-2">
                <DueCell t={t} />
                <span className="rounded-full bg-[#1b1d45]/[0.06] px-2 py-0.5 text-[0.6rem] font-extrabold text-[#1b1d45]/60">
                  {t.priority}
                </span>
                <button
                  type="button"
                  aria-label={`Open ${t.title}`}
                  onClick={() => setOpenId(t.id)}
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#1b1d45]/[0.05] text-[#1b1d45]/55 hover:bg-[#1b1d45]/[0.1]"
                >
                  <Icon name="arrowRight" className="h-3.5 w-3.5" />
                </button>
              </span>
            </div>
            <div className="mt-2.5">
              <Progress value={t.progress} />
            </div>
          </li>
        ))}
        {rows.length === 0 ? (
          <li className="rounded-[22px] bg-white/70 p-6 text-center text-[0.8rem] font-bold text-[#1b1d45]/45">
            No tasks match these filters.
          </li>
        ) : null}
      </ul>

      <footer className="flex flex-wrap items-center justify-between gap-2 text-[0.74rem] font-bold text-[#1b1d45]/50">
        <span>
          {rows.length} of {items.length} tasks · live
        </span>
        {saveError ? (
          <span role="alert" className="flex items-center gap-1.5 text-[#c0563f]">
            <Icon name="alert" className="h-3.5 w-3.5" /> {saveError}
          </span>
        ) : (
          <span className="flex items-center gap-1.5">
            <Icon name="lock" className="h-3.5 w-3.5 text-[var(--bz-gold)]" />
            Employees update their own tasks; every change is logged.
          </span>
        )}
      </footer>

      {selected ? <TaskDrawer task={selected} onClose={() => setOpenId(null)} onMove={move} onProgress={setProgress} /> : null}
    </div>
  );
}

function TaskDrawer({
  task,
  onClose,
  onMove,
  onProgress,
}: {
  task: AssignedTask;
  onClose: () => void;
  onMove: (id: number, next: Status) => void;
  onProgress: (id: number, value: number) => void;
}) {
  const isDone = task.status === "done";

  return (
    <Overlay>
      <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#1b1d45]/40 backdrop-blur-[2px] sm:items-center sm:p-4" onClick={onClose} role="presentation">
        <div
          role="dialog"
          aria-modal="true"
          aria-label={task.title}
          onClick={(e) => e.stopPropagation()}
          className="bz-pane w-full max-w-md rounded-t-[28px] p-5 sm:rounded-[28px]"
        >
          <div className="flex items-start gap-3">
            <AvatarChip person={task.assignee} size="h-10 w-10" />
            <div className="min-w-0 flex-1">
              <p className="text-[0.98rem] font-extrabold leading-snug">{task.title}</p>
              <p className="text-[0.72rem] font-semibold text-[#1b1d45]/50">
                {task.project} · assigned {task.assigned}
                {task.by ? ` by ${task.by.name}` : ""}
              </p>
            </div>
            <button type="button" aria-label="Close" onClick={onClose} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[#1b1d45]/50 hover:bg-white">
              <Icon name="x" className="h-4 w-4" />
            </button>
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-2">
            <div className="rounded-2xl bg-[#1b1d45]/[0.04] p-3">
              <dt className="text-[0.64rem] font-bold text-[#1b1d45]/50">Assignee</dt>
              <dd className="mt-0.5 truncate text-[0.78rem] font-extrabold">{task.assignee.name}</dd>
            </div>
            <div className="rounded-2xl bg-[#1b1d45]/[0.04] p-3">
              <dt className="text-[0.64rem] font-bold text-[#1b1d45]/50">Due</dt>
              <dd className="mt-0.5 truncate text-[0.78rem] font-extrabold">
                <DueCell t={task} />
              </dd>
            </div>
            <div className="rounded-2xl bg-[#1b1d45]/[0.04] p-3">
              <dt className="text-[0.64rem] font-bold text-[#1b1d45]/50">Priority</dt>
              <dd className="mt-0.5 truncate text-[0.78rem] font-extrabold">{task.priority}</dd>
            </div>
            <div className="rounded-2xl bg-[#1b1d45]/[0.04] p-3">
              <dt className="text-[0.64rem] font-bold text-[#1b1d45]/50">Status</dt>
              <dd className="mt-0.5 truncate text-[0.78rem] font-extrabold">{statusMeta[task.status].label}</dd>
            </div>
          </dl>

          {task.details ? (
            <p className="mt-3 whitespace-pre-line rounded-2xl bg-[#1b1d45]/[0.04] p-3 text-[0.74rem] font-semibold leading-relaxed text-[#1b1d45]/70">{task.details}</p>
          ) : null}

          <ProgressSlider value={task.progress} onCommit={(n) => onProgress(task.id, n)} />

          <div className="mt-4">
            <p className="mb-1.5 text-[0.68rem] font-bold text-[#1b1d45]/55">Move to</p>
            <div className="bz-pane flex gap-1 rounded-full p-1">
              {order.map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={task.status === s}
                  onClick={() => onMove(task.id, s)}
                  className={`flex min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2 py-1.5 text-[0.7rem] font-extrabold transition-colors ${
                    task.status === s ? statusMeta[s].chip : "text-[#1b1d45]/55 hover:text-[#1b1d45]"
                  }`}
                >
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: statusMeta[s].dot }} />
                  <span className="truncate">{statusMeta[s].label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 flex gap-2">
            <button
              type="button"
              onClick={() => onMove(task.id, isDone ? "doing" : "done")}
              className="bz-glow-btn flex h-11 flex-1 items-center justify-center gap-2 rounded-full text-[0.8rem] font-extrabold text-[#fff]"
            >
              <Icon name={isDone ? "x" : "check"} className="h-4 w-4" /> {isDone ? "Reopen task" : "Mark as done"}
            </button>
            <a
              href={`/hr/assistant?q=${encodeURIComponent(`Tell me about ${task.title}`)}`}
              className="bz-pane flex h-11 flex-1 items-center justify-center gap-2 rounded-full text-[0.8rem] font-extrabold text-[var(--bz-violet)]"
            >
              <Icon name="sparkles" className="h-4 w-4" /> Ask Buzz AI
            </a>
          </div>
        </div>
      </div>
    </Overlay>
  );
}
