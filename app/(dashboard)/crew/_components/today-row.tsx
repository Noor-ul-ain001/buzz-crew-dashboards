import { minutesBetween, nowHHMM, type CheckState } from "../../_components/check-status";

/** Today's row in "Last working days", from today's attendance record. */
export function TodayRow({ day, date, state: s }: { day: string; date: string; state: CheckState }) {
  const worked = s.since ? Math.max(0, minutesBetween(s.since, s.out ?? nowHHMM())) : null;
  const badge = s.checkedIn
    ? { label: s.status === "late" ? "Late · in" : "Present", cls: "bg-[var(--bz-ink)] text-white" }
    : s.out
      ? { label: "Left", cls: "bg-[#1b1d45]/10 text-[#1b1d45]/70" }
      : { label: "Not in yet", cls: "bg-[#c0563f]/15 text-[#c0563f]" };

  return (
    <li className="grid grid-cols-[64px_1fr_auto] items-center gap-3 border-t border-black/[0.05] py-2.5 text-[0.8rem] font-bold sm:grid-cols-[80px_1fr_1fr_1fr_auto]">
      <span className="leading-tight text-[var(--bz-ink)]">
        {day}
        <span className="block text-[0.66rem] text-[var(--bz-muted)]">{date}</span>
      </span>
      <span className="text-[var(--bz-muted)]">
        In <b className="text-[var(--bz-ink)]">{s.since ?? "—"}</b>
      </span>
      <span className="hidden text-[var(--bz-muted)] sm:block">
        Out <b className="text-[var(--bz-ink)]">{s.out ?? "—"}</b>
      </span>
      <span className="hidden text-[var(--bz-muted)] sm:block">
        {worked !== null ? (
          <>
            <b className="text-[var(--bz-ink)]">{Math.floor(worked / 60)} h</b> {worked % 60}
            {s.checkedIn ? " so far" : ""}
          </>
        ) : (
          "—"
        )}
      </span>
      <span className={`rounded-full px-2.5 py-1 text-[0.66rem] font-extrabold ${badge.cls}`}>{badge.label}</span>
    </li>
  );
}
