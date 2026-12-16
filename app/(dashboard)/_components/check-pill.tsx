import Link from "next/link";
import type { CheckState } from "./check-status";

/** Top-bar "Checked in · HH:MM" pill, from today's attendance row. */
export function CheckPill({ state: s }: { state: CheckState }) {
  const label = s.checkedIn ? `Checked in · ${s.since}` : s.out ? `Checked out · ${s.out}` : "Not checked in";
  return (
    <Link
      href="/crew/attendance"
      className="bz-pane hidden h-11 items-center gap-2 whitespace-nowrap rounded-full px-4 text-[0.78rem] font-extrabold sm:flex"
    >
      <span
        className={`h-2 w-2 rounded-full ${
          s.checkedIn ? "bg-[#3f97ab] shadow-[0_0_0_3px_rgb(63_151_171/0.2)]" : s.out ? "bg-[#1b1d45]/25" : "bg-[#c0563f]"
        }`}
      />
      {label}
    </Link>
  );
}
