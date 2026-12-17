/* Small date helpers. All ERP dates are local calendar dates as YYYY-MM-DD. */

export const DAY = 86_400_000;

/**
 * The office's time zone. "Today", check-in times and greetings follow it, not
 * the server's clock: Vercel runs in UTC, five hours behind the office.
 */
export const TIME_ZONE = "Asia/Karachi";

const wallClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/**
 * A moment (now by default) as the office's wall-clock time: a Date whose
 * getFullYear/getHours/... read the time in TIME_ZONE, whatever zone this
 * process runs in. Use it for its fields, not for getTime().
 */
export function officeTime(at: Date | string | number = new Date()): Date {
  const p = Object.fromEntries(wallClock.formatToParts(new Date(at)).map((x) => [x.type, x.value]));
  return new Date(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
}

/** The office's calendar date (YYYY-MM-DD) for an ISO timestamp. */
export const officeDay = (at: string) => iso(officeTime(at));

export function iso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** A YYYY-MM-DD date, or an ISO timestamp's date in the office's time zone, as a local Date. */
export function parse(s: string): Date {
  const [y, m, d] = (s.includes("T") ? officeDay(s) : s.slice(0, 10)).split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function todayDate(): Date {
  const n = officeTime();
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
  const diff = daysBetween(s, today());
  if (diff <= 0) return "Today";
  if (diff === 1) return "Yesterday";
  if (diff < 7) return `${diff} days ago`;
  return fmtDay(s);
}

export function fmtTime(isoTs: string): string {
  return new Date(isoTs).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: TIME_ZONE });
}
