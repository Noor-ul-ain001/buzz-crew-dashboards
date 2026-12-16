"use client";

import { useEffect, useState, useTransition } from "react";
import { Icon } from "../../_components/icon";
import { minutesBetween, nowHHMM, type CheckState } from "../../_components/check-status";
import { checkInAction, checkOutAction } from "../../actions";

/** Attendance sidebar card: live shift clock and a check in/out button that saves to the ERP. */
export function CheckCard({ state: s, dateLabel }: { state: CheckState; dateLabel: string }) {
  const [elapsed, setElapsed] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  // Approved leave today (and not checked in): checking in ends the leave early.
  const onLeave = !s.checkedIn && !s.out && s.status === "leave";

  useEffect(() => {
    const tick = () => {
      if (!s.checkedIn || !s.since) {
        setElapsed(null);
        return;
      }
      const mins = minutesBetween(s.since, nowHHMM());
      setElapsed(mins >= 0 ? `${Math.floor(mins / 60)} h ${mins % 60} min` : null);
    };
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, [s.checkedIn, s.since]);

  function toggle() {
    setError("");
    setDone("");
    startTransition(async () => {
      const r = s.checkedIn ? await checkOutAction() : await checkInAction();
      if (!r.ok) setError(r.error ?? "Could not save.");
      else setDone(r.message ?? "");
    });
  }

  const big = s.checkedIn ? s.since : (s.out ?? "--:--");
  const line = s.checkedIn ? `Checked in${s.status === "late" ? " · late" : ""} · Office` : s.out ? "Checked out · Office" : onLeave ? "On approved leave today" : "Not checked in yet";
  const hint = s.checkedIn
    ? elapsed
      ? `On shift · ${elapsed}`
      : " "
    : s.out
      ? "Shift ended · check in again if you're back"
      : onLeave
        ? "Back early? Checking in ends your leave; unused days go back to your balance."
        : "HR and the COO see it as soon as you check in";

  return (
    <div className="bz-pane relative overflow-hidden rounded-[24px] p-5">
      <span aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-[#3f97ab]/25 blur-2xl" />
      <p className="relative text-[0.72rem] font-bold text-[var(--bz-muted)]">{dateLabel}</p>
      <p className="bz-display relative mt-1 text-[2.2rem] font-semibold leading-none text-[var(--bz-violet)]">{big}</p>
      <p className="relative text-[0.75rem] font-bold text-[var(--bz-muted)]">{line}</p>
      <p className="relative mt-1 min-h-4 text-[0.7rem] font-bold text-[var(--bz-violet)]" aria-live="polite">
        {error || done || hint}
      </p>
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        className="bz-glow-btn relative mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-full text-[0.82rem] font-extrabold text-[#fff] disabled:opacity-60"
      >
        <Icon name="fingerprint" className="h-4 w-4" /> {pending ? "Saving…" : s.checkedIn ? "Check out" : s.out ? "Check in again" : onLeave ? "End leave & check in" : "Check in"}
      </button>
    </div>
  );
}
