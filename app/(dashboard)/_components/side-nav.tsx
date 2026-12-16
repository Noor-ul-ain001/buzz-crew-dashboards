"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./icon";

export type NavItem = {
  href: string;
  icon: IconName;
  label: string;
  badge?: string;
  /** shown in the notifications bell while there is a badge, e.g. "3 unread messages" */
  notice?: string;
};

function useActive(home: string) {
  const pathname = usePathname();
  return (href: string) => (href === home ? pathname === href : pathname.startsWith(href));
}

/** Sidebar links. Icons only between lg and xl, icon + label from xl. */
export function SideNav({ items, home }: { items: NavItem[]; home: string }) {
  const isActive = useActive(home);
  return (
    <ul className="flex flex-col gap-1">
      {items.map((n) => {
        const active = isActive(n.href);
        return (
          <li key={n.href}>
            <Link
              href={n.href}
              aria-current={active ? "page" : undefined}
              title={n.label}
              className={`relative flex h-11 items-center justify-center gap-3 rounded-2xl px-3 text-[0.84rem] font-bold transition-colors xl:justify-start ${
                active ? "bz-glow text-[var(--bz-violet)]" : "text-[#1b1d45]/65 hover:bg-white/70 hover:text-[#1b1d45]"
              }`}
            >
              <Icon name={n.icon} className="h-[19px] w-[19px] shrink-0" />
              <span className="hidden flex-1 truncate xl:inline">{n.label}</span>
              {n.badge ? (
                <>
                  <span className="hidden min-w-5 rounded-full bg-[#e5bd2e] px-1.5 text-center text-[0.65rem] font-extrabold leading-5 text-[#1b1d45] xl:inline">
                    {n.badge}
                  </span>
                  <span aria-hidden="true" className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#e5bd2e] xl:hidden" />
                </>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Phones and tablets: the same links as a row of chips under the top bar. */
export function MobileNav({ items, home }: { items: NavItem[]; home: string }) {
  const isActive = useActive(home);
  return (
    <nav aria-label="Main" className="bz-noscrollbar -mx-4 overflow-x-auto px-4 pb-1 lg:hidden">
      <ul className="flex w-max gap-2">
        {items.map((n) => {
          const active = isActive(n.href);
          return (
            <li key={n.href}>
              <Link
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={`flex h-10 items-center gap-2 rounded-full px-4 text-[0.8rem] font-bold transition-colors ${
                  active ? "bz-glow text-[var(--bz-violet)]" : "bz-pane text-[#1b1d45]/65 hover:text-[#1b1d45]"
                }`}
              >
                <Icon name={n.icon} className="h-4 w-4" />
                {n.label}
                {n.badge ? (
                  <span className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#e5bd2e] px-1 text-[0.62rem] font-extrabold leading-none text-[#1b1d45]">
                    {n.badge}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
