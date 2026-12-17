"use client";

import { useEffect, useState, useTransition } from "react";
import type { ReportKind, WorkReport } from "@/lib/erp/updates";
import { toPerson } from "../coo/_components/erp-ui";
import { acknowledgeReportAction, type Area } from "../report-actions";
import { AvatarChip } from "./avatar";
import { Icon, type IconName } from "./icon";
import { officeTime } from "@/lib/erp/dates";

/* Work reports: the HR / COO review board and the employee's own history. */

export const kindMeta: Record<ReportKind, { label: string; icon: IconName; chip: string; edge: string }> = {
  update: { label: "Progress update", icon: "tasks", chip: "bg-[#3f97ab]/15 text-[#25788c]", edge: "#3f97ab" },
  done: { label: "Task completed", icon: "check", chip: "bg-[#3fbf7f]/18 text-[#1f7a4d]", edge: "#3fbf7f" },
  blocker: { label: "Blocked, need help", icon: "alert", chip: "bg-[#c0563f]/12 text-[#c0563f]", edge: "#c0563f" },
  issue: { label: "Issue or concern", icon: "alert", chip: "bg-[#e5bd2e]/30 text-[#8a6a0c]", edge: "#e5bd2e" },
};

function when(at: string) {
  const d = officeTime(at);
  const t = officeTime();
  const y = new Date(t);
  y.setDate(t.getDate() - 1);
  const time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (d.toDateString() === t.toDateString()) return `Today · ${time}`;
  if (d.toDateString() === y.toDateString()) return `Yesterday · ${time}`;
  return `${d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} · ${time}`;
}

function KindChip({ kind }: { kind: ReportKind }) {
  const m = kindMeta[kind];
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[0.64rem] font-extrabold ${m.chip}`}>
      <Icon name={m.icon} className="h-3 w-3" strokeWidth={2.4} />
      {m.label}
    </span>
  );
}

function TaskLine({ r }: { r: WorkReport }) {
  if (!r.task) return null;
  return (
    <p className="mt-2 flex flex-wrap items-center gap-2 text-[0.72rem] font-bold text-[#1b1d45]/60">
      <Icon name="tasks" className="h-3.5 w-3.5 shrink-0" />
      <span className="truncate">{r.task.title}</span>
      {r.progress != null ? (
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-16 overflow-hidden rounded-full bg-[#1b1d45]/[0.07]">
            <span className="block h-full rounded-full" style={{ width: `${Math.max(r.progress, 4)}%`, background: "linear-gradient(90deg,#8c62b3,#3f97ab)" }} />
          </span>
          {r.progress}%
        </span>
      ) : null}
    </p>
  );
}

function AckLine({ r }: { r: WorkReport }) {
  if (!r.ack) return null;
  return (
    <p className="mt-2.5 flex items-start gap-1.5 rounded-xl bg-[#3fbf7f]/10 px-3 py-2 text-[0.7rem] font-bold text-[#1f7a4d]">
      <Icon name="check" className="mt-px h-3.5 w-3.5 shrink-0" strokeWidth={2.6} />
      <span>
        Seen by {r.ack.by} · <span suppressHydrationWarning>{when(r.ack.at)}</span>
        {r.ack.note ? <span className="mt-0.5 block font-semibold text-[#1f7a4d]/85">“{r.ack.note}”</span> : null}
      </span>
    </p>
  );
}

/** Scrolls to and briefly rings the report named in `?r=` (from a notification). */
function useFocus(id: number | undefined) {
  const [ring, setRing] = useState(id ?? null);
  useEffect(() => {
    if (!id) return;
    document.getElementById(`report-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    const t = setTimeout(() => setRing(null), 2500);
    return () => clearTimeout(t);
  }, [id]);
  return ring;
}

