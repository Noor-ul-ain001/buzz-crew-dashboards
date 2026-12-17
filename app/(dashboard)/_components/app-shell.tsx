import Image from "next/image";
import Link from "next/link";
import { AvatarChip, type Person } from "./avatar";
import { Icon } from "./icon";
import type { AppNotification } from "@/lib/erp/notify";
import type { Area } from "../report-actions";
import { NotificationsBell, type Notification } from "./notifications";
import { SearchCommand, type SearchItem } from "./search-command";
import { MobileNav, SideNav, type NavItem } from "./side-nav";

export type RecentItem = { title: string; meta: string; href: string };

type ShellProps = {
  /** "coo" or "crew": picks page-level colour remaps in dashboard.css */
  variant: "coo" | "crew";
  /** which dashboard this is, for the live notification bell */
  area: Area;
  /** the viewer's saved notifications when the page loaded; the bell polls for more */
  liveNotifications: AppNotification[];
  roleLabel: string;
  home: string;
  nav: NavItem[];
  user: Person;
  /** short list under the menu, like recent chats */
  recentTitle: string;
  recent: RecentItem[];
  recentCta: { label: string; href: string };
  /** main call to action in the top bar */
  action: React.ReactNode;
  searchPlaceholder: string;
  /** people, projects, tasks... the search can find (see lib/erp/search.ts) */
  searchRecords?: SearchItem[];
  /** optional control after the avatar, e.g. a sign-out button */
  profileAction?: React.ReactNode;
  children: React.ReactNode;
};

/**
 * Shared shell: a white glass app window on a soft logo-coloured wash.
 * Sidebar (menu + recent list) on the left, search top bar, then the page.
 * On lg+ it fills the viewport; below lg the menu becomes chips.
 */
export function AppShell({ variant, area, liveNotifications, roleLabel, home, nav, user, recentTitle, recent, recentCta, action, searchPlaceholder, searchRecords = [], profileAction, children }: ShellProps) {
  const assistantHref = nav.find((n) => n.icon === "sparkles")?.href;

  const searchItems: SearchItem[] = [
    ...nav.map((n) => ({ label: n.label, sub: n.href, href: n.href, icon: n.icon })),
    ...recent.map((r) => ({ label: r.title, sub: r.meta, href: r.href })),
    ...searchRecords.map((r) => ({ ...r, record: true })),
    ...(assistantHref ? [{ label: "Ask Buzz AI", sub: "Answer from your records", href: assistantHref, icon: "sparkles" as const }] : []),
  ];

  // Built from live counts: every menu item with a badge becomes a notification.
  const notifications: Notification[] = nav
    .filter((n) => n.badge && n.href !== home)
    .map((n) => ({ id: n.href, icon: n.icon, title: n.notice ?? `${n.badge} in ${n.label}`, meta: n.label, href: n.href, unread: true }));


  return (
    <div className={`bz-${variant} bz-wash flex w-full p-2.5 text-[var(--bz-ink)] sm:p-4 fit:h-dvh lg:p-5`}>
      <div className="bz-window flex w-full min-w-0 rounded-[30px] fit:min-h-0 lg:rounded-[36px]">
        {/* sidebar */}
        <aside className="bz-hairline hidden w-[78px] shrink-0 flex-col border-r p-3 lg:flex xl:w-[248px] xl:p-4">
          <Link href={home} className="flex items-center justify-center gap-3 py-1 xl:justify-start xl:px-1">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white shadow-sm ring-1 ring-black/[0.04]">
              <Image src="/logo-full.png" alt="" width={441} height={463} className="h-8 w-auto" />
            </span>
            <span className="hidden min-w-0 leading-none xl:block">
              <span className="bz-display block text-[1.2rem] font-semibold">Buzz Crew</span>
              <span className="mt-1 block text-[0.62rem] font-extrabold uppercase tracking-[0.14em] text-[var(--bz-plum)]">{roleLabel}</span>
            </span>
          </Link>

          <nav aria-label="Main" className="mt-6">
            <SideNav items={nav} home={home} />
          </nav>

          <div className="bz-hairline bz-h830 mt-5 hidden min-h-0 flex-1 flex-col overflow-hidden border-t pt-4 xl:flex">
            <p className="flex items-center justify-between px-2 text-[0.72rem] font-extrabold text-[#1b1d45]/55">
              {recentTitle}
              <Icon name="sparkles" className="h-3.5 w-3.5 text-[var(--bz-gold)]" />
            </p>
            <ul className="mt-2 min-h-0 space-y-0.5 overflow-hidden">
              {recent.map((r) => (
                <li key={`${r.href}-${r.title}`}>
                  <Link href={r.href} className="block rounded-xl px-2 py-1.5 transition-colors hover:bg-white/80">
                    <span className="block truncate text-[0.78rem] font-bold">{r.title}</span>
                    <span className="block text-[0.66rem] font-semibold text-[#1b1d45]/45">{r.meta}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <Link
            href={recentCta.href}
            className="bz-pane mt-auto flex h-11 items-center justify-center gap-2 rounded-2xl text-[0.78rem] font-extrabold transition-colors hover:text-[var(--bz-violet)] xl:justify-between xl:px-4"
          >
            <span className="hidden xl:inline">{recentCta.label}</span>
            <Icon name="arrowRight" className="h-4 w-4" />
          </Link>
        </aside>

        {/* top bar + page */}
        <div className="flex min-w-0 flex-1 flex-col fit:min-h-0">
          <header className="flex flex-col gap-3 px-4 pt-4 lg:px-6 lg:pt-5">
            <div className="flex items-center gap-2.5">
              <Link href={home} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white shadow-sm lg:hidden">
                <Image src="/logo-full.png" alt="The Buzz Crew" width={441} height={463} className="h-7 w-auto" />
              </Link>
              <SearchCommand placeholder={searchPlaceholder} askHref={assistantHref} items={searchItems} />

              <div className="ml-auto flex items-center gap-2 sm:gap-2.5">
                {action}
                <NotificationsBell items={notifications} area={area} initial={liveNotifications} />
                <button type="button" aria-label={`${user.name}, profile`} className="rounded-full">
                  <AvatarChip person={user} size="h-11 w-11" ring="ring-2 ring-white" />
                </button>
                {profileAction}
              </div>
            </div>
            <MobileNav items={nav} home={home} />
          </header>

          <div className="min-w-0 flex-1 px-4 pb-4 pt-4 fit:min-h-0 lg:px-6 lg:pb-6">{children}</div>
        </div>
      </div>
    </div>
  );
}
