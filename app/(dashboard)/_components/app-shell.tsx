import Image from "next/image";
import Link from "next/link";
import { AvatarChip, type Person } from "./avatar";
import { Icon } from "./icon";
import { MobileNav, SideNav, type NavItem } from "./side-nav";

export type RecentItem = { title: string; meta: string; href: string };

type ShellProps = {
  /** "coo" or "crew": picks page-level colour remaps in dashboard.css */
  variant: "coo" | "crew";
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
  children: React.ReactNode;
};

/**
 * Shared shell: a white glass app window on a soft logo-coloured wash.
 * Sidebar (menu + recent list) on the left, search top bar, then the page.
 * On lg+ it fills the viewport; below lg the menu becomes chips.
 */
export function AppShell({ variant, roleLabel, home, nav, user, recentTitle, recent, recentCta, action, searchPlaceholder, children }: ShellProps) {
  return (
    <div className={`bz-${variant} bz-wash flex w-full p-2.5 text-[var(--bz-ink)] sm:p-4 lg:h-dvh lg:p-5`}>
      <div className="bz-window flex w-full min-w-0 rounded-[30px] lg:min-h-0 lg:rounded-[36px]">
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
                <li key={r.title}>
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
        <div className="flex min-w-0 flex-1 flex-col lg:min-h-0">
          <header className="flex flex-col gap-3 px-4 pt-4 lg:px-6 lg:pt-5">
            <div className="flex items-center gap-2.5">
              <Link href={home} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white shadow-sm lg:hidden">
                <Image src="/logo-full.png" alt="The Buzz Crew" width={441} height={463} className="h-7 w-auto" />
              </Link>
              <label className="bz-pane hidden h-11 min-w-0 flex-1 items-center gap-2.5 rounded-full px-4 text-[#1b1d45]/45 sm:flex sm:max-w-[420px]">
                <Icon name="search" className="h-4 w-4 shrink-0" />
                <span className="sr-only">Search</span>
                <input
                  type="search"
                  placeholder={searchPlaceholder}
                  className="min-w-0 flex-1 bg-transparent text-[0.82rem] font-semibold text-[#1b1d45] outline-none placeholder:text-[#1b1d45]/45"
                />
                <kbd className="rounded-md bg-[#1b1d45]/[0.06] px-1.5 py-0.5 font-sans text-[0.66rem] font-bold">⌘K</kbd>
              </label>

              <div className="ml-auto flex items-center gap-2 sm:gap-2.5">
                {action}
                <button type="button" aria-label="Notifications" className="bz-pane relative grid h-11 w-11 place-items-center rounded-full">
                  <Icon name="bell" className="h-[18px] w-[18px]" />
                  <span className="bz-ping absolute right-3 top-3 h-2 w-2 rounded-full bg-[#e5bd2e]" />
                  <span className="absolute right-3 top-3 h-2 w-2 rounded-full bg-[#e5bd2e] ring-2 ring-white" />
                </button>
                <button type="button" aria-label={`${user.name}, profile`} className="rounded-full">
                  <AvatarChip person={user} size="h-11 w-11" ring="ring-2 ring-white" />
                </button>
              </div>
            </div>
            <MobileNav items={nav} home={home} />
          </header>

          <div className="min-w-0 flex-1 px-4 pb-4 pt-4 lg:min-h-0 lg:px-6 lg:pb-6">{children}</div>
        </div>
      </div>
    </div>
  );
}
