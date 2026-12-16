"use client";

import { useOptimistic, useTransition } from "react";
import { Icon } from "../../_components/icon";
import { updateTaskAction } from "../../actions";

export type TodayItem = { id: number | null; label: string; done: boolean };

/** The "Today" rail list on My Desk. Ticking a task marks it done for HR and the COO too. */
export function TodayChecklist({ items: initial }: { items: TodayItem[] }) {
  const [items, setDone] = useOptimistic(initial, (list, p: { id: number; done: boolean }) => list.map((x) => (x.id === p.id ? { ...x, done: p.done } : x)));
  const [, startTransition] = useTransition();
  const done = items.filter((i) => i.done).length;

  function toggle(item: TodayItem) {
    if (item.id === null) return;
    const id = item.id;
    startTransition(async () => {
      setDone({ id, done: !item.done });
      await updateTaskAction(id, { status: item.done ? "doing" : "done" });
    });
  }

  return (
    <>
      <ul className="space-y-1">
        {items.map((t) => (
          <li key={`${t.id}-${t.label}`}>
            <button
              type="button"
              aria-pressed={t.done}
              disabled={t.id === null}
              onClick={() => toggle(t)}
              className="flex w-full items-center gap-2.5 rounded-lg px-1 py-1 text-left text-[0.76rem] font-bold transition-colors hover:bg-white/70 disabled:hover:bg-transparent"
            >
              <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full transition-colors ${t.done ? "bg-[#3f97ab] text-[#fff]" : "ring-2 ring-[#1b1d45]/15"}`}>
                {t.done ? <Icon name="check" className="h-3 w-3" /> : null}
              </span>
              <span className={`min-w-0 truncate ${t.done ? "text-[#1b1d45]/50 line-through" : ""}`}>{t.label}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-2 px-1 text-[0.66rem] font-bold text-[#1b1d45]/45">
        {done} of {items.length} done
        {done === items.length ? " · all clear" : ""}
      </p>
    </>
  );
}