type Filter = "all" | "open" | ReportKind;
const filters: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "open", label: "Needs review" },
  { key: "blocker", label: "Blockers" },
  { key: "issue", label: "Issues" },
  { key: "done", label: "Completed" },
  { key: "update", label: "Updates" },
];

function AckButton({ area, r }: { area: Area; r: WorkReport }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  function send() {
    setError("");
    start(async () => {
      const res = await acknowledgeReportAction(area, r.id, note);
      if (!res.ok) setError(res.error ?? "Couldn't save.");
    });
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="bz-glow-btn flex h-9 items-center gap-1.5 rounded-full px-4 text-[0.74rem] font-extrabold text-white">
        <Icon name="check" className="h-3.5 w-3.5" strokeWidth={2.6} /> Acknowledge
      </button>
    );
  }
  return (
    <div className="mt-2.5 flex w-full flex-col gap-2 sm:flex-row sm:items-center">
      <label className="min-w-0 flex-1">
        <span className="sr-only">Note for {r.person.name} (optional)</span>
        <input
          autoFocus
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") send();
            if (e.key === "Escape") setOpen(false);
          }}
          maxLength={500}
          placeholder={`Reply to ${r.person.name} (optional)…`}
          className="h-10 w-full rounded-full bg-[#f3eff7] px-4 text-[0.78rem] font-semibold text-[var(--bz-ink)] outline-none placeholder:text-[#1b1d45]/40 focus:ring-2 focus:ring-[var(--bz-violet)]/30"
        />
      </label>
      <div className="flex gap-2">
        <button type="button" onClick={send} disabled={pending} className="bz-glow-btn h-10 rounded-full px-4 text-[0.74rem] font-extrabold text-white disabled:opacity-60">
          {pending ? "Saving…" : "Mark seen"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="h-10 rounded-full px-3 text-[0.74rem] font-extrabold text-[#1b1d45]/50 hover:text-[#1b1d45]">
          Cancel
        </button>
      </div>
      {error ? <p role="alert" className="text-[0.72rem] font-bold text-[#c0563f]">{error}</p> : null}
    </div>
  );
}

