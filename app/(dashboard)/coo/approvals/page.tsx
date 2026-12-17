import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth/viewer";
import { listApprovals, type Approval } from "@/lib/erp/approvals";
import { fmtShort, today } from "@/lib/erp/dates";
import { smartAlerts, type Alert } from "@/lib/erp/intelligence";
import { pendingPayments, unusualAttendance } from "@/lib/erp/queries";
import { db } from "@/lib/erp/db";
import { PageMark } from "../../_components/low-poly";
import { Icon, type IconName } from "../../_components/icon";
import { AlertsTable, type TableRow } from "../_components/alerts-table";
import { pkr, toPerson } from "../_components/erp-ui";

export const metadata: Metadata = {
  title: "Alerts & Approvals · The Buzz Crew",
};

const tabs = [
  { id: "all", label: "All" },
  { id: "approvals", label: "Approvals" },
  { id: "tasks", label: "Tasks" },
  { id: "attendance", label: "Attendance" },
  { id: "payments", label: "Payments" },
  { id: "workflows", label: "Workflows" },
  { id: "blockers", label: "Blockers" },
  { id: "decided", label: "Decided" },
] as const;
type Tab = (typeof tabs)[number]["id"];
const PER_PAGE = 8;

function approvalRow(a: Approval): TableRow {
  return {
    key: `a-${a.id}`,
    approvalId: a.id,
    event: a.title,
    detail: a.rationale,
    kind: a.source === "ai" ? "AI recommendation" : "Rule recommendation",
    from: a.subject ? toPerson(a.subject.name, a.subject.avatar) : undefined,
    fromLabel: a.department ?? undefined,
    to: a.target ? toPerson(a.target.name, a.target.avatar) : undefined,
    dept: a.department ?? "Company",
    status: a.status === "pending" ? "approval" : a.status,
    sensitive: a.sensitive,
    result: a.status === "pending" ? null : `${a.decided_by ?? "Manager"}: ${a.execution_result ?? "declined"}`,
    date: fmtShort((a.decided_at ?? a.created_at).slice(0, 10)),
  };
}

const catStatus = { overdue: "overdue", attendance: "attendance", payment: "payment", workflow: "workflow", blocker: "blocker" } as const;

function alertRow(a: Alert): TableRow {
  const p = a.people[0];
  return {
    key: a.key,
    event: a.title,
    detail: a.detail,
    kind: "Smart alert",
    severity: a.severity,
    from: p ? toPerson(p.name, p.avatar) : undefined,
    fromLabel: a.client ?? a.department,
    dept: a.department,
    status: catStatus[a.category],
    date: fmtShort(a.date),
  };
}

