import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/viewer";
import { fmtTime, relativeDay } from "@/lib/erp/dates";
import { getReport } from "@/lib/erp/reports";
import { Icon } from "../../../_components/icon";
import { PageMark } from "../../../_components/low-poly";

export const metadata: Metadata = {
  title: "Report · The Buzz Crew",
};

export default async function ReportPage({ params }: PageProps<"/coo/reports/[id]">) {
  const v = await requireRole("coo");
  const { id } = await params;
  const r = await getReport(v, Number(id));
  if (!r) notFound();
  const c = r.content;

  return (
    <div className="bz-stagger flex flex-col gap-4 fit:h-full fit:min-h-0 fit:overflow-y-auto">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[24px] bg-[var(--bz-night-2)] px-4 py-3.5 sm:px-5">
        <div className="min-w-0">
          <h1 className="bz-display flex items-center gap-3 text-[1.5rem] font-semibold">
            <PageMark seed={r.id} />
            {r.title}
          </h1>
          <p className="text-[0.78rem] font-semibold text-white/45">
            {r.period_start === r.period_end ? r.period_start : `${r.period_start} to ${r.period_end}`} · {r.created_by} · {relativeDay(r.created_at)}, {fmtTime(r.created_at)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/coo/reports" className="rounded-full bg-white/10 px-3.5 py-1.5 text-[0.75rem] font-extrabold text-white/70">
            All reports
          </Link>
          <a href={`/coo/reports/${r.id}/download`} className="flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[0.75rem] font-extrabold text-[var(--bz-ink)]">
            <Icon name="download" className="h-4 w-4" /> Download
          </a>
        </div>
      </div>

      {r.narrative ? (
        <section className="rounded-[22px] bg-white p-5 text-[var(--bz-ink)]">
          <p className="flex items-center gap-1.5 text-[0.72rem] font-extrabold uppercase tracking-wider text-[var(--bz-violet)]">
            <Icon name="sparkles" className="h-3.5 w-3.5" /> Summary
          </p>
          <p className="mt-2 text-[0.88rem] font-semibold leading-relaxed">{r.narrative}</p>
        </section>
      ) : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
        {[c.headline, ...c.metrics].map((m, i) => (
          <div key={m.label} className={`rounded-[20px] p-4 ${i === 0 ? "bg-[var(--bz-ink)] text-white" : "bg-[var(--bz-night-2)]"}`}>
            <p className="bz-display text-[1.4rem] font-semibold leading-tight">{m.value}</p>
            <p className="mt-0.5 text-[0.72rem] font-bold text-white/60">{m.label}</p>
            {m.note ? <p className="text-[0.68rem] font-semibold text-white/45">{m.note}</p> : null}
          </div>
        ))}
      </div>

      {c.highlights.length ? (
        <section className="rounded-[22px] bg-[var(--bz-night-2)] p-5">
          <p className="text-[0.72rem] font-extrabold uppercase tracking-wider text-white/40">Highlights</p>
          <ul className="mt-2 space-y-1.5">
            {c.highlights.map((h) => (
              <li key={h} className="flex items-center gap-2 text-[0.8rem] font-bold">
                <span className="h-1.5 w-1.5 rounded-full bg-[#e5bd2e]" />
                {h}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {c.sections
        .filter((s) => s.rows.length)
        .map((s) => (
          <section key={s.heading} className="overflow-x-auto rounded-[22px] bg-[var(--bz-night-2)] px-5 py-3">
            <p className="py-1 text-[0.72rem] font-extrabold uppercase tracking-wider text-white/40">{s.heading}</p>
            <table className="w-full text-left text-[0.78rem]">
              <thead>
                <tr className="text-white/45">
                  {s.columns.map((col) => (
                    <th key={col} className="py-2 pr-3 font-bold">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="font-bold">
                {s.rows.map((row, i) => (
                  <tr key={i} className="border-t border-white/[0.06]">
                    {row.map((cell, j) => (
                      <td key={j} className={`py-2 pr-3 ${j === 0 ? "" : "text-white/70"}`}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
    </div>
  );
}
