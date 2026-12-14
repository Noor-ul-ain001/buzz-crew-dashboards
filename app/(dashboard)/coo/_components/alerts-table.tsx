import { AvatarChip } from "../../_components/avatar";
import { Icon } from "../../_components/icon";
import type { AlertRow, AlertStatus } from "./data";

const statusStyle: Record<AlertStatus, { label: string; cls: string }> = {
  approval: { label: "Needs approval", cls: "bg-[#e5bd2e]/20 text-[#efd56e]" },
  overdue: { label: "Overdue", cls: "bg-[#f08a8a]/18 text-[#f5a3a3]" },
  attendance: { label: "Unusual pattern", cls: "bg-[#3f97ab]/20 text-[#86c9d4]" },
  payment: { label: "Payment pending", cls: "bg-[#c8acdf]/20 text-[#e2c6de]" },
  workflow: { label: "Low performance", cls: "bg-white/10 text-white/70" },
};

function Who({ row }: { row: AlertRow }) {
  const ring = "ring-2 ring-[var(--bz-night-2)]";
  const first =
    typeof row.from === "string" ? (
      <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#e5bd2e] text-[0.62rem] font-extrabold text-[var(--bz-ink)] ${ring}`}>
        {row.from}
      </span>
    ) : (
      <AvatarChip person={row.from} size="h-7 w-7" ring={ring} />
    );
  return (
    <div className="flex items-center gap-1.5">
      {first}
      {row.to ? (
        <>
          <Icon name="arrowRight" className="h-3.5 w-3.5 text-[#86c9d4]" strokeWidth={2.4} />
          <AvatarChip person={row.to} size="h-7 w-7" ring={ring} />
        </>
      ) : (
        <span className="ml-1 truncate text-[0.72rem] font-semibold text-white/55">
          {typeof row.from === "string" ? row.fromLabel : row.from.name.split(" ")[0]}
        </span>
      )}
    </div>
  );
}

function Status({ row }: { row: AlertRow }) {
  if (row.status !== "approval") {
    return <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[0.66rem] ${statusStyle[row.status].cls}`}>{statusStyle[row.status].label}</span>;
  }
  return (
    <div className="flex items-center gap-1.5">
      <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[0.66rem] ${statusStyle.approval.cls}`}>{statusStyle.approval.label}</span>
      <button type="button" aria-label="Approve" className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#3f97ab] text-[var(--bz-ink)]">
        <Icon name="check" className="h-3.5 w-3.5" strokeWidth={2.6} />
      </button>
      <button type="button" aria-label="Decline" className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white/10 text-white/70">
        <Icon name="x" className="h-3.5 w-3.5" strokeWidth={2.6} />
      </button>
    </div>
  );
}

function Kind({ row }: { row: AlertRow }) {
  return (
    <p className="mt-0.5 flex items-center gap-1 text-[0.66rem] font-semibold text-white/40">
      <Icon name={row.kind === "AI recommendation" ? "sparkles" : "alert"} className="h-3 w-3" />
      {row.kind}
    </p>
  );
}

/**
 * Alerts and approvals.
 * `fit` gives each row the bz-hNNN class it needs (empty = always shown),
 * so rows drop out on short screens instead of the panel scrolling.
 */
export function AlertsTable({ rows, fit = [] }: { rows: AlertRow[]; fit?: string[] }) {
  return (
    <>
      {/* tablet and up: table */}
      <div className="hidden overflow-hidden rounded-[22px] bg-[var(--bz-night-2)] px-5 py-1 md:block">
        <table className="w-full table-fixed text-left">
          <thead>
            <tr className="text-[0.7rem] text-white/45">
              <th className="py-3 font-bold">Event</th>
              <th className="w-[22%] py-3 font-bold lg:max-2xl:w-[24%]">People</th>
              {/* the department column gives way when the table is narrow */}
              <th className="w-[15%] py-3 font-bold lg:max-2xl:hidden">Department</th>
              <th className="w-[27%] py-3 font-bold lg:max-2xl:w-[38%]">Status</th>
              <th className="w-[9%] py-3 text-right font-bold lg:max-2xl:w-[13%]">Date</th>
            </tr>
          </thead>
          <tbody className="text-[0.8rem] font-bold">
            {rows.map((r, i) => (
              <tr key={r.event} className={`[&>td]:border-t [&>td]:border-white/[0.06] ${fit[i] ?? ""}`}>
                <td className="py-2.5 pr-3">
                  <p className="truncate text-white">{r.event}</p>
                  <Kind row={r} />
                </td>
                <td className="py-2.5 pr-3">
                  <Who row={r} />
                </td>
                <td className="truncate py-2.5 pr-3 text-white/70 lg:max-2xl:hidden">{r.dept}</td>
                <td className="py-2.5 pr-3">
                  <Status row={r} />
                </td>
                <td className="py-2.5 text-right text-white/60">{r.date}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* phones: stacked cards */}
      <ul className="space-y-2.5 md:hidden">
        {rows.map((r) => (
          <li key={r.event} className="rounded-2xl bg-[var(--bz-night-2)] p-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[0.85rem] font-bold text-white">{r.event}</p>
                <Kind row={r} />
              </div>
              <span className="shrink-0 text-[0.72rem] font-bold text-white/55">{r.date}</span>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[0.72rem] font-bold text-white/60">
                <Who row={r} />
                <span>· {r.dept}</span>
              </div>
              <Status row={r} />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
