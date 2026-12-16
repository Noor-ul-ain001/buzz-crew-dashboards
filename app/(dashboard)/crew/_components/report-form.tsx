"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import type { ReportKind } from "@/lib/erp/updates";
import type { ActionResult } from "../../actions";
import { Icon } from "../../_components/icon";
import { kindMeta } from "../../_components/work-reports";
import { submitReportAction } from "../../report-actions";

const kinds: ReportKind[] = ["update", "done", "blocker", "issue"];
const hints: Record<ReportKind, string> = {
  update: "What did you get done, and what's next?",
  done: "Anything HR should know about the finished work? Links, handover notes…",
  blocker: "What's stopping you, and what help do you need?",
  issue: "Describe the problem or concern.",
};

const field =
  "w-full rounded-2xl bg-[#f3eff7] px-4 text-[0.82rem] font-semibold text-[var(--bz-ink)] outline-none placeholder:text-[#1b1d45]/40 focus:ring-2 focus:ring-[var(--bz-violet)]/30";

export type ReportTask = { id: number; title: string; progress: number };

/** Send a work report: HR and the COO are notified as soon as it's saved. */
export function ReportForm({ tasks, initialTask }: { tasks: ReportTask[]; initialTask?: number }) {
  const [state, action, pending] = useActionState<ActionResult, FormData>(submitReportAction, { ok: false });
  const [kind, setKind] = useState<ReportKind>("update");
  const [task, setTask] = useState(initialTask && tasks.some((t) => t.id === initialTask) ? String(initialTask) : "");
  const [progress, setProgress] = useState<number>(() => tasks.find((t) => String(t.id) === task)?.progress ?? 0);
  const [body, setBody] = useState("");
  const handled = useRef<ActionResult | null>(null);

  useEffect(() => {
    if (!state.ok || handled.current === state) return;
    handled.current = state;
    setBody("");
    setTask("");
    setKind("update");
  }, [state]);

  function pickTask(id: string) {
    setTask(id);
    setProgress(tasks.find((t) => String(t.id) === id)?.progress ?? 0);
  }

  const needsTask = kind === "done" && !task;
  const showProgress = Boolean(task) && kind !== "done";

  return (
    <form action={action} className="flex flex-col gap-4 rounded-[24px] bg-white p-5">
      <div>
        <h2 className="bz-display text-[1.3rem] font-semibold text-[var(--bz-ink)]">Send a report</h2>
        <p className="text-[0.72rem] font-semibold text-[var(--bz-muted)]">HR and the COO are notified the moment you send it.</p>
      </div>

      <input type="hidden" name="kind" value={kind} />
      <div>
        <p className="mb-1.5 text-[0.7rem] font-extrabold text-[var(--bz-muted)]">What is it?</p>
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Report type">
          {kinds.map((k) => {
            const m = kindMeta[k];
            const on = k === kind;
            return (
              <button
                key={k}
                type="button"
                aria-pressed={on}
                onClick={() => setKind(k)}
                className={`flex items-center gap-2 rounded-2xl px-3 py-2.5 text-left text-[0.74rem] font-extrabold transition-all ${
                  on ? `${m.chip} ring-2 ring-[#8c62b3]/30` : "bg-[#f3eff7] text-[#1b1d45]/60 hover:text-[#1b1d45]"
                }`}
              >
                <Icon name={m.icon} className="h-4 w-4 shrink-0" strokeWidth={2.2} />
                {m.label}
              </button>
            );
          })}
        </div>
      </div>

      <label>
        <span className="mb-1 block text-[0.7rem] font-extrabold text-[var(--bz-muted)]">Task {kind === "done" ? "" : "(optional)"}</span>
        <span className="relative block">
          <select name="task" value={task} onChange={(e) => pickTask(e.target.value)} className={`${field} h-11 appearance-none pr-10 font-bold`}>
            <option value="">{tasks.length ? (kind === "done" ? "Pick the task you finished" : "Not about one task") : "No open tasks"}</option>
            {tasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title} · {t.progress}%
              </option>
            ))}
          </select>
          <Icon name="chevronDown" className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--bz-muted)]" />
        </span>
      </label>

      {showProgress ? (
        <label>
          <span className="mb-1 flex justify-between text-[0.7rem] font-extrabold text-[var(--bz-muted)]">
            Progress <span className="text-[var(--bz-violet)]">{progress}%</span>
          </span>
          <input
            type="range"
            name="progress"
            min={0}
            max={100}
            step={5}
            value={progress}
            onChange={(e) => setProgress(Number(e.target.value))}
            className="w-full accent-[#8c62b3]"
          />
        </label>
      ) : null}

      <label>
        <span className="mb-1 block text-[0.7rem] font-extrabold text-[var(--bz-muted)]">Report</span>
        <textarea
          name="body"
          rows={4}
          required
          minLength={3}
          maxLength={2000}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={hints[kind]}
          className={`${field} h-28 resize-none py-3`}
        />
      </label>

      {state.error ? (
        <p role="alert" className="rounded-2xl bg-[#c0563f]/10 px-3 py-2 text-[0.74rem] font-bold text-[#b5483a]">
          {state.error}
        </p>
      ) : state.ok ? (
        <p role="status" className="flex items-center gap-1.5 rounded-2xl bg-[#dff1f2] px-3 py-2 text-[0.74rem] font-bold text-[#25788c]">
          <Icon name="check" className="h-3.5 w-3.5 shrink-0" /> {state.message}
        </p>
      ) : null}

      <button type="submit" disabled={pending || needsTask || body.trim().length < 3} className="bz-glow-btn h-12 rounded-full text-[0.88rem] font-extrabold text-white disabled:opacity-60">
        {pending ? "Sending…" : kind === "blocker" ? "Send and ask for help" : "Send report"}
      </button>
    </form>
  );
}
