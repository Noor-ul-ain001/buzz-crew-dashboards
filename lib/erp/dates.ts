/* Small date helpers. All ERP dates are local calendar dates as YYYY-MM-DD. */

export const DAY = 86_400_000;

export function iso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parse(s: string): Date {
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function todayDate(): Date {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate());
}

export const today = () => iso(todayDate());

export function addDays(d: Date | string, n: number): Date {
  const base = typeof d === "string" ? parse(d) : d;
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + n);
}

export const daysBetween = (a: string, b: string) => Math.round((parse(b).getTime() - parse(a).getTime()) / DAY);

export const isWeekend = (d: Date) => d.getDay() === 0 || d.getDay() === 6;

/** Monday of the week containing d. */
export function weekStart(d: Date = todayDate()): Date {
  const shift = (d.getDay() + 6) % 7;
  return addDays(d, -shift);
}

export const monthStart = (d: Date = todayDate()) => new Date(d.getFullYear(), d.getMonth(), 1);
export const monthEnd = (d: Date = todayDate()) => new Date(d.getFullYear(), d.getMonth() + 1, 0);

export function fmtDay(s: string): string {
  return parse(s).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function fmtShort(s: string): string {
  const d = parse(s);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function fmtMonth(d: Date): string {
  return d.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

/** "Today", "Yesterday", "3 days ago", or a date. For ISO timestamps or dates. */
export function relativeDay(s: string): string {
  const diff = daysBetween(s.slice(0, 10), today());
  if (diff <= 0) return "Today";
  if (diff === 1) return "Yesterday";
  if (diff < 7) return `${diff} days ago`;
  return fmtDay(s);
}

export function fmtTime(isoTs: string): string {
  return new Date(isoTs).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}
