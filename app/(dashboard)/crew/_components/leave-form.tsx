"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import type { LeaveBalance } from "@/lib/erp/leave";
import { requestLeaveAction, type ActionResult } from "../../actions";
import { Icon } from "../../_components/icon";

const field =
  "h-11 w-full rounded-2xl bg-[#f3eff7] px-3 text-[0.8rem] font-bold text-[var(--bz-ink)] outline-none focus:ring-2 focus:ring-[var(--bz-violet)]/30";

/** Working days (Mon-Fri) between two YYYY-MM-DD dates, inclusive. */
function workingDays(from: string, to: string) {
  if (!from || !to || to < from) return 0;
  let n = 0;
  for (let d = new Date(`${from}T00:00:00`); d <= new Date(`${to}T00:00:00`); d.setDate(d.getDate() + 1)) if (d.getDay() % 6) n++;
  return n;
}

/** Request leave: saved to the database and sent to HR for approval. */
export function LeaveForm({ today, balances }: { today: string; balances: LeaveBalance[] }) {
  const [state, action, pending] = useActionState<ActionResult, FormData>(requestLeaveAction, { ok: false });
  const [type, setType] = useState("annual");
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const form = useRef<HTMLFormElement>(null);
  const days = workingDays(from, to);
  const bal = balances.find((b) => b.type === type);
  const available = bal ? Math.max(bal.total - bal.used - bal.pending, 0) : 0;

  useEffect(() => {
    if (state.ok) form.current?.reset();
  }, [state]);

  return (
    <form ref={form} action={action} className="flex flex-col gap-3 rounded-[24px] bg-white p-5">
      <h2 className="bz-display text-[1.3rem] font-semibold text-[var(--bz-ink)]">Request leave</h2>

      <div>
        <p className="mb-1 text-[0.7rem] font-extrabold text-[var(--bz-muted)]">Type</p>
        <div className="relative">
          <select name="type" value={type} onChange={(e) => setType(e.target.value)} aria-label="Leave type" className={`${field} appearance-none px-4 pr-10`}>
            {balances.map((b) => (
              <option key={b.type} value={b.type}>
                {b.type[0].toUpperCase() + b.type.slice(1)} leave · {Math.max(b.total - b.used - b.pending, 0)} left
              </option>
            ))}
          </select>
          <Icon name="chevronDown" className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--bz-muted)]" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label>
          <span className="mb-1 block text-[0.7rem] font-extrabold text-[var(--bz-muted)]">From</span>
          <input type="date" name="start" value={from} min={type === "sick" ? undefined : today} onChange={(e) => setFrom(e.target.value)} required className={field} />
        </label>
        <label>
          <span className="mb-1 block text-[0.7rem] font-extrabold text-[var(--bz-muted)]">To</span>
          <input type="date" name="end" value={to} min={from} onChange={(e) => setTo(e.target.value)} required className={field} />
        </label>
      </div>

      <p className={`text-[0.72rem] font-bold ${days > available ? "text-[#b5483a]" : "text-[var(--bz-muted)]"}`}>
        {days ? `${days} working ${days === 1 ? "day" : "days"}` : "No working days selected"} · {available} available
      </p>

      <label>
        <span className="mb-1 block text-[0.7rem] font-extrabold text-[var(--bz-muted)]">Reason</span>
        <textarea
          name="reason"
          rows={3}
          required
          minLength={3}
          maxLength={500}
          placeholder="Family event, appointment…"
          className="h-20 w-full resize-none rounded-2xl bg-[#f3eff7] px-4 py-3 text-[0.82rem] font-semibold text-[var(--bz-ink)] outline-none placeholder:text-[#1b1d45]/40 focus:ring-2 focus:ring-[var(--bz-violet)]/30"
        />
      </label>

      {state.error ? (
        <p role="alert" className="rounded-2xl bg-[#c0563f]/10 px-3 py-2 text-[0.74rem] font-bold text-[#b5483a]">
          {state.error}
        </p>
      ) : state.ok ? (
        <p role="status" className="flex items-center gap-1.5 rounded-2xl bg-[#dff1f2] px-3 py-2 text-[0.74rem] font-bold text-[#25788c]">
          <Icon name="check" className="h-3.5 w-3.5" /> {state.message}
        </p>
      ) : null}

      <p className="flex items-center gap-1.5 text-[0.7rem] font-bold text-[var(--bz-muted)]">
        <Icon name="shield" className="h-3.5 w-3.5" /> Sent to HR for approval
      </p>
      <button type="submit" disabled={pending || !days} className="bz-glow-btn mt-1 h-12 rounded-full text-[0.88rem] font-extrabold text-[#fff] disabled:opacity-60">
        {pending ? "Sending…" : "Send request"}
      </button>
    </form>
  );
}
