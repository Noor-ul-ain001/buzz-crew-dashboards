import type { Metadata } from "next";
import { PageMark } from "../../_components/low-poly";
import { Icon, type IconName } from "../../_components/icon";

export const metadata: Metadata = {
  title: "Attendance · The Buzz Crew",
};

const stats: { label: string; value: string; icon: IconName; tone: string }[] = [
  { label: "Days present", value: "10 / 10", icon: "check", tone: "bg-[#dff1f2] text-[#25788c]" },
  { label: "Late arrivals", value: "1", icon: "clock", tone: "bg-[#fbf0c8] text-[#8a6a0c]" },
  { label: "Avg. check-in", value: "09:04", icon: "fingerprint", tone: "bg-[#efe5fa] text-[#6b3f98]" },
  { label: "Hours last week", value: "38 h", icon: "bars", tone: "bg-[#e6e3f7] text-[#4b2f86]" },
];

const week = [
  { day: "Tue", date: "8 Dec", in: "08:58", out: "17:40", hours: "8 h 42", status: "On time" },
  { day: "Wed", date: "9 Dec", in: "09:01", out: "17:35", hours: "8 h 34", status: "On time" },
  { day: "Thu", date: "10 Dec", in: "09:22", out: "18:05", hours: "8 h 43", status: "Late" },
  { day: "Fri", date: "11 Dec", in: "08:55", out: "17:30", hours: "8 h 35", status: "On time" },
  { day: "Mon", date: "14 Dec", in: "09:02", out: "—", hours: "Working", status: "Present" },
];

const statusCls: Record<string, string> = {
  "On time": "bg-[#dff1f2] text-[#25788c]",
  Late: "bg-[#fbf0c8] text-[#8a6a0c]",
  Present: "bg-[var(--bz-ink)] text-white",
};

/* December 2026 starts on a Tuesday.
   0 = weekend or upcoming, 1 = present, 2 = late, 3 = leave */
const firstWeekday = 1; // Monday-first grid: one blank before Tue 1 Dec
const month = [1, 1, 1, 1, 0, 0, 1, 1, 1, 2, 1, 0, 0, 1, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const dayCls = ["bg-[#eeeaf3] text-[var(--bz-muted)]", "bg-[#3f97ab] text-white", "bg-[#e5bd2e] text-[var(--bz-ink)]", "bg-[#c8acdf] text-white"];

export default function CrewAttendancePage() {
  return (
    <div className="bz-stagger grid grid-cols-1 gap-5 lg:h-full lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_340px] xl:gap-6">
      <main className="flex min-h-0 flex-col gap-5">
        <div className="bz-lift rounded-[24px] bg-white px-4 py-3.5 sm:px-5">
          <h1 className="bz-display flex items-center gap-3 text-[1.8rem] font-semibold text-[var(--bz-ink)]">
            <PageMark seed={5} />
            Attendance</h1>
          <p className="text-[0.75rem] font-semibold text-[var(--bz-muted)]">Your own record for December. Only you and HR can see it.</p>
        </div>

        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="bz-lift flex flex-col items-start gap-2 rounded-[22px] bg-white p-3.5 sm:flex-row sm:items-center sm:gap-3 sm:p-4">
              <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl sm:h-11 sm:w-11 sm:rounded-2xl ${s.tone}`}>
                <Icon name={s.icon} className="h-5 w-5" />
              </span>
              <div className="min-w-0 leading-tight">
                <p className="bz-display text-[1.35rem] font-semibold text-[var(--bz-ink)]">{s.value}</p>
                <p className="text-[0.7rem] font-bold text-[var(--bz-muted)]">{s.label}</p>
              </div>
            </div>
          ))}
        </div>

        <section className="bz-lift rounded-[24px] bg-white p-5">
          <h2 className="text-[0.95rem] font-extrabold text-[var(--bz-ink)]">Last 5 working days</h2>
          <ul className="mt-2">
            {week.map((d) => (
              <li key={d.day} className="grid grid-cols-[64px_1fr_auto] items-center gap-3 border-t border-black/[0.05] py-2.5 text-[0.8rem] font-bold sm:grid-cols-[80px_1fr_1fr_1fr_auto]">
                <span className="leading-tight text-[var(--bz-ink)]">
                  {d.day}
                  <span className="block text-[0.66rem] text-[var(--bz-muted)]">{d.date}</span>
                </span>
                <span className="text-[var(--bz-muted)]">
                  In <b className="text-[var(--bz-ink)]">{d.in}</b>
                </span>
                <span className="hidden text-[var(--bz-muted)] sm:block">
                  Out <b className="text-[var(--bz-ink)]">{d.out}</b>
                </span>
                <span className="hidden text-[var(--bz-muted)] sm:block">{d.hours}</span>
                <span className={`rounded-full px-2.5 py-1 text-[0.66rem] font-extrabold ${statusCls[d.status]}`}>{d.status}</span>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <aside className="flex flex-col gap-4 md:grid md:grid-cols-2 md:items-start lg:flex lg:min-h-0 lg:items-stretch">
        <div className="bz-pane relative overflow-hidden rounded-[24px] p-5">
          <span aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-[#3f97ab]/25 blur-2xl" />
          <p className="relative text-[0.72rem] font-bold text-[var(--bz-muted)]">Monday, 14 December</p>
          <p className="bz-display relative mt-1 text-[2.2rem] font-semibold leading-none text-[var(--bz-violet)]">09:02</p>
          <p className="relative text-[0.75rem] font-bold text-[var(--bz-muted)]">Checked in · Office</p>
          <button type="button" className="bz-glow-btn relative mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-full text-[0.82rem] font-extrabold text-[#fff]">
            <Icon name="fingerprint" className="h-4 w-4" /> Check out
          </button>
        </div>

        <div className="bz-pane rounded-[24px] p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[0.95rem] font-extrabold text-[var(--bz-ink)]">December</h2>
            <span className="text-[0.7rem] font-bold text-[var(--bz-muted)]">2026</span>
          </div>
          <div className="mt-3 grid grid-cols-7 gap-1.5 text-center text-[0.62rem] font-extrabold text-[var(--bz-muted)]">
            {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
              <span key={`${d}-${i}`}>{d}</span>
            ))}
            {Array.from({ length: firstWeekday }, (_, i) => (
              <span key={`blank-${i}`} />
            ))}
            {month.map((v, i) => (
              <span key={i} className={`grid aspect-square place-items-center rounded-lg text-[0.66rem] ${dayCls[v]}`}>
                {i + 1}
              </span>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-3 text-[0.66rem] font-bold text-[var(--bz-muted)]">
            {[
              ["Present", "bg-[#3f97ab]"],
              ["Late", "bg-[#e5bd2e]"],
              ["Leave", "bg-[#c8acdf]"],
            ].map(([l, c]) => (
              <span key={l} className="flex items-center gap-1.5">
                <span className={`h-2.5 w-2.5 rounded-full ${c}`} /> {l}
              </span>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