/** HR and the COO: every report as it comes in, filterable, with acknowledge. */
export function ReportsBoard({ area, reports, focus }: { area: Area; reports: WorkReport[]; focus?: number }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [domain, setDomain] = useState("all");
  const ring = useFocus(focus);
  const domains = [...new Set(reports.map((r) => r.person.department))].sort();
  const count = (f: Filter) => reports.filter((r) => (f === "all" ? true : f === "open" ? !r.ack : r.kind === f)).length;
  const rows = reports.filter(
    (r) => (filter === "all" || (filter === "open" ? !r.ack : r.kind === filter)) && (domain === "all" || r.person.department === domain),
  );
  const blockers = reports.filter((r) => r.kind === "blocker" && !r.ack).length;

  return (
    <div className="flex flex-col gap-4 fit:h-full fit:min-h-0">
      <header className="bz-rise flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="bz-display text-[1.7rem] font-semibold text-[var(--bz-ink)]">Employee reports</h1>
            <p className="text-[0.76rem] font-semibold text-[#1b1d45]/55">
              Reports land here the moment they&rsquo;re sent{blockers ? ` · ${blockers} blocker${blockers === 1 ? "" : "s"} waiting` : ""}.
            </p>
          </div>
          {domains.length > 1 ? (
            <label className="flex items-center gap-2 text-[0.72rem] font-extrabold text-[#1b1d45]/55">
              Domain
              <select value={domain} onChange={(e) => setDomain(e.target.value)} className="h-9 rounded-full bg-white px-3 text-[0.76rem] font-bold text-[var(--bz-ink)] outline-none ring-1 ring-white/90">
                <option value="all">All domains</option>
                {domains.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter reports">
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              aria-pressed={filter === f.key}
              onClick={() => setFilter(f.key)}
              className={`rounded-full px-3.5 py-1.5 text-[0.74rem] font-extrabold transition-colors ${
                filter === f.key ? "bz-glow text-[var(--bz-violet)]" : "bg-white/80 text-[#1b1d45]/55 hover:text-[#1b1d45]"
              }`}
            >
              {f.label} <span className="opacity-60">{count(f.key)}</span>
            </button>
          ))}
        </div>
      </header>

      <ul className="bz-scroll flex min-h-0 flex-1 flex-col gap-3 fit:overflow-y-auto lg:pr-1">
        {rows.map((r) => (
          <li
            key={r.id}
            id={`report-${r.id}`}
            className={`scroll-mt-4 rounded-[22px] border-l-4 bg-white p-4 shadow-sm transition-shadow ${ring === r.id ? "ring-4 ring-[#e5bd2e]/60" : ""}`}
            style={{ borderLeftColor: kindMeta[r.kind].edge }}
          >
            <div className="flex flex-wrap items-start gap-3">
              <AvatarChip person={toPerson(r.person.name, r.person.avatar, r.person.job_title)} size="h-10 w-10" />
              <div className="min-w-0 flex-1">
                <p className="text-[0.86rem] font-extrabold leading-tight text-[var(--bz-ink)]">
                  {r.person.name}
                  {!r.ack ? <span className="ml-2 inline-block h-2 w-2 rounded-full bg-[#e5bd2e] align-middle" aria-label="Not reviewed yet" /> : null}
                </p>
                <p className="text-[0.68rem] font-semibold text-[#1b1d45]/50">
                  {r.person.job_title} · {r.person.department} · <span suppressHydrationWarning>{when(r.at)}</span>
                </p>
              </div>
              <KindChip kind={r.kind} />
            </div>
            <p className="mt-2.5 whitespace-pre-wrap break-words text-[0.82rem] font-semibold leading-relaxed text-[var(--bz-ink)]">{r.body}</p>
            <TaskLine r={r} />
            {r.ack ? <AckLine r={r} /> : <div className="mt-3 flex">{<AckButton area={area} r={r} />}</div>}
          </li>
        ))}
        {rows.length === 0 ? (
          <li className="rounded-[22px] bg-white/70 px-5 py-10 text-center text-[0.8rem] font-bold text-[#1b1d45]/50">
            {reports.length === 0 ? "No reports yet. When an employee sends one, it pops up here and in your notifications." : "No reports match this filter."}
          </li>
        ) : null}
      </ul>
    </div>
  );
}

/** The employee's own reports, with whether HR or the COO has seen them. */
export function MyReports({ reports, focus }: { reports: WorkReport[]; focus?: number }) {
  const ring = useFocus(focus);
  if (!reports.length) return <p className="py-6 text-center text-[0.78rem] font-bold text-[#1b1d45]/45">You haven&rsquo;t sent a report yet.</p>;
  return (
    <ul className="mt-3 space-y-2.5">
      {reports.map((r) => (
        <li
          key={r.id}
          id={`report-${r.id}`}
          className={`scroll-mt-4 rounded-2xl border-l-4 bg-[#f7f4fa] p-3.5 ${ring === r.id ? "ring-4 ring-[#e5bd2e]/60" : ""}`}
          style={{ borderLeftColor: kindMeta[r.kind].edge }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <KindChip kind={r.kind} />
            <span suppressHydrationWarning className="text-[0.66rem] font-bold text-[#1b1d45]/45">
              {when(r.at)}
            </span>
          </div>
          <p className="mt-2 whitespace-pre-wrap break-words text-[0.8rem] font-semibold leading-relaxed text-[var(--bz-ink)]">{r.body}</p>
          <TaskLine r={r} />
          {r.ack ? (
            <AckLine r={r} />
          ) : (
            <p className="mt-2 text-[0.68rem] font-bold text-[#1b1d45]/45">Sent to HR and the COO · not reviewed yet</p>
          )}
        </li>
      ))}
    </ul>
  );
}
