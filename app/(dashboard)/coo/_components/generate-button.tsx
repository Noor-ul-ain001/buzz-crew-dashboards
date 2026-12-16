"use client";

import { useFormStatus } from "react-dom";

export function GenerateButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="rounded-full bg-white/70 px-3 py-1.5 text-[0.72rem] font-extrabold disabled:opacity-60">
      {pending ? "Generating…" : "Generate"}
    </button>
  );
}
