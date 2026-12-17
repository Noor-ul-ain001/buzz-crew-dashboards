import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth/viewer";
import { assertCan } from "@/lib/erp/access";
import { listAudit, type AuditEntry, type AuditFilter } from "@/lib/erp/audit";
import { fmtTime, relativeDay } from "@/lib/erp/dates";
import { PageMark } from "../../_components/low-poly";
import { Icon } from "../../_components/icon";
import { AiMark } from "../_components/assistant-panel";

export const metadata: Metadata = {
  title: "Audit Log · The Buzz Crew",
};

const outcomeStyle: Record<string, { label: string; cls: string }> = {
  read: { label: "Read only", cls: "bg-white/10 text-white/70" },
  proposed: { label: "Awaiting approval", cls: "bg-[#e5bd2e]/20 text-[#efd56e]" },
  approved: { label: "Approved", cls: "bg-[#3f97ab]/20 text-[#86c9d4]" },
  executed: { label: "Executed", cls: "bg-[#3f97ab]/20 text-[#86c9d4]" },
  declined: { label: "Declined", cls: "bg-[#f08a8a]/18 text-[#f5a3a3]" },
  denied: { label: "Access denied", cls: "bg-[#f08a8a]/18 text-[#f5a3a3]" },
  error: { label: "Error", cls: "bg-[#f08a8a]/18 text-[#f5a3a3]" },
};

const filters: { id: AuditFilter; label: string }[] = [
  { id: "all", label: "All actions" },
  { id: "ai", label: "AI only" },
  { id: "approvals", label: "Approvals" },
  { id: "access", label: "Data access" },
];
const PER_PAGE = 25;

