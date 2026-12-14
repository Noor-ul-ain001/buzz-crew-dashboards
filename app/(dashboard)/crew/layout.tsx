import Link from "next/link";
import { AppShell } from "../_components/app-shell";
import { people } from "../_components/people";
import type { NavItem } from "../_components/side-nav";

const nav: NavItem[] = [
  { href: "/crew", icon: "home", label: "My Desk" },
  { href: "/crew/tasks", icon: "tasks", label: "Tasks", badge: "8" },
  { href: "/crew/attendance", icon: "fingerprint", label: "Attendance" },
  { href: "/crew/assistant", icon: "chat", label: "Ask AI" },
  { href: "/crew/leave", icon: "calendar", label: "Leave" },
];

const recent = [
  { title: "Client Portal UI", meta: "Due today · 17:00", href: "/crew/tasks" },
  { title: "Q4 Sales Deck", meta: "Due 16 Dec", href: "/crew/tasks" },
  { title: "Brand Refresh", meta: "Due 17 Dec", href: "/crew/tasks" },
  { title: "Payroll Export", meta: "Due 18 Dec", href: "/crew/tasks" },
  { title: "Onboarding Docs", meta: "Due 19 Dec", href: "/crew/tasks" },
];

/** Employee shell: only the employee's own areas. */
export default function CrewLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell
      variant="crew"
      roleLabel="Employee"
      home="/crew"
      nav={nav}
      user={people.ayesha}
      recentTitle="Due soon"
      recent={recent}
      recentCta={{ label: "View all tasks", href: "/crew/tasks" }}
      searchPlaceholder="Search your tasks"
      action={
        <Link
          href="/crew/attendance"
          className="bz-pane hidden h-11 items-center gap-2 whitespace-nowrap rounded-full px-4 text-[0.78rem] font-extrabold sm:flex"
        >
          <span className="h-2 w-2 rounded-full bg-[#3f97ab] shadow-[0_0_0_3px_rgb(63_151_171/0.2)]" />
          Checked in · 09:02
        </Link>
      }
    >
      {children}
    </AppShell>
  );
}
