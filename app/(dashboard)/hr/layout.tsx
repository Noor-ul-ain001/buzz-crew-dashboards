import Link from "next/link";
import { Suspense } from "react";
import { signOut } from "@/lib/auth/actions";
import { pendingAccessCount } from "@/lib/auth/accounts";
import { pendingLeaveCount } from "@/lib/erp/leave";
import { requireRole } from "@/lib/auth/viewer";
import { searchRecords } from "@/lib/erp/search";
import { db } from "@/lib/erp/db";
import { today } from "@/lib/erp/dates";
import { listWork, workSummary } from "@/lib/erp/work";
import { unreadTotal } from "@/lib/erp/chat";
import { myNotifications } from "@/lib/erp/notify";
import { unacknowledgedReports } from "@/lib/erp/updates";
import { AppShell } from "../_components/app-shell";
import { Icon } from "../_components/icon";
import { LiveRefresh } from "../_components/live-refresh";
import type { NavItem } from "../_components/side-nav";
import { toPerson } from "../coo/_components/erp-ui";
import { toAssignedTask } from "./_components/hr-data";

/** HR shell: assigning and tracking employee tasks and attendance. */
export default function HrLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="bz-wash grid min-h-dvh w-full place-items-center text-[0.85rem] font-bold text-[#1b1d45]/50">Loading your workspace…</div>}>
      <HrShell>{children}</HrShell>
    </Suspense>
  );
}

async function HrShell({ children }: { children: React.ReactNode }) {
  const v = await requireRole("hr");
  const me = await db().prepare("SELECT name, job_title, avatar FROM employees WHERE id = ?").get(v.employeeId) as { name: string; job_title: string; avatar: string };
  const sum = await workSummary(v);
  const t = today();

  const pendingAccess = await pendingAccessCount();
  const pendingLeave = await pendingLeaveCount();
  const unread = await unreadTotal(v);
  const newReports = await unacknowledgedReports(v);
  const nav: NavItem[] = [
    { href: "/hr", icon: "home", label: "HR Desk" },
    { href: "/hr/assign", icon: "plus", label: "Assign Tasks" },
    { href: "/hr/projects", icon: "briefcase", label: "Projects" },
    { href: "/hr/tasks", icon: "tasks", label: "Task Status", badge: sum.due_today ? String(sum.due_today) : undefined, notice: `${sum.due_today} task${sum.due_today === 1 ? "" : "s"} due today` },
    { href: "/hr/reports", icon: "report", label: "Employee reports", badge: newReports ? String(newReports) : undefined, notice: `${newReports} report${newReports === 1 ? "" : "s"} to review` },
    { href: "/hr/attendance", icon: "fingerprint", label: "Attendance" },
    { href: "/hr/leave", icon: "calendar", label: "Leave", badge: pendingLeave ? String(pendingLeave) : undefined, notice: `${pendingLeave} leave request${pendingLeave === 1 ? "" : "s"} to review` },
    { href: "/hr/people", icon: "users", label: "People" },
    { href: "/hr/roster", icon: "sliders", label: "Team roster" },
    { href: "/hr/access", icon: "shield", label: "Access", badge: pendingAccess ? String(pendingAccess) : undefined, notice: `${pendingAccess} access request${pendingAccess === 1 ? "" : "s"} waiting` },
    { href: "/hr/messages", icon: "chat", label: "Messages", badge: unread ? String(unread) : undefined, notice: `${unread} unread message${unread === 1 ? "" : "s"}` },
    { href: "/hr/assistant", icon: "sparkles", label: "Ask AI" },
  ];

  /** Recent = open tasks closest to their due date; each deep-links into a filtered board. */
  const recent = (await listWork(v, { limit: 60 }))
    .filter((x) => x.status !== "done")
    .slice(0, 5)
    .map((x) => toAssignedTask(x, t))
    .map((x) => ({
      title: x.title,
      meta: `${x.assignee.name} · ${x.dueToday ? "due today" : x.due}`,
      href: `/hr/tasks?q=${encodeURIComponent(x.title)}`,
    }));

  return (
    <AppShell
      variant="crew"
      area="hr"
      liveNotifications={await myNotifications(v)}
      roleLabel="HR workspace"
      home="/hr"
      nav={nav}
      user={toPerson(me.name, me.avatar, me.job_title)}
      recentTitle="Due soon"
      recent={recent}
      recentCta={{ label: "View all tasks", href: "/hr/tasks" }}
      searchRecords={await searchRecords(v)}
      searchPlaceholder="Search people, projects, tasks"
      action={
        <Link
          href="/hr/assign"
          className="bz-glow-btn hidden h-11 items-center gap-2 whitespace-nowrap rounded-full px-4 text-[0.78rem] font-extrabold text-white sm:flex"
        >
          <Icon name="plus" className="h-4 w-4" strokeWidth={2.4} />
          Assign task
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
      <LiveRefresh />
      {children}
    </AppShell>
  );
}