function Actor({ e }: { e: AuditEntry }) {
  if (e.actor_type === "ai")
    return (
      <span className="flex items-center gap-2">
        <AiMark />
        {e.actor_name}
      </span>
    );
  return (
    <span className="flex items-center gap-2">
      <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-[0.6rem] font-extrabold ${e.actor_type === "system" ? "bg-white/10" : "bg-[#e5bd2e] text-[var(--bz-ink)]"}`}>
        {e.actor_type === "system" ? <Icon name="sliders" className="h-3.5 w-3.5" /> : e.actor_name.split(" ").map((w) => w[0]).slice(0, 2).join("")}
      </span>
      <span className="truncate">{e.actor_type === "system" ? "System" : e.actor_name}</span>
    </span>
  );
}

const when = (at: string) => (relativeDay(at) === "Today" ? fmtTime(at) : `${relativeDay(at)} ${fmtTime(at)}`);

function Detail({ e }: { e: AuditEntry }) {
  if (!e.detail) return null;
  return (
    <details className="mt-1 text-[0.68rem] font-semibold text-white/50">
      <summary className="cursor-pointer select-none">Details</summary>
      <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-white/10 p-2 font-mono text-[0.64rem]">{JSON.stringify(JSON.parse(e.detail), null, 2)}</pre>
    </details>
  );
}

export default async function CooAuditLogPage({ searchParams }: PageProps<"/coo/audit-log">) {
  const v = await requireRole("coo");
  assertCan(v, "governance");
  const sp = await searchParams;
  const filter = (filters.find((f) => f.id === sp.filter)?.id ?? "all") as AuditFilter;
  const page = Math.max(1, Number(sp.page) || 1);
  const { rows, total } = await listAudit(filter, PER_PAGE, (page - 1) * PER_PAGE);
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const href = (f: AuditFilter, p = 1) => `/coo/audit-log?filter=${f}${p > 1 ? `&page=${p}` : ""}`;

  return (
    <div className="bz-stagger flex flex-col gap-4 fit:h-full fit:min-h-0">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[24px] bg-[var(--bz-night-2)] px-4 py-3.5 sm:px-5">
        <div>
          <h1 className="bz-display flex items-center gap-3 text-[1.6rem] font-semibold">
            <PageMark seed={3} />
            Audit Log
          </h1>
          <p className="text-[0.78rem] font-semibold text-white/45">Every question, tool call, report and decision, with the data it touched.</p>
        </div>
        <nav aria-label="Filter" className="bz-noscrollbar flex max-w-full gap-1.5 overflow-x-auto rounded-full bg-[var(--bz-night-2)] p-1 text-[0.75rem] font-extrabold">
          {filters.map((f) => (
            <Link
              key={f.id}
              href={href(f.id)}
              aria-current={f.id === filter ? "page" : undefined}
              className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 transition-colors ${f.id === filter ? "bg-white text-[var(--bz-ink)]" : "text-white/60 hover:text-white"}`}
            >
              {f.label}
            </Link>
          ))}
        </nav>
      </div>

      <div className="flex items-center gap-3 rounded-[22px] bg-[#e5bd2e]/10 px-4 py-3 text-[0.78rem] font-bold text-[#efd56e]">
        <Icon name="shield" className="h-5 w-5 shrink-0" />
        The AI cannot change salaries, issue warnings or end employment. Other changes only happen after a manager approves them, and each step is recorded here.
      </div>

      <div className="hidden min-h-0 overflow-y-auto rounded-[22px] bg-[var(--bz-night-2)] px-5 py-1 md:block">
        <table className="w-full table-fixed text-left">
          <colgroup>
            <col className="w-[14%]" />
            <col className="w-[15%]" />
            <col />
            <col className="w-[18%]" />
            <col className="w-[15%]" />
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
            {rows.map((e) => (
              <tr key={e.id} className="align-top [&>td]:border-t [&>td]:border-white/[0.06]">
                <td className="py-3 pr-3 text-white/60">{when(e.at)}</td>
                <td className="py-3 pr-3">
                  <Actor e={e} />
                </td>
                <td className="py-3 pr-3">
                  <p className="break-words">{e.action}</p>
                  <Detail e={e} />
                </td>
                <td className="truncate py-3 pr-3 text-white/60" title={e.data_scopes}>
                  {e.data_scopes || "–"}
                </td>
                <td className="py-3">
                  <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[0.66rem] ${outcomeStyle[e.outcome]?.cls ?? ""}`}>{outcomeStyle[e.outcome]?.label ?? e.outcome}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="space-y-2.5 md:hidden">
        {rows.map((e) => (
          <li key={e.id} className="rounded-2xl bg-[var(--bz-night-2)] p-3.5 text-[0.8rem] font-bold">
            <div className="flex items-center justify-between gap-2">
              <Actor e={e} />
              <span className="text-[0.72rem] text-white/50">{when(e.at)}</span>
            </div>
            <p className="mt-2">{e.action}</p>
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-[0.72rem] text-white/50">{e.data_scopes || "–"}</span>
              <span className={`rounded-full px-2.5 py-1 text-[0.66rem] ${outcomeStyle[e.outcome]?.cls ?? ""}`}>{outcomeStyle[e.outcome]?.label ?? e.outcome}</span>
            </div>
          </li>
        ))}
      </ul>

      <footer className="mt-auto flex flex-wrap items-center justify-between gap-2 text-[0.75rem] font-bold text-white/50">
        <span>
          {total} entries · page {page} of {pages}
        </span>
        <div className="flex items-center gap-1.5">
          {page > 1 ? (
            <Link href={href(filter, page - 1)} className="rounded-full bg-[var(--bz-night-2)] px-3 py-1.5 text-white">
              Newer
            </Link>
          ) : null}
          {page < pages ? (
            <Link href={href(filter, page + 1)} className="rounded-full bg-[var(--bz-night-2)] px-3 py-1.5 text-white">
              Older
            </Link>
          ) : null}
          <a href="/coo/audit-log/export" className="flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[var(--bz-ink)]">
            <Icon name="download" className="h-4 w-4" /> Export CSV
          </a>
        </div>
      </footer>
    </div>
  );
}
