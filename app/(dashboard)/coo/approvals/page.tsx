import type { Metadata } from "next";
import { PageMark } from "../../_components/low-poly";
import { Icon, type IconName } from "../../_components/icon";
import { AlertsTable } from "../_components/alerts-table";
import { alerts } from "../_components/data";

export const metadata: Metadata = {
  title: "Alerts & Approvals · The Buzz Crew",
};

const summary: { label: string; value: string; note: string; icon: IconName; tone: string }[] = [
  { label: "Awaiting approval", value: "2", note: "from Buzz AI", icon: "shield", tone: "bg-[#e5bd2e]/15 text-[#efd56e]" },
  { label: "Overdue tasks", value: "14", note: "across 3 teams", icon: "tasks", tone: "bg-[#f08a8a]/15 text-[#f5a3a3]" },
  { label: "Attendance flags", value: "4", note: "unusual patterns", icon: "fingerprint", tone: "bg-[#3f97ab]/15 text-[#86c9d4]" },
  { label: "Pending payments", value: "PKR 610K", note: "5 invoices", icon: "wallet", tone: "bg-[#c8acdf]/15 text-[#e2c6de]" },
];

const tabs = ["All", "Approvals", "Tasks", "Attendance", "Payments", "Workflows"];

export default function CooApprovalsPage() {
  return (
    <div className="bz-stagger flex flex-col gap-4 lg:h-full lg:min-h-0">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[24px] bg-[var(--bz-night-2)] px-4 py-3.5 sm:px-5">
        <div>
          <h1 className="bz-display flex items-center gap-3 text-[1.6rem] font-semibold">
            <PageMark seed={1} />
            Alerts &amp; Approvals</h1>
          <p className="text-[0.78rem] font-semibold text-white/45">AI can flag and recommend. Decisions stay with you.</p>
        </div>
        <div className="bz-noscrollbar flex max-w-full gap-1.5 overflow-x-auto rounded-full bg-[var(--bz-night-2)] p-1 text-[0.75rem] font-extrabold">
          {tabs.map((t, i) => (
            <button key={t} type="button" aria-pressed={i === 0} className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 transition-colors ${i === 0 ? "bg-white text-[var(--bz-ink)]" : "text-white/60 hover:text-white"}`}>
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {summary.map((s) => (
          <div key={s.label} className="flex flex-col items-start gap-2 rounded-[22px] bg-[var(--bz-night-2)] p-3.5 sm:flex-row sm:items-center sm:gap-3 sm:p-4">
            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl sm:h-11 sm:w-11 sm:rounded-2xl ${s.tone}`}>
              <Icon name={s.icon} className="h-5 w-5" />
            </span>
            <div className="w-full min-w-0 leading-tight">
              <p className="bz-display truncate text-[1.35rem] font-semibold">{s.value}</p>
              <p className="truncate text-[0.72rem] font-bold text-white/55">
                {s.label} · {s.note}
              </p>
            </div>
          </div>
        ))}
      </div>

      <div className="min-h-0">
        <AlertsTable rows={alerts} fit={["", "", "", "", "bz-h760", "bz-h830", "bz-h900", "bz-h970"]} />
      </div>

      <footer className="mt-auto flex items-center justify-between text-[0.75rem] font-bold text-white/50">
        <span>Page 1 of 3 · 23 items</span>
        <div className="flex items-center gap-1.5">
          <button type="button" disabled aria-label="Previous page" className="grid h-8 w-8 place-items-center rounded-full bg-[var(--bz-night-2)] text-white/40">
            <Icon name="arrowRight" className="h-4 w-4 rotate-180" />
          </button>
          {["1", "2", "3"].map((p, i) => (
            <button key={p} type="button" aria-current={i === 0 ? "page" : undefined} className={`grid h-8 w-8 place-items-center rounded-full ${i === 0 ? "bg-white text-[var(--bz-ink)]" : "bg-[var(--bz-night-2)] text-white/70 hover:text-white"}`}>
              {p}
            </button>
          ))}
          <button type="button" aria-label="Next page" className="grid h-8 w-8 place-items-center rounded-full bg-[var(--bz-night-2)] text-white">
            <Icon name="arrowRight" className="h-4 w-4" />
          </button>
        </div>
      </footer>
    </div>
  );
}
