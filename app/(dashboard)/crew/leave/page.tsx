import type { Metadata } from "next";
import { PageMark } from "../../_components/low-poly";
import { Icon } from "../../_components/icon";

export const metadata: Metadata = {
  title: "Leave · The Buzz Crew",
};

const balances = [
  { type: "Annual", left: 12, total: 18, tone: "linear-gradient(160deg,#efe5fa 0%,#d6c2ee 100%)", ink: "#6b3f98" },
  { type: "Sick", left: 7, total: 8, tone: "linear-gradient(160deg,#dff1f2 0%,#b3dde1 100%)", ink: "#25788c" },
  { type: "Casual", left: 3, total: 6, tone: "linear-gradient(160deg,#fbf3d6 0%,#efdc98 100%)", ink: "#8a6a0c" },
];

const history = [
  { dates: "18 Dec", type: "Casual", days: "1 day", status: "Approved" },
  { dates: "4–6 Nov", type: "Annual", days: "3 days", status: "Approved" },
  { dates: "22 Oct", type: "Sick", days: "1 day", status: "Approved" },
  { dates: "2–3 Jan", type: "Annual", days: "2 days", status: "Pending" },
];

const statusCls: Record<string, string> = {
  Approved: "bg-[#dff1f2] text-[#25788c]",
  Pending: "bg-[#fbf0c8] text-[#8a6a0c]",
};

function Field({ label, value, icon }: { label: string; value: string; icon?: "calendar" | "chevronDown" }) {
  return (
    <div>
      <p className="mb-1 text-[0.7rem] font-extrabold text-[var(--bz-muted)]">{label}</p>
      <div className="flex h-11 items-center justify-between rounded-2xl bg-[#f3eff7] px-4 text-[0.82rem] font-bold text-[var(--bz-ink)]">
        {value}
        {icon && <Icon name={icon} className="h-4 w-4 text-[var(--bz-muted)]" />}
      </div>
    </div>
  );
}

export default function CrewLeavePage() {
  return (
    <div className="bz-stagger grid grid-cols-1 gap-5 lg:h-full lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_380px] xl:gap-6">
      <main className="bz-stagger flex min-h-0 flex-col gap-5">
        <div className="bz-lift rounded-[24px] bg-white px-4 py-3.5 sm:px-5">
          <h1 className="bz-display flex items-center gap-3 text-[1.8rem] font-semibold text-[var(--bz-ink)]">
            <PageMark seed={7} />
            Leave</h1>
          <p className="text-[0.75rem] font-semibold text-[var(--bz-muted)]">Balances for 2026. Requests go to your manager for approval.</p>
        </div>

        <div className="bz-stagger grid gap-4 sm:grid-cols-3">
          {balances.map((b) => (
            <div key={b.type} className="bz-keep-light rounded-[24px] p-5 text-[var(--bz-ink)]" style={{ background: b.tone }}>
              <p className="text-[0.85rem] font-extrabold">{b.type} leave</p>
              <p className="bz-display mt-3 text-[2.4rem] font-semibold leading-none" style={{ color: b.ink }}>
                {b.left}
              </p>
              <p className="text-[0.72rem] font-bold text-black/50">of {b.total} days left</p>
              <div className="mt-3 h-2 rounded-full bg-white/60">
                <div className="h-full rounded-full" style={{ width: `${(b.left / b.total) * 100}%`, background: b.ink }} />
              </div>
            </div>
          ))}
        </div>

        <section className="bz-lift rounded-[24px] bg-white p-5">
          <h2 className="text-[0.95rem] font-extrabold text-[var(--bz-ink)]">History</h2>
          <ul className="mt-2">
            {history.map((h, i) => (
              <li
                key={h.dates}
                className={`grid grid-cols-[1fr_auto] items-center gap-3 border-t border-black/[0.05] py-2.5 text-[0.8rem] font-bold sm:grid-cols-[120px_1fr_100px_auto] ${i === 3 ? "bz-h760" : ""}`}
              >
                <span className="text-[var(--bz-ink)]">{h.dates}</span>
                <span className="hidden text-[var(--bz-muted)] sm:block">{h.type} leave</span>
                <span className="hidden text-[var(--bz-muted)] sm:block">{h.days}</span>
                <span className={`rounded-full px-2.5 py-1 text-[0.66rem] font-extrabold ${statusCls[h.status]}`}>{h.status}</span>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <aside className="lg:min-h-0">
        <form className="flex flex-col gap-3 rounded-[24px] bg-white p-5">
          <h2 className="bz-display text-[1.3rem] font-semibold text-[var(--bz-ink)]">Request leave</h2>
          <Field label="Type" value="Annual leave" icon="chevronDown" />
          <div className="grid grid-cols-2 gap-3">
            <Field label="From" value="2 Jan 2027" icon="calendar" />
            <Field label="To" value="3 Jan 2027" icon="calendar" />
          </div>
          <div>
            <p className="mb-1 text-[0.7rem] font-extrabold text-[var(--bz-muted)]">Reason</p>
            <div className="h-20 rounded-2xl bg-[#f3eff7] px-4 py-3 text-[0.82rem] font-semibold text-[var(--bz-muted)]">Family event</div>
          </div>
          <p className="flex items-center gap-1.5 text-[0.7rem] font-bold text-[var(--bz-muted)]">
            <Icon name="shield" className="h-3.5 w-3.5" /> Sent to Michael K. for approval
          </p>
          <button type="button" className="bz-glow-btn mt-1 h-12 rounded-full text-[0.88rem] font-extrabold text-[#fff]">
            Send request
          </button>
        </form>
      </aside>
    </div>
  );
}
