"use client";

import { useState } from "react";

/** Progress slider that saves once, when the drag (or key press) ends, instead of on every step. */
export function ProgressSlider({ value, onCommit }: { value: number; onCommit: (value: number) => void }) {
  const [draft, setDraft] = useState<number | null>(null);
  const shown = draft ?? value;
  const commit = () => {
    if (draft !== null && draft !== value) onCommit(draft);
    setDraft(null);
  };
  return (
    <div className="mt-4">
      <div className="flex items-center justify-between text-[0.68rem] font-bold text-[#1b1d45]/55">
        <span>Progress</span>
        <span>{shown}%</span>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={shown}
        aria-label="Progress"
        onChange={(e) => setDraft(Number(e.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
        className="mt-1.5 w-full accent-[#8c62b3]"
      />
    </div>
  );
}
