import { Suspense } from "react";
import { signOut } from "@/lib/auth/actions";
import { requireRole } from "@/lib/auth/viewer";
import { searchRecords } from "@/lib/erp/search";
import { db } from "@/lib/erp/db";
import { today } from "@/lib/erp/dates";
import { listWork, myToday } from "@/lib/erp/work";
import { unreadTotal } from "@/lib/erp/chat";
import { myNotifications } from "@/lib/erp/notify";
import { isSalesPerson } from "@/lib/erp/business";
import { AppShell } from "../_components/app-shell";
import { CheckPill } from "../_components/check-pill";
import { toCheckState } from "../_components/check-status";
import { Icon } from "../_components/icon";
import type { NavItem } from "../_components/side-nav";
import { toPerson } from "../coo/_components/erp-ui";
import { toAssignedTask } from "../hr/_components/hr-data";

/** Employee shell: only the employee's own areas. */
export default function CrewLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="bz-wash grid min-h-dvh w-full place-items-center text-[0.85rem] font-bold text-[#1b1d45]/50">Loading your desk…</div>}>
      <CrewShell>{children}</CrewShell>
    </Suspense>
  );
}

async function CrewShell({ children }: { children: React.ReactNode }) {
  const v = await requireRole("employee");
  const me = await db().prepare("SELECT name, job_title, avatar FROM employees WHERE id = ?").get(v.employeeId) as { name: string; job_title: string; avatar: string };
  const t = today();
  const open = (await listWork(v))
    .filter((x) => x.status !== "done")
    .map((x) => toAssignedTask(x, t));

  const unread = await unreadTotal(v);
  const nav: NavItem[] = [
    { href: "/crew", icon: "home", label: "My Desk" },
    { href: "/crew/tasks", icon: "tasks", label: "Tasks", badge: open.length ? String(open.length) : undefined, notice: `${open.length} open task${open.length === 1 ? "" : "s"}` },
    ...(await isSalesPerson(v.employeeId) ? [{ href: "/crew/leads", icon: "briefcase", label: "My leads" } satisfies NavItem] : []),
    { href: "/crew/reports", icon: "report", label: "Report" },
    { href: "/crew/messages", icon: "chat", label: "Messages", badge: unread ? String(unread) : undefined, notice: `${unread} unread message${unread === 1 ? "" : "s"}` },
    { href: "/crew/attendance", icon: "fingerprint", label: "Attendance" },
    { href: "/crew/assistant", icon: "sparkles", label: "Ask AI" },
    { href: "/crew/leave", icon: "calendar", label: "Leave" },
  ];

  const recent = open.slice(0, 5).map((x) => ({
    title: x.title,
    meta: x.dueToday ? "Due today" : x.overdue ? x.due : `Due ${x.due}`,
    href: "/crew/tasks",
  }));

  return (
    <AppShell
      variant="crew"
      area="crew"
      liveNotifications={await myNotifications(v)}
      roleLabel="Employee"
      home="/crew"
      nav={nav}
      user={toPerson(me.name, me.avatar, me.job_title)}
      recentTitle="Due soon"
      recent={recent.length ? recent : [{ title: "No open tasks", meta: "You're all caught up", href: "/crew/tasks" }]}
      recentCta={{ label: "View all tasks", href: "/crew/tasks" }}
      searchRecords={await searchRecords(v)}
      searchPlaceholder="Search your tasks and leads"
      action={<CheckPill state={toCheckState(await myToday(v))} />}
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
