import type { Metadata } from "next";
import { PageMark } from "../../_components/low-poly";
import { Icon } from "../../_components/icon";
import { AiMark } from "../_components/assistant-panel";
import { auditLog } from "../_components/data";
import { AvatarChip } from "../../_components/avatar";
import { people } from "../../_components/people";

export const metadata: Metadata = {
  title: "Audit Log · The Buzz Crew",
};

const outcomeStyle: Record<string, string> = {
  "Read only": "bg-white/10 text-white/70",
  "Awaiting approval": "bg-[#e5bd2e]/20 text-[#efd56e]",
  Approved: "bg-[#3f97ab]/20 text-[#86c9d4]",
  Declined: "bg-[#f08a8a]/18 text-[#f5a3a3]",
};

const filters = ["All actions", "AI only", "Approvals", "Data access"];
const fit = ["", "", "", "", "", "bz-h760", "bz-h760"];

function Actor({ name }: { name: string }) {
  return name === "Buzz AI" ? (
    <span className="flex items-center gap-2">
      <AiMark />
      Buzz AI
    </span>
  ) : (
    <span className="flex items-center gap-2">
      <AvatarChip person={people.sara} size="h-7 w-7" ring="ring-0" />
      {name.split(" ")[0]}
    </span>
  );
}

export default function CooAuditLogPage() {
  return (
    <div className="bz-stagger flex flex-col gap-4 lg:h-full lg:min-h-0">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[24px] bg-[var(--bz-night-2)] px-4 py-3.5 sm:px-5">
        <div>
          <h1 className="bz-display flex items-center gap-3 text-[1.6rem] font-semibold">
            <PageMark seed={3} />
            Audit Log</h1>
          <p className="text-[0.78rem] font-semibold text-white/45">Every question, report and recommendation, with the data it touched.</p>
        </div>
        <div className="bz-noscrollbar flex max-w-full gap-1.5 overflow-x-auto rounded-full bg-[var(--bz-night-2)] p-1 text-[0.75rem] font-extrabold">
          {filters.map((f, i) => (
            <button key={f} type="button" aria-pressed={i === 0} className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 transition-colors ${i === 0 ? "bg-white text-[var(--bz-ink)]" : "text-white/60 hover:text-white"}`}>
              {f}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-3 rounded-[22px] bg-[#e5bd2e]/10 px-4 py-3 text-[0.78rem] font-bold text-[#efd56e]">
        <Icon name="shield" className="h-5 w-5 shrink-0" />
        The AI cannot change salaries, issue warnings or end employment. Those actions only happen after a manager approves them here.
      </div>

      {/* table on tablet and up */}
      <div className="hidden min-h-0 overflow-hidden rounded-[22px] bg-[var(--bz-night-2)] px-5 py-1 md:block">
        <table className="w-full table-fixed text-left">
          <colgroup>
            <col className="w-[13%]" />
            <col className="w-[16%]" />
            <col />
            <col className="w-[18%]" />
            <col className="w-[17%]" />
          </colgroup>
          <thead>
            <tr className="text-[0.7rem] text-white/45">
              <th className="py-3 font-bold">Time</th>
              <th className="py-3 font-bold">Actor</th>
              <th className="py-3 font-bold">Action</th>
              <th className="py-3 font-bold">Data accessed</th>
              <th className="py-3 font-bold">Outcome</th>
            </tr>
          </thead>
          <tbody className="text-[0.8rem] font-bold">
            {auditLog.map((a, i) => (
              <tr key={`${a.time}-${a.action}`} className={`[&>td]:border-t [&>td]:border-white/[0.06] ${fit[i]}`}>
                <td className="py-3 pr-3 text-white/60">{a.time}</td>
                <td className="py-3 pr-3">
                  <Actor name={a.actor} />
                </td>
                <td className="truncate py-3 pr-3">{a.action}</td>
                <td className="truncate py-3 pr-3 text-white/60">{a.data}</td>
                <td className="py-3">
                  <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[0.66rem] ${outcomeStyle[a.outcome]}`}>{a.outcome}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* cards on phones */}
      <ul className="space-y-2.5 md:hidden">
        {auditLog.map((a) => (
          <li key={`${a.time}-${a.action}`} className="rounded-2xl bg-[var(--bz-night-2)] p-3.5 text-[0.8rem] font-bold">
            <div className="flex items-center justify-between gap-2">
              <Actor name={a.actor} />
              <span className="text-[0.72rem] text-white/50">{a.time}</span>
            </div>
            <p className="mt-2">{a.action}</p>
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-[0.72rem] text-white/50">{a.data}</span>
              <span className={`rounded-full px-2.5 py-1 text-[0.66rem] ${outcomeStyle[a.outcome]}`}>{a.outcome}</span>
            </div>
          </li>
        ))}
      </ul>

      <footer className="mt-auto flex items-center justify-between text-[0.75rem] font-bold text-white/50">
        <span>Kept for 12 months · export as CSV</span>
        <button type="button" className="flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[var(--bz-ink)]">
          <Icon name="download" className="h-4 w-4" /> Export
        </button>
      </footer>
    </div>
  );
}
