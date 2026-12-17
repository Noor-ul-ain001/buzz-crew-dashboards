import type { Metadata } from "next";
import { PageMark } from "../../_components/low-poly";
import { requireRole } from "@/lib/auth/viewer";
import { addDays, fmtDay, iso, isWeekend, monthEnd, monthStart, parse, today, todayDate } from "@/lib/erp/dates";
import { myAttendance, myToday } from "@/lib/erp/work";
import { toCheckState } from "../../_components/check-status";
import { Icon, type IconName } from "../../_components/icon";
import { CheckCard } from "../_components/check-card";
import { TodayRow } from "../_components/today-row";

export const metadata: Metadata = {
  title: "Attendance · The Buzz Crew",
};

const statusCls: Record<string, string> = {
  "On time": "bg-[#dff1f2] text-[#25788c]",
  Late: "bg-[#fbf0c8] text-[#8a6a0c]",
  Remote: "bg-[#efe5fa] text-[#6b3f98]",
  Leave: "bg-[#c8acdf]/40 text-[#5b3f86]",
  Absent: "bg-[#c0563f]/15 text-[#c0563f]",
};
const label: Record<string, string> = { present: "On time", late: "Late", remote: "Remote", leave: "Leave", absent: "Absent" };

/* 0 = weekend, upcoming or no record, 1 = present, 2 = late, 3 = leave, 4 = absent */
const dayCls = ["bg-[#eeeaf3] text-[var(--bz-muted)]", "bg-[#3f97ab] text-white", "bg-[#e5bd2e] text-[var(--bz-ink)]", "bg-[#c8acdf] text-white", "bg-[#c0563f]/70 text-white"];
const code: Record<string, number> = { present: 1, remote: 1, late: 2, leave: 3, absent: 4 };

const hm = (mins: number) => `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
const toMin = (s: string) => {
  const [h, m] = s.split(":").map(Number);
  return h * 60 + m;
};

export default async function CrewAttendancePage() {
  const v = await requireRole("employee");
  const t0 = todayDate();
  const t = today();
  const ms = monthStart(t0);
  const me = monthEnd(t0);
  const month = await myAttendance(v, iso(ms), iso(me));
  const recentRows = (await myAttendance(v, iso(addDays(t0, -14)), iso(addDays(t0, -1))))
    .slice(-5)
    .reverse();
  const state = toCheckState(await myToday(v));

  const worked = month.filter((d) => d.date <= t && d.status !== "leave");
  const attended = worked.filter((d) => d.check_in);
  const late = month.filter((d) => d.status === "late").length;
  const avgIn = attended.length ? hm(Math.round(attended.reduce((a, d) => a + toMin(d.check_in!), 0) / attended.length)) : "—";
  const lastWeek = await myAttendance(v, iso(addDays(t0, -7)), iso(addDays(t0, -1)));
  const hours = Math.round(lastWeek.reduce((a, d) => a + (d.check_in && d.check_out ? Math.max(0, toMin(d.check_out) - toMin(d.check_in)) : 0), 0) / 60);

  const stats: { label: string; value: string; icon: IconName; tone: string }[] = [
    { label: "Days present", value: `${attended.length} / ${worked.length}`, icon: "check", tone: "bg-[#dff1f2] text-[#25788c]" },
    { label: "Late arrivals", value: String(late), icon: "clock", tone: "bg-[#fbf0c8] text-[#8a6a0c]" },
    { label: "Avg. check-in", value: avgIn, icon: "fingerprint", tone: "bg-[#efe5fa] text-[#6b3f98]" },
    { label: "Hours last 7 days", value: `${hours} h`, icon: "bars", tone: "bg-[#e6e3f7] text-[#4b2f86]" },
  ];

  const byDate = new Map(month.map((d) => [d.date, d.status]));
  const days = Array.from({ length: me.getDate() }, (_, i) => {
    const d = new Date(t0.getFullYear(), t0.getMonth(), i + 1);
    const key = iso(d);
    return key > t || isWeekend(d) ? 0 : (code[byDate.get(key) ?? ""] ?? 0);
  });
  const firstWeekday = (ms.getDay() + 6) % 7; // Monday-first grid
  const weekday = (s: string) => parse(s).toLocaleDateString("en-GB", { weekday: "short" });
  const monthName = t0.toLocaleDateString("en-GB", { month: "long" });

  return (
    <div className="bz-stagger grid grid-cols-1 gap-5 fit:h-full fit:min-h-0 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_340px] xl:gap-6">
      <main className="flex min-h-0 flex-col gap-5 fit:overflow-y-auto [&>*]:shrink-0">
        <div className="bz-lift rounded-[24px] bg-white px-4 py-3.5 sm:px-5">
          <h1 className="bz-display flex items-center gap-3 text-[1.8rem] font-semibold text-[var(--bz-ink)]">
            <PageMark seed={5} />
            Attendance</h1>
          <p className="text-[0.75rem] font-semibold text-[var(--bz-muted)]">Your own record for {monthName}. Only you, HR and the COO can see it.</p>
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
          <h2 className="text-[0.95rem] font-extrabold text-[var(--bz-ink)]">Recent working days</h2>
          <ul className="mt-2">
            <TodayRow day={weekday(t)} date={fmtDay(t)} state={state} />
            {recentRows.map((r) => {
              const d = {
                day: weekday(r.date),
                date: fmtDay(r.date),
                in: r.check_in ?? "—",
                out: r.check_out ?? "—",
                hours: r.check_in && r.check_out ? `${Math.floor((toMin(r.check_out) - toMin(r.check_in)) / 60)} h ${String((toMin(r.check_out) - toMin(r.check_in)) % 60).padStart(2, "0")}` : "—",
                status: label[r.status] ?? r.status,
              };
              return (
              <li key={r.date} className="grid grid-cols-[64px_1fr_auto] items-center gap-3 border-t border-black/[0.05] py-2.5 text-[0.8rem] font-bold sm:grid-cols-[80px_1fr_1fr_1fr_auto]">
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
                <span className={`rounded-full px-2.5 py-1 text-[0.66rem] font-extrabold ${statusCls[d.status] ?? ""}`}>{d.status}</span>
              </li>
              );
            })}
          </ul>
        </section>
      </main>

      <aside className="flex flex-col gap-4 md:grid md:grid-cols-2 md:items-start lg:flex fit:min-h-0 lg:items-stretch fit:overflow-y-auto [&>*]:shrink-0">
        <CheckCard state={state} dateLabel={t0.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })} />

        <div className="bz-pane rounded-[24px] p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[0.95rem] font-extrabold text-[var(--bz-ink)]">{monthName}</h2>
            <span className="text-[0.7rem] font-bold text-[var(--bz-muted)]">{t0.getFullYear()}</span>
          </div>
          <div className="mt-3 grid grid-cols-7 gap-1.5 text-center text-[0.62rem] font-extrabold text-[var(--bz-muted)]">
            {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
              <span key={`${d}-${i}`}>{d}</span>
            ))}
            {Array.from({ length: firstWeekday }, (_, i) => (
              <span key={`blank-${i}`} />
            ))}
            {days.map((c, i) => (
              <span key={i} className={`grid aspect-square place-items-center rounded-lg text-[0.66rem] ${dayCls[c]}`}>
                {i + 1}
              </span>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-3 text-[0.66rem] font-bold text-[var(--bz-muted)]">
            {[
              ["Present", "bg-[#3f97ab]"],
              ["Late", "bg-[#e5bd2e]"],
              ["Leave", "bg-[#c8acdf]"],
              ["Absent", "bg-[#c0563f]/70"],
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
