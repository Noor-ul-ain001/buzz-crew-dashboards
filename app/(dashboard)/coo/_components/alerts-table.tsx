import { AvatarChip, type Person } from "../../_components/avatar";
import { Icon } from "../../_components/icon";
import { DecisionButtons } from "./decision-buttons";

export type RowStatus = "approval" | "approved" | "declined" | "overdue" | "attendance" | "payment" | "workflow" | "blocker";

export type TableRow = {
  key: string;
  approvalId?: number;
  event: string;
  detail: string;
  kind: "AI recommendation" | "Rule recommendation" | "Smart alert";
  severity?: "high" | "medium" | "low";
  from?: Person;
  fromLabel?: string;
  to?: Person;
  dept: string;
  status: RowStatus;
  sensitive?: boolean;
  result?: string | null;
  date: string;
};

const statusStyle: Record<RowStatus, { label: string; cls: string }> = {
  approval: { label: "Needs approval", cls: "bg-[#e5bd2e]/20 text-[#efd56e]" },
  approved: { label: "Approved", cls: "bg-[#3f97ab]/20 text-[#86c9d4]" },
  declined: { label: "Declined", cls: "bg-white/10 text-white/70" },
  overdue: { label: "Overdue", cls: "bg-[#f08a8a]/18 text-[#f5a3a3]" },
  attendance: { label: "Unusual pattern", cls: "bg-[#3f97ab]/20 text-[#86c9d4]" },
  payment: { label: "Payment pending", cls: "bg-[#c8acdf]/20 text-[#e2c6de]" },
  workflow: { label: "Low performance", cls: "bg-white/10 text-white/70" },
  blocker: { label: "Employee blocked", cls: "bg-[#e5bd2e]/18 text-[#efd56e]" },
};

const sevDot = { high: "bg-[#c0563f]", medium: "bg-[#e5bd2e]", low: "bg-[#3f97ab]" };

function Who({ row }: { row: TableRow }) {
  const ring = "ring-2 ring-[var(--bz-night-2)]";
  const first = row.from ? (
    <AvatarChip person={row.from} size="h-7 w-7" ring={ring} />
  ) : (
    <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#e5bd2e] text-[0.62rem] font-extrabold text-[var(--bz-ink)] ${ring}`}>
      {(row.fromLabel ?? row.dept)
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0])
        .join("")
        .toUpperCase()}
    </span>
  );
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      {first}
      {row.to ? (
        <>
          <Icon name="arrowRight" className="h-3.5 w-3.5 shrink-0 text-[#86c9d4]" strokeWidth={2.4} />
          <AvatarChip person={row.to} size="h-7 w-7" ring={ring} />
        </>
      ) : (
        <span className="ml-1 truncate text-[0.72rem] font-semibold text-white/55">{row.from ? row.from.name : (row.fromLabel ?? row.dept)}</span>
      )}
    </div>
  );
}

function Status({ row }: { row: TableRow }) {
  const s = statusStyle[row.status];
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[0.66rem] ${s.cls}`}>{row.sensitive && row.status === "approval" ? "Decision (record only)" : s.label}</span>
      {row.status === "approval" && row.approvalId ? <DecisionButtons id={row.approvalId} title={row.event} sensitive={row.sensitive} /> : null}
    </div>
  );
}

function Kind({ row }: { row: TableRow }) {
  return (
    <p className="mt-0.5 flex min-w-0 items-center gap-1 text-[0.66rem] font-semibold text-white/40">
      {row.severity ? <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${sevDot[row.severity]}`} /> : null}
      <Icon name={row.kind === "Smart alert" ? "alert" : "sparkles"} className="h-3 w-3 shrink-0" />
      <span className="shrink-0">{row.kind}</span>
      <span className="truncate">· {row.result ?? row.detail}</span>
    </p>
  );
}

/** Alerts, recommendations and decisions in one table (cards on phones). */
export function AlertsTable({ rows }: { rows: TableRow[] }) {
  if (!rows.length) {
    return <p className="rounded-[22px] bg-[var(--bz-night-2)] px-5 py-8 text-center text-[0.82rem] font-bold text-white/55">Nothing here right now.</p>;
  }
  return (
    <>
      <div className="hidden overflow-hidden rounded-[22px] bg-[var(--bz-night-2)] px-5 py-1 md:block">
        <table className="w-full table-fixed text-left">
          <thead>
            <tr className="text-[0.7rem] text-white/45">
              <th className="py-3 font-bold">Event</th>
              <th className="w-[20%] py-3 font-bold lg:max-2xl:w-[22%]">People</th>
              <th className="w-[13%] py-3 font-bold lg:max-2xl:hidden">Department</th>
              <th className="w-[25%] py-3 font-bold lg:max-2xl:w-[30%]">Status</th>
              <th className="w-[9%] py-3 text-right font-bold lg:max-2xl:w-[11%]">Date</th>
            </tr>
          </thead>
          <tbody className="text-[0.8rem] font-bold">
            {rows.map((r) => (
              <tr key={r.key} className="[&>td]:border-t [&>td]:border-white/[0.06]">
                <td className="py-2.5 pr-3" title={r.detail}>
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

      <ul className="space-y-2.5 md:hidden">
        {rows.map((r) => (
          <li key={r.key} className="rounded-2xl bg-[var(--bz-night-2)] p-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[0.85rem] font-bold text-white">{r.event}</p>
                <p className="mt-0.5 text-[0.7rem] font-semibold text-white/50">{r.result ?? r.detail}</p>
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
