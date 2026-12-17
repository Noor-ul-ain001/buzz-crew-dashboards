import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth/viewer";
import { fmtMonth, relativeDay, fmtTime, todayDate } from "@/lib/erp/dates";
import { latestReport, listReports, type Report, type ReportKind } from "@/lib/erp/reports";
import { PageMark } from "../../_components/low-poly";
import { Icon, type IconName } from "../../_components/icon";
import { generateReportAction } from "../actions";
import { GenerateButton } from "../_components/generate-button";

export const metadata: Metadata = {
  title: "Reports · The Buzz Crew",
};

const kinds: { kind: ReportKind; title: string; cadence: string; icon: IconName; tone: string; ink: string }[] = [
  { kind: "daily", title: "Daily Management Report", cadence: "Every day", icon: "report", tone: "linear-gradient(160deg,#efe5fa 0%,#d6c2ee 100%)", ink: "#6b3f98" },
  { kind: "weekly", title: "Weekly Department Performance", cadence: "Mondays, last 7 days", icon: "users", tone: "linear-gradient(160deg,#dff1f2 0%,#b3dde1 100%)", ink: "#25788c" },
  { kind: "monthly", title: "Monthly Company Analytics", cadence: "1st of each month", icon: "pie", tone: "linear-gradient(160deg,#fbf3d6 0%,#efdc98 100%)", ink: "#8a6a0c" },
];

function Bars({ values, ink }: { values: number[]; ink: string }) {
  const max = Math.max(1, ...values);
  return (
    <div className="flex h-16 items-end justify-between gap-1" aria-hidden="true">
      {values.map((h, i) => (
        <span key={i} className="w-2.5 rounded-t-md rounded-b-sm" style={{ height: `${Math.max(6, (h / max) * 100)}%`, background: i === values.length - 1 ? ink : `${ink}55` }} />
      ))}
    </div>
  );
}

function ReportCard({ meta, r }: { meta: (typeof kinds)[number]; r: Report | null }) {
  return (
    <article className="flex min-w-0 flex-col rounded-[26px] p-5 text-[var(--bz-ink)]" style={{ background: meta.tone }}>
      <header className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--bz-ink)] text-white">
          <Icon name={meta.icon} className="h-[18px] w-[18px]" />
        </span>
        <div className="min-w-0 leading-tight">
          <h2 className="line-clamp-2 text-[0.95rem] font-extrabold" title={meta.title}>
            {meta.title}
          </h2>
          <p className="mt-0.5 text-[0.7rem] font-bold text-black/45">{meta.cadence}</p>
        </div>
      </header>

      {r ? (
        <Link href={`/coo/reports/${r.id}`} className="mt-4 block rounded-[18px] bg-white/50 p-4 transition-colors hover:bg-white/70">
          <Bars values={r.content.chart.map((c) => c.value)} ink={meta.ink} />
          <p className="bz-display mt-3 text-[1.9rem] font-semibold leading-none" style={{ color: meta.ink }}>
            {r.content.headline.value}
          </p>
          <p className="mt-1 text-[0.72rem] font-bold text-black/55">
            {r.content.headline.label}
            {r.content.headline.note ? ` · ${r.content.headline.note}` : ""}
          </p>
        </Link>
      ) : (
        <p className="mt-4 rounded-[18px] bg-white/50 p-4 text-[0.78rem] font-bold text-black/50">Not generated yet.</p>
      )}

      <ul className="bz-h830 mt-4 space-y-2">
        {(r?.content.highlights ?? []).slice(0, 3).map((h) => (
          <li key={h} className="flex items-center gap-2 text-[0.76rem] font-bold text-black/65">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: meta.ink }} />
            <span className="truncate">{h}</span>
          </li>
        ))}
      </ul>

      <footer className="mt-auto flex items-center gap-2 pt-4">
        <span className="flex-1 truncate text-[0.7rem] font-bold text-black/45">{r ? `Last: ${relativeDay(r.created_at)}, ${fmtTime(r.created_at)}` : "Never run"}</span>
        <form action={generateReportAction}>
          <input type="hidden" name="kind" value={meta.kind} />
          <GenerateButton />
        </form>
        {r ? (
          <a href={`/coo/reports/${r.id}/download`} aria-label={`Download ${meta.title}`} className="grid h-8 w-8 place-items-center rounded-full bg-[var(--bz-ink)] text-white">
            <Icon name="download" className="h-4 w-4" />
          </a>
        ) : null}
      </footer>
    </article>
  );
}

export default async function CooReportsPage() {
  const v = await requireRole("coo");
  const latest = Object.fromEntries(await Promise.all(kinds.map(async (k) => [k.kind, await latestReport(v, k.kind)]))) as Record<ReportKind, Report | null>;
  const recent = await listReports(v, 12);

  return (
    <div className="bz-stagger flex flex-col gap-5 fit:h-full fit:min-h-0">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[24px] bg-[var(--bz-night-2)] px-4 py-3.5 sm:px-5">
        <div>
          <h1 className="bz-display flex items-center gap-3 text-[1.6rem] font-semibold">
            <PageMark seed={2} />
            Reports
          </h1>
          <p className="text-[0.78rem] font-semibold text-white/45">Written by Buzz AI from live ERP records, on a schedule or on demand.</p>
        </div>
        <span className="flex items-center gap-2 rounded-full bg-[var(--bz-night-2)] px-4 py-2 text-[0.75rem] font-extrabold text-white/70">
          <Icon name="calendar" className="h-4 w-4" /> {fmtMonth(todayDate())}
        </span>
      </div>

      <div className="bz-stagger grid grid-cols-1 gap-4 md:grid-cols-3 fit:min-h-0 fit:flex-1">
        {kinds.map((k) => (
          <ReportCard key={k.kind} meta={k} r={latest[k.kind]} />
        ))}
      </div>

      <section className="bz-h760 rounded-[22px] bg-[var(--bz-night-2)] px-5 py-2 fit:max-h-[34%] fit:overflow-y-auto">
        <p className="py-2 text-[0.72rem] font-extrabold uppercase tracking-wider text-white/40">Recent reports</p>
        {recent.length ? (
          <ul>
            {recent.map((r) => (
              <li key={r.id} className="flex items-center gap-3 border-t border-white/[0.06] py-2.5 text-[0.8rem] font-bold">
                <Icon name="report" className="h-4 w-4 shrink-0 text-white/45" />
                <Link href={`/coo/reports/${r.id}`} className="min-w-0 flex-1 truncate hover:underline">
                  {r.title}
                </Link>
                <span className="hidden w-36 text-white/55 sm:block">
                  {relativeDay(r.created_at)}, {fmtTime(r.created_at)}
                </span>
                <span className="hidden w-40 truncate text-white/40 md:block">{r.created_by}</span>
                <a href={`/coo/reports/${r.id}/download`} aria-label={`Download ${r.title}`}>
                  <Icon name="download" className="h-4 w-4 shrink-0 text-white/60" />
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="border-t border-white/[0.06] py-3 text-[0.78rem] font-semibold text-white/50">No reports yet. Generate one above, or open the overview to run the daily schedule.</p>
        )}
      </section>
    </div>
  );
}
