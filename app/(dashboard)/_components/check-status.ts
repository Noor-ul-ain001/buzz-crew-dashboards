/* Today's check in/out state, read from the ERP on the server and passed down. */

import { officeTime } from "@/lib/erp/dates";

export type CheckState = {
  checkedIn: boolean;
  /** first check-in time today, "HH:MM", or null before checking in */
  since: string | null;
  /** check-out time when checked out */
  out: string | null;
  /** present | late | remote | leave | absent, or null before checking in */
  status: string | null;
};

export function toCheckState(row: { check_in: string | null; check_out: string | null; status: string } | null): CheckState {
  if (!row || !row.check_in) return { checkedIn: false, since: null, out: null, status: row?.status ?? null };
  return { checkedIn: !row.check_out, since: row.check_in, out: row.check_out, status: row.status };
}

export function nowHHMM() {
  const d = officeTime();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** Minutes between two "HH:MM" stamps, positive when `from` is earlier. */
export function minutesBetween(from: string, to: string) {
  const [fh, fm] = from.split(":").map(Number);
  const [th, tm] = to.split(":").map(Number);
  return th * 60 + tm - (fh * 60 + fm);
}
