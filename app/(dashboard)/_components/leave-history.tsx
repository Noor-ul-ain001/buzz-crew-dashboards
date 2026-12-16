"use client";

import { useEffect, useState, useTransition } from "react";
import type { LeaveRequest } from "@/lib/erp/leave";
import { cancelLeaveAction, decideLeaveAction, type ActionResult } from "../actions";
import { toPerson } from "../coo/_components/erp-ui";
import { AvatarChip } from "./avatar";
import { Icon } from "./icon";

const statusCls: Record<string, string> = {
  approved: "bg-[#dff1f2] text-[#25788c]",
  pending: "bg-[#fbf0c8] text-[#8a6a0c]",
  declined: "bg-[#fde3e3] text-[#b5483a]",
  cancelled: "bg-black/[0.05] text-black/45",
};

const fmt = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const span = (r: LeaveRequest) => (r.start_date === r.end_date ? fmt(r.start_date) : `${fmt(r.start_date)} – ${fmt(r.end_date)}`);

export type LeaveContext = Record<number, { left: number; total: number; overlap: string[] }>;

/** Scrolls to and briefly rings the request named in `?l=` (from a notification). */
function useFocus(id: number | undefined) {
  const [ring, setRing] = useState(id ?? null);
  useEffect(() => {
    if (!id) return;
    document.getElementById(`leave-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    const t = setTimeout(() => setRing(null), 2500);
    return () => clearTimeout(t);
  }, [id]);
  return ring;
}

/** Approve / decline with an optional note for the employee. */
function Decide({ area, r, onDone }: { area: "hr" | "coo"; r: LeaveRequest; onDone: (res: ActionResult) => void }) {
  const [note, setNote] = useState("");
  const [busy, start] = useTransition();
  const decide = (d: "approved" | "declined") => start(async () => onDone(await decideLeaveAction(area, r.id, d, note)));
  return (
    <div className="mt-2.5 flex w-full flex-col gap-2 sm:flex-row sm:items-center">
      <label className="min-w-0 flex-1">
        <span className="sr-only">Note for {r.person.name} (optional)</span>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={300}
          placeholder={`Note for ${r.person.name} (optional)…`}
          className="h-9 w-full rounded-full bg-[#f3eff7] px-4 text-[0.76rem] font-semibold text-[var(--bz-ink)] outline-none placeholder:text-[#1b1d45]/40 focus:ring-2 focus:ring-[var(--bz-violet)]/30"
        />
      </label>
      <span className="flex gap-1.5">
        <button type="button" disabled={busy} onClick={() => decide("approved")} className="bz-glow-btn rounded-full px-4 py-2 text-[0.72rem] font-extrabold text-white disabled:opacity-50">
          {busy ? "Saving…" : "Approve"}
        </button>
        <button type="button" disabled={busy} onClick={() => decide("declined")} className="rounded-full px-3.5 py-2 text-[0.72rem] font-extrabold text-[#b5483a] hover:bg-[#fde3e3] disabled:opacity-50">
          Decline
        </button>
      </span>
    </div>
  );
}

/**
 * Leave requests. "mine": the employee's own, with cancel. "review": HR or the COO
 * (`area`) approve or decline, seeing the balance left and who else is off then.
 */
export function LeaveHistory({
  requests,
  mode,
  today,
  area = "hr",
  context = {},
  focus,
}: {
  requests: LeaveRequest[];
  mode: "mine" | "review";
  today: string;
  area?: "hr" | "coo";
  context?: LeaveContext;
  focus?: number;
}) {
  const [note, setNote] = useState<ActionResult | null>(null);
  const [busy, start] = useTransition();
  const [confirm, setConfirm] = useState<number | null>(null);
  const ring = useFocus(focus);
  const run = (fn: () => Promise<ActionResult>) => start(async () => setNote(await fn()));

  return (
    <>
      {!requests.length ? (
        <p className="mt-2 text-[0.78rem] font-semibold text-[var(--bz-muted)]">{mode === "mine" ? "No requests yet. Use the form to ask for time off." : "Nothing here right now."}</p>
      ) : null}
      {note ? (
        <p role="status" className={`mt-2 rounded-2xl px-3 py-2 text-[0.74rem] font-bold ${note.ok ? "bg-[#dff1f2] text-[#25788c]" : "bg-[#fde3e3] text-[#b5483a]"}`}>
          {note.ok ? note.message : note.error}
        </p>
      ) : null}
      <ul className="mt-2">
        {requests.map((r) => {
          const canCancel = mode === "mine" && (r.status === "pending" || (r.status === "approved" && r.end_date >= today));
          const underWay = r.status === "approved" && r.start_date <= today;
          const ctx = context[r.id];
          return (
            <li
              key={r.id}
              id={`leave-${r.id}`}
              className={`scroll-mt-4 rounded-2xl border-t border-black/[0.05] px-1 py-3 text-[0.8rem] font-bold transition-shadow first:border-t-0 ${ring === r.id ? "ring-4 ring-[#e5bd2e]/60" : ""}`}
            >
              <div className="flex flex-wrap items-center gap-3">
                {mode === "review" ? <AvatarChip person={toPerson(r.person.name, r.person.avatar)} size="h-8 w-8" ring="ring-0" /> : null}
                <span className="min-w-0 flex-1 leading-tight text-[var(--bz-ink)]">
                  {mode === "review" ? (
                    <span className="block truncate">
                      {r.person.name} <span className="text-[0.68rem] font-semibold text-[var(--bz-muted)]">· {r.person.department}</span>
                    </span>
                  ) : null}
                  <span className={mode === "review" ? "block text-[0.72rem] font-semibold text-[var(--bz-muted)]" : ""}>
                    {span(r)} · <span className="capitalize">{r.type}</span> · {r.days} {r.days === 1 ? "day" : "days"}
                  </span>
                  <span className="block text-[0.7rem] font-semibold text-[var(--bz-muted)]">
                    {r.reason}
                    {r.decided_by && r.status !== "pending" && r.status !== "cancelled" ? ` · ${r.status} by ${r.decided_by}` : ""}
                  </span>
                  {r.decision_note && r.status !== "pending" ? <span className="mt-0.5 block text-[0.7rem] font-semibold text-[var(--bz-violet)]">“{r.decision_note}”</span> : null}
                  {r.original ? (
                    <span className="mt-0.5 block text-[0.7rem] font-semibold text-[#25788c]">
                      Came back early · was until {fmt(r.original.end_date)} · {r.days} of {r.original.days} days used, {r.original.days - r.days} returned
                    </span>
                  ) : null}
                </span>
                <span className={`rounded-full px-2.5 py-1 text-[0.66rem] font-extrabold capitalize ${statusCls[r.status]}`}>{r.status}</span>
                {canCancel && confirm !== r.id ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => (r.status === "approved" ? setConfirm(r.id) : run(() => cancelLeaveAction(r.id)))}
                    className={`rounded-full px-3 py-1 text-[0.7rem] font-extrabold disabled:opacity-50 ${underWay ? "bg-[#dff1f2] text-[#25788c] hover:bg-[#c9e8ea]" : "text-[#b5483a] hover:bg-[#fde3e3]"}`}
                  >
                    {underWay ? "Back to work" : "Cancel"}
                  </button>
                ) : null}
              </div>
              {canCancel && confirm === r.id ? (
                <div className="mt-2 flex flex-wrap items-center gap-2 rounded-2xl bg-[#f3eff7] px-3 py-2 text-[0.72rem] font-bold text-[var(--bz-ink)]">
                  <span className="min-w-0 flex-1">
                    {underWay
                      ? "End this leave today? Only the days you've already taken count; the rest go back to your balance."
                      : `Cancel this leave? ${r.days === 1 ? "The day goes" : `All ${r.days} days go`} back to your balance.`}
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setConfirm(null);
                      run(() => cancelLeaveAction(r.id));
                    }}
                    className="bz-glow-btn rounded-full px-3.5 py-1.5 text-[0.7rem] font-extrabold text-white disabled:opacity-50"
                  >
                    {underWay ? "Yes, I'm back" : "Yes, cancel it"}
                  </button>
                  <button type="button" onClick={() => setConfirm(null)} className="rounded-full px-3 py-1.5 text-[0.7rem] font-extrabold text-[#1b1d45]/55 hover:text-[#1b1d45]">
                    Keep leave
                  </button>
                </div>
              ) : null}
              {mode === "review" && r.status === "pending" ? (
                <>
                  {ctx ? (
                    <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[0.68rem] font-bold">
                      <span className={ctx.left < r.days ? "text-[#b5483a]" : "text-[#25788c]"}>
                        {ctx.left} of {ctx.total} {r.type} days left{ctx.left < r.days ? " · not enough" : ""}
                      </span>
                      {ctx.overlap.length ? (
                        <span className="flex items-center gap-1 text-[#8a6a0c]">
                          <Icon name="alert" className="h-3 w-3" /> Also off in {r.person.department}: {ctx.overlap.join(", ")}
                        </span>
                      ) : (
                        <span className="text-[var(--bz-muted)]">No one else in {r.person.department} is off then</span>
                      )}
                    </p>
                  ) : null}
                  <Decide area={area} r={r} onDone={setNote} />
                </>
              ) : null}
            </li>
          );
        })}
      </ul>
    </>
  );
}
