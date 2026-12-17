import Link from "next/link";
import { Suspense } from "react";
import { signOut } from "@/lib/auth/actions";
import { pendingAccessCount } from "@/lib/auth/accounts";
import { requireRole } from "@/lib/auth/viewer";
import { searchRecords } from "@/lib/erp/search";
import { listConversations } from "@/lib/ai/conversations";
import { db } from "@/lib/erp/db";
import { relativeDay } from "@/lib/erp/dates";
import { unreadTotal } from "@/lib/erp/chat";
import { myNotifications } from "@/lib/erp/notify";
import { unacknowledgedReports } from "@/lib/erp/updates";
import { pendingLeaveCount } from "@/lib/erp/leave";
import { AppShell } from "../_components/app-shell";
import { Icon } from "../_components/icon";
import type { NavItem } from "../_components/side-nav";
import { toPerson } from "./_components/erp-ui";

/** COO shell: company-wide navigation, live badges and recent questions. */
export default function CooLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="bz-coo bz-wash grid min-h-dvh w-full place-items-center text-[0.85rem] font-bold text-[#1b1d45]/50">Loading your workspace…</div>}>
      <CooShell>{children}</CooShell>
    </Suspense>
  );
}

async function CooShell({ children }: { children: React.ReactNode }) {
  const v = await requireRole("coo");
  const me = await db().prepare("SELECT name, job_title, avatar FROM employees WHERE id = ?").get(v.employeeId) as { name: string; job_title: string; avatar: string };
  const pending = (await db().prepare("SELECT COUNT(*) AS n FROM approvals WHERE status = 'pending'").get() as { n: number }).n;

  const pendingAccess = await pendingAccessCount();
  const unread = await unreadTotal(v);
  const newReports = await unacknowledgedReports(v);
  const pendingLeave = await pendingLeaveCount();
  const nav: NavItem[] = [
    { href: "/coo", icon: "home", label: "Overview" },
    { href: "/coo/team", icon: "users", label: "Team today" },
    { href: "/coo/updates", icon: "tasks", label: "Employee reports", badge: newReports ? String(newReports) : undefined, notice: `${newReports} employee report${newReports === 1 ? "" : "s"} to review` },
    { href: "/coo/leave", icon: "calendar", label: "Leave", badge: pendingLeave ? String(pendingLeave) : undefined, notice: `${pendingLeave} leave request${pendingLeave === 1 ? "" : "s"} to review` },
    { href: "/coo/messages", icon: "chat", label: "Messages", badge: unread ? String(unread) : undefined, notice: `${unread} unread message${unread === 1 ? "" : "s"}` },
    { href: "/coo/business", icon: "wallet", label: "Business data" },
    { href: "/coo/assistant", icon: "sparkles", label: "AI Assistant" },
    { href: "/coo/approvals", icon: "shield", label: "Alerts & Approvals", badge: pending ? String(pending) : undefined, notice: `${pending} approval${pending === 1 ? "" : "s"} waiting` },
    { href: "/coo/reports", icon: "report", label: "Reports" },
    { href: "/coo/access", icon: "lock", label: "Access", badge: pendingAccess ? String(pendingAccess) : undefined, notice: `${pendingAccess} access request${pendingAccess === 1 ? "" : "s"} waiting` },
    { href: "/coo/audit-log", icon: "log", label: "Audit log" },
  ];

  const recent = (await listConversations(v, 6)).map((c) => ({ title: c.title, meta: relativeDay(c.updated_at), href: `/coo/assistant?c=${c.id}` }));

  return (
    <AppShell
      variant="coo"
      area="coo"
      liveNotifications={await myNotifications(v)}
      roleLabel="COO workspace"
      home="/coo"
      nav={nav}
      user={toPerson(me.name, me.avatar, me.job_title)}
      recentTitle="Recent questions"
      recent={recent.length ? recent : [{ title: "Ask your first question", meta: "Buzz AI", href: "/coo/assistant" }]}
      recentCta={{ label: "Ask Buzz AI", href: "/coo/assistant" }}
      searchRecords={await searchRecords(v)}
      searchPlaceholder="Search people, projects, invoices"
      action={
        <Link href="/coo/reports" aria-label="New report" className="bz-pane flex h-11 items-center gap-2 rounded-full px-3.5 text-[0.8rem] font-extrabold sm:px-4">
          <Icon name="plus" className="h-4 w-4" />
          <span className="hidden sm:inline">New Report</span>
        </Link>
      }
      profileAction={
        <form action={signOut}>
          <button type="submit" title="Sign out" aria-label="Sign out" className="bz-pane grid h-11 w-11 place-items-center rounded-full">
            <Icon name="arrowRight" className="h-[18px] w-[18px]" />
          </button>
        </form>
      }
    >
      {children}
    </AppShell>
  );
}
