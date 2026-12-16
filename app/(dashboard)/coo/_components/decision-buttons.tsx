"use client";

import { useActionState } from "react";
import { Icon } from "../../_components/icon";
import { decideAction, type DecisionState } from "../actions";

/**
 * Approve / decline for one proposal. The decision is a server action;
 * the result (what was executed, or that it was recorded only) shows inline.
 */
export function DecisionButtons({ id, title, sensitive = false, tone = "table" }: { id: number; title: string; sensitive?: boolean; tone?: "table" | "rail" }) {
  const [state, action, pending] = useActionState<DecisionState, FormData>(decideAction, {});
  const approveCls = tone === "rail" ? "bg-[#3f97ab] text-[#fff]" : "bg-[#3f97ab] text-[var(--bz-ink)]";
  const declineCls = tone === "rail" ? "bg-[#1b1d45]/[0.06]" : "bg-white/10 text-white/70";
  const size = tone === "rail" ? "h-7 w-7" : "h-6 w-6";

  if (state.error) {
    return (
      <span role="alert" className="text-[0.66rem] font-bold text-[#b5483a]">
        {state.error}
      </span>
    );
  }
  return (
    <form action={action} className="flex items-center gap-1.5">
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        name="decision"
        value="approved"
        disabled={pending}
        aria-label={`Approve: ${title}`}
        title={sensitive ? "Approve (recorded only; the system will not act on it)" : "Approve and carry out"}
        className={`grid ${size} shrink-0 place-items-center rounded-full disabled:opacity-50 ${approveCls}`}
      >
        <Icon name="check" className="h-3.5 w-3.5" strokeWidth={2.6} />
      </button>
      <button
        type="submit"
        name="decision"
        value="declined"
        disabled={pending}
        aria-label={`Decline: ${title}`}
        title="Decline"
        className={`grid ${size} shrink-0 place-items-center rounded-full disabled:opacity-50 ${declineCls}`}
      >
        <Icon name="x" className="h-3.5 w-3.5" strokeWidth={2.6} />
      </button>
    </form>
  );
}
