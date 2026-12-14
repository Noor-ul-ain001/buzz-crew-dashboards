import { AppShell } from "../_components/app-shell";
import { Icon } from "../_components/icon";
import { people } from "../_components/people";
import type { NavItem } from "../_components/side-nav";

const nav: NavItem[] = [
  { href: "/coo", icon: "home", label: "Overview" },
  { href: "/coo/assistant", icon: "sparkles", label: "AI Assistant" },
  { href: "/coo/approvals", icon: "shield", label: "Alerts & Approvals", badge: "2" },
  { href: "/coo/reports", icon: "report", label: "Reports" },
  { href: "/coo/audit-log", icon: "log", label: "Audit log" },
];

const recent = [
  { title: "Which projects are delayed?", meta: "Today", href: "/coo/assistant" },
  { title: "Pending tasks by employee", meta: "Today", href: "/coo/assistant" },
  { title: "Meetings booked this week", meta: "Yesterday", href: "/coo/assistant" },
  { title: "Unpaid invoices over 30 days", meta: "Yesterday", href: "/coo/assistant" },
  { title: "Late check-ins in Ops", meta: "2 days ago", href: "/coo/assistant" },
];

/** COO shell: company-wide navigation. */
export default function CooLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell
      variant="coo"
      roleLabel="COO workspace"
      home="/coo"
      nav={nav}
      user={people.sara}
      recentTitle="Recent questions"
      recent={recent}
      recentCta={{ label: "View all questions", href: "/coo/assistant" }}
      searchPlaceholder="Search people, projects, invoices"
      action={
        <button
          type="button"
          aria-label="New report"
          className="bz-pane flex h-11 items-center gap-2 rounded-full px-3.5 text-[0.8rem] font-extrabold sm:px-4"
        >
          <Icon name="plus" className="h-4 w-4" />
          <span className="hidden sm:inline">New Report</span>
        </button>
      }
    >
      {children}
    </AppShell>
  );
}