export default async function CooApprovalsPage({ searchParams }: PageProps<"/coo/approvals">) {
  const v = await requireRole("coo");
  const sp = await searchParams;
  const tab = (tabs.find((t) => t.id === sp.tab)?.id ?? "all") as Tab;
  const page = Math.max(1, Number(sp.page) || 1);

  const pending = await listApprovals(v, { status: "pending" });
  const alerts = await smartAlerts(v);
  const overdueTasks = (await db().prepare("SELECT COUNT(*) AS n FROM tasks WHERE status != 'done' AND due_date < ?").get(today()) as { n: number }).n;
  const teams = new Set(alerts.filter((a) => a.category === "overdue").map((a) => a.department)).size;
  const attendanceFlags = (await unusualAttendance(v)).length;
  const payments = await pendingPayments(v);

  let rows: TableRow[];
  switch (tab) {
    case "approvals":
      rows = pending.map(approvalRow);
      break;
    case "decided":
      rows = (await listApprovals(v, { status: "decided", limit: 200 })).map(approvalRow);
      break;
    case "tasks":
      rows = alerts.filter((a) => a.category === "overdue").map(alertRow);
      break;
    case "attendance":
      rows = alerts.filter((a) => a.category === "attendance").map(alertRow);
      break;
    case "payments":
      rows = alerts.filter((a) => a.category === "payment").map(alertRow);
      break;
    case "workflows":
      rows = alerts.filter((a) => a.category === "workflow").map(alertRow);
      break;
    case "blockers":
      rows = alerts.filter((a) => a.category === "blocker").map(alertRow);
      break;
    default:
      rows = [...pending.map(approvalRow), ...alerts.map(alertRow)];
  }
  const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
  const current = Math.min(page, pages);
  const shown = rows.slice((current - 1) * PER_PAGE, current * PER_PAGE);
  const href = (t: Tab, p = 1) => `/coo/approvals?tab=${t}${p > 1 ? `&page=${p}` : ""}`;

  const summary: { label: string; value: string; note: string; icon: IconName; tone: string; tab: Tab }[] = [
    { label: "Awaiting approval", value: String(pending.length), note: `${pending.filter((p) => p.source === "ai").length} from Buzz AI`, icon: "shield", tone: "bg-[#e5bd2e]/15 text-[#efd56e]", tab: "approvals" },
    { label: "Overdue tasks", value: String(overdueTasks), note: `${teams} team${teams === 1 ? "" : "s"} flagged`, icon: "tasks", tone: "bg-[#f08a8a]/15 text-[#f5a3a3]", tab: "tasks" },
    { label: "Attendance flags", value: String(attendanceFlags), note: "unusual patterns", icon: "fingerprint", tone: "bg-[#3f97ab]/15 text-[#86c9d4]", tab: "attendance" },
    { label: "Pending payments", value: pkr(payments.total_outstanding), note: `${payments.invoices.filter((i) => i.days_overdue > 0).length} overdue`, icon: "wallet", tone: "bg-[#c8acdf]/15 text-[#e2c6de]", tab: "payments" },
  ];

  return (
    <div className="bz-stagger flex flex-col gap-4 fit:h-full fit:min-h-0">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[24px] bg-[var(--bz-night-2)] px-4 py-3.5 sm:px-5">
        <div>
          <h1 className="bz-display flex items-center gap-3 text-[1.6rem] font-semibold">
            <PageMark seed={1} />
            Alerts &amp; Approvals
          </h1>
          <p className="text-[0.78rem] font-semibold text-white/45">AI can flag and recommend. Decisions stay with you.</p>
        </div>
        <nav aria-label="Filter" className="bz-noscrollbar flex max-w-full gap-1.5 overflow-x-auto rounded-full bg-[var(--bz-night-2)] p-1 text-[0.75rem] font-extrabold">
          {tabs.map((t) => (
            <Link
              key={t.id}
              href={href(t.id)}
              aria-current={t.id === tab ? "page" : undefined}
              className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 transition-colors ${t.id === tab ? "bg-white text-[var(--bz-ink)]" : "text-white/60 hover:text-white"}`}
            >
              {t.label}
            </Link>
          ))}
        </nav>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {summary.map((s) => (
          <Link key={s.label} href={href(s.tab)} className="flex flex-col items-start gap-2 rounded-[22px] bg-[var(--bz-night-2)] p-3.5 transition-transform hover:-translate-y-0.5 sm:flex-row sm:items-center sm:gap-3 sm:p-4">
            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl sm:h-11 sm:w-11 sm:rounded-2xl ${s.tone}`}>
              <Icon name={s.icon} className="h-5 w-5" />
            </span>
            <div className="w-full min-w-0 leading-tight">
              <p className="bz-display truncate text-[1.35rem] font-semibold">{s.value}</p>
              <p className="truncate text-[0.72rem] font-bold text-white/55">
                {s.label} · {s.note}
              </p>
            </div>
          </Link>
        ))}
      </div>

      <div className="min-h-0 fit:overflow-y-auto">
        <AlertsTable rows={shown} />
      </div>

      <footer className="mt-auto flex items-center justify-between text-[0.75rem] font-bold text-white/50">
        <span>
          Page {current} of {pages} · {rows.length} item{rows.length === 1 ? "" : "s"}
        </span>
        <div className="flex items-center gap-1.5">
          {current > 1 ? (
            <Link href={href(tab, current - 1)} aria-label="Previous page" className="grid h-8 w-8 place-items-center rounded-full bg-[var(--bz-night-2)] text-white">
              <Icon name="arrowRight" className="h-4 w-4 rotate-180" />
            </Link>
          ) : (
            <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-full bg-[var(--bz-night-2)] text-white/40">
              <Icon name="arrowRight" className="h-4 w-4 rotate-180" />
            </span>
          )}
          {Array.from({ length: pages }, (_, i) => i + 1)
            .filter((p) => Math.abs(p - current) <= 2)
            .map((p) => (
              <Link
                key={p}
                href={href(tab, p)}
                aria-current={p === current ? "page" : undefined}
                className={`grid h-8 w-8 place-items-center rounded-full ${p === current ? "bg-white text-[var(--bz-ink)]" : "bg-[var(--bz-night-2)] text-white/70 hover:text-white"}`}
              >
                {p}
              </Link>
            ))}
          {current < pages ? (
            <Link href={href(tab, current + 1)} aria-label="Next page" className="grid h-8 w-8 place-items-center rounded-full bg-[var(--bz-night-2)] text-white">
              <Icon name="arrowRight" className="h-4 w-4" />
            </Link>
          ) : (
            <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-full bg-[var(--bz-night-2)] text-white/40">
              <Icon name="arrowRight" className="h-4 w-4" />
            </span>
          )}
        </div>
      </footer>
    </div>
  );
}
