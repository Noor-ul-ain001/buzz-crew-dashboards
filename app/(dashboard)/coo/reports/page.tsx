import type { Metadata } from "next";
import { PageMark } from "../../_components/low-poly";
import { Icon, type IconName } from "../../_components/icon";

export const metadata: Metadata = {
  title: "Reports · The Buzz Crew",
};

type Report = {
  title: string;
  cadence: string;
  icon: IconName;
  tone: string;
  ink: string;
  headline: string;
  caption: string;
  bars: number[];
  highlights: string[];
  last: string;
};

const reports: Report[] = [
  {
    title: "Daily Management Report",
    cadence: "Every day · 08:30",
    icon: "report",
    tone: "linear-gradient(160deg,#efe5fa 0%,#d6c2ee 100%)",
    ink: "#6b3f98",
    headline: "92%",
    caption: "attendance · 14 overdue tasks",
    bars: [52, 64, 48, 70, 66, 80, 92],
    highlights: ["3 projects slipping", "2 approvals waiting", "Revenue +12% MTD"],
    last: "Today, 08:30",
  },
  {
    title: "Weekly Department Performance",
    cadence: "Mondays · 09:00",
    icon: "users",
    tone: "linear-gradient(160deg,#dff1f2 0%,#b3dde1 100%)",
    ink: "#25788c",
    headline: "4 / 5",
    caption: "departments on target",
    bars: [70, 82, 64, 90, 58],
    highlights: ["Sales leads the week", "Engineering behind plan", "Ops attendance steady"],
    last: "Mon 9 Dec",
  },
  {
    title: "Monthly Company Analytics",
    cadence: "1st of each month",
    icon: "pie",
    tone: "linear-gradient(160deg,#fbf3d6 0%,#efdc98 100%)",
    ink: "#8a6a0c",
    headline: "PKR 4.8M",
    caption: "revenue in November",
    bars: [40, 46, 52, 50, 61, 66, 72, 70, 78, 84, 88, 94],
    highlights: ["Best month this year", "Payroll 38% of revenue", "5 invoices overdue"],
    last: "1 Dec",
  },
];

const recent = [
  { name: "Daily Management Report", date: "Today, 08:30", by: "Buzz AI", size: "6 pages" },
  { name: "Daily Management Report", date: "Yesterday, 08:30", by: "Buzz AI", size: "5 pages" },
  { name: "Weekly Department Performance", date: "Mon 9 Dec", by: "Buzz AI", size: "9 pages" },
  { name: "Monthly Company Analytics", date: "1 Dec", by: "Buzz AI", size: "14 pages" },
];

function ReportCard({ r }: { r: Report }) {
  return (
    <article className="flex min-w-0 flex-col rounded-[26px] p-5 text-[var(--bz-ink)]" style={{ background: r.tone }}>
      <header className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--bz-ink)] text-white">
          <Icon name={r.icon} className="h-[18px] w-[18px]" />
        </span>
        <div className="min-w-0 leading-tight">
          <h2 className="truncate text-[0.95rem] font-extrabold" title={r.title}>{r.title}</h2>
          <p className="mt-0.5 text-[0.7rem] font-bold text-black/45">{r.cadence}</p>
        </div>
      </header>

      <div className="mt-4 rounded-[18px] bg-white/50 p-4">
        <div className="flex h-16 items-end justify-between gap-1">
          {r.bars.map((h, i) => (
            <span
              key={i}
              className="w-2.5 rounded-t-md rounded-b-sm"
              style={{ height: `${h}%`, background: i === r.bars.length - 1 ? r.ink : `${r.ink}55` }}
            />
          ))}
        </div>
        <p className="bz-display mt-3 text-[1.9rem] font-semibold leading-none" style={{ color: r.ink }}>
          {r.headline}
        </p>
        <p className="mt-1 text-[0.72rem] font-bold text-black/55">{r.caption}</p>
      </div>

      <ul className="bz-h830 mt-4 space-y-2">
        {r.highlights.map((h) => (
          <li key={h} className="flex items-center gap-2 text-[0.76rem] font-bold text-black/65">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: r.ink }} />
            {h}
          </li>
        ))}
      </ul>

      <footer className="mt-auto flex items-center gap-2 pt-4">
        <span className="flex-1 truncate text-[0.7rem] font-bold text-black/45">Last: {r.last}</span>
        <button type="button" className="rounded-full bg-white/70 px-3 py-1.5 text-[0.72rem] font-extrabold">
          Generate
        </button>
        <button type="button" aria-label={`Download ${r.title}`} className="grid h-8 w-8 place-items-center rounded-full bg-[var(--bz-ink)] text-white">
          <Icon name="download" className="h-4 w-4" />
        </button>
      </footer>
    </article>
  );
}

export default function CooReportsPage() {
  return (
    <div className="bz-stagger flex flex-col gap-5 lg:h-full lg:min-h-0">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[24px] bg-[var(--bz-night-2)] px-4 py-3.5 sm:px-5">
        <div>
          <h1 className="bz-display flex items-center gap-3 text-[1.6rem] font-semibold">
            <PageMark seed={2} />
            Reports</h1>
          <p className="text-[0.78rem] font-semibold text-white/45">Written by Buzz AI from live ERP records, on a schedule.</p>
        </div>
        <span className="flex items-center gap-2 rounded-full bg-[var(--bz-night-2)] px-4 py-2 text-[0.75rem] font-extrabold text-white/70">
          <Icon name="calendar" className="h-4 w-4" /> December 2026
        </span>
      </div>

      <div className="bz-stagger grid grid-cols-1 gap-4 md:grid-cols-3 lg:min-h-0 lg:flex-1">
        {reports.map((r) => (
          <ReportCard key={r.title} r={r} />
        ))}
      </div>

      <section className="bz-h760 rounded-[22px] bg-[var(--bz-night-2)] px-5 py-2">
        <p className="py-2 text-[0.72rem] font-extrabold uppercase tracking-wider text-white/40">Recent reports</p>
        <ul>
          {recent.map((r, i) => (
            <li
              key={`${r.name}-${r.date}`}
              className={`flex items-center gap-3 border-t border-white/[0.06] py-2.5 text-[0.8rem] font-bold ${i >= 2 ? "bz-h900" : ""}`}
            >
              <Icon name="report" className="h-4 w-4 shrink-0 text-white/45" />
              <span className="min-w-0 flex-1 truncate">{r.name}</span>
              <span className="hidden w-32 text-white/55 sm:block">{r.date}</span>
              <span className="hidden w-20 text-white/40 md:block">{r.size}</span>
              <Icon name="download" className="h-4 w-4 shrink-0 text-white/60" />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
