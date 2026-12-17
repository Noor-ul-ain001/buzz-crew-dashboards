"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { AppNotification } from "@/lib/erp/notify";
import { notificationsState, readNotifications, type Area } from "../report-actions";
import { Icon, type IconName } from "./icon";
import { TIME_ZONE } from "@/lib/erp/dates";

export type Notification = { id: string; icon: IconName; title: string; meta: string; href: string; unread?: boolean };

const POLL_MS = 5000;
const TOAST_MS = 8000;

function ago(at: string) {
  const s = Math.max(0, Math.round((Date.now() - new Date(at).getTime()) / 1000));
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: TIME_ZONE });
}

function iconFor(n: AppNotification): IconName {
  if (n.kind.startsWith("leave")) return n.kind === "leave_decided" && / approved /.test(n.title) ? "check" : "calendar";
  if (n.kind === "report_ack") return "check";
  if (n.kind === "access_request") return "lock";
  return /blocked|issue/.test(n.title) ? "alert" : "report";
}
const urgent = (n: AppNotification) => (n.kind === "report" && /blocked|issue/.test(n.title)) || (n.kind === "leave_decided" && / declined /.test(n.title));

/**
 * Top-bar bell. Shows live counts from the menu (`items`) and saved notifications,
 * which it polls every few seconds: anything new pops up as a toast and refreshes the page.
 */
export function NotificationsBell({ items, area, initial = [] }: { items: Notification[]; area: Area; initial?: AppNotification[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [live, setLive] = useState(initial);
  const [toasts, setToasts] = useState<AppNotification[]>([]);
  const [readNav, setReadNav] = useState<Set<string>>(() => new Set(items.filter((i) => !i.unread).map((i) => i.id)));
  const wrap = useRef<HTMLDivElement>(null);
  // Highest notification id already shown, so only newer ones pop up.
  const seen = useRef(initial.reduce((m, n) => Math.max(m, n.id), 0));

  useEffect(() => {
    let stop = false;
    const tick = async () => {
      if (document.visibilityState !== "visible") return;
      let next: AppNotification[];
      try {
        next = await notificationsState(area);
      } catch {
        return; // offline or the server restarted; try again next tick
      }
      if (stop) return;
      const fresh = next.filter((n) => n.id > seen.current && !n.read);
      seen.current = next.reduce((m, n) => Math.max(m, n.id), seen.current);
      setLive(next);
      if (fresh.length) {
        setToasts((t) => [...fresh.slice(0, 3), ...t].slice(0, 4));
        router.refresh(); // pages and menu badges pick the change up now
      }
    };
    const id = setInterval(tick, POLL_MS);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, [area, router]);

  // Toasts fade after a while.
  useEffect(() => {
    if (!toasts.length) return;
    const id = setTimeout(() => setToasts((t) => t.slice(0, -1)), TOAST_MS);
    return () => clearTimeout(id);
  }, [toasts]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function markRead(ids?: number[]) {
    setLive((l) => l.map((n) => (!ids || ids.includes(n.id) ? { ...n, read: true } : n)));
    void readNotifications(area, ids);
  }

  const unreadCount = live.filter((n) => !n.read).length + items.filter((i) => !readNav.has(i.id)).length;

  return (
    <div ref={wrap} className="relative">
      <button
        type="button"
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="bz-pane relative grid h-11 w-11 place-items-center rounded-full"
      >
        <Icon name="bell" className="h-[18px] w-[18px]" />
        {unreadCount > 0 ? (
          <>
            <span className="bz-ping absolute right-3 top-3 h-2 w-2 rounded-full bg-[#e5bd2e]" />
            <span className="absolute right-3 top-3 h-2 w-2 rounded-full bg-[#e5bd2e] ring-2 ring-white" />
          </>
        ) : null}
      </button>

      {open ? (
        <div className="absolute right-0 top-[calc(100%+8px)] z-40 w-[330px] max-w-[88vw] overflow-hidden rounded-[22px] p-2 shadow-[0_24px_48px_-24px_rgb(27_35_100/0.45)]">
          <div className="rounded-[16px] border border-white/90 bg-white/95 shadow-[0_24px_48px_-24px_rgb(27_35_100/0.45)] backdrop-blur-xl">
            <div className="flex items-center justify-between px-3 pb-1 pt-2.5">
              <p className="text-[0.78rem] font-extrabold">Notifications</p>
              <button
                type="button"
                onClick={() => {
                  setReadNav(new Set(items.map((i) => i.id)));
                  markRead();
                }}
                disabled={unreadCount === 0}
                className="text-[0.68rem] font-bold text-[var(--bz-violet)] disabled:text-[#1b1d45]/35"
              >
                Mark all read
              </button>
            </div>
            <ul className="max-h-[56vh] overflow-y-auto p-1.5">
              {live.map((n) => (
                <li key={`n${n.id}`}>
                  <Link
                    href={n.href}
                    onClick={() => {
                      if (!n.read) markRead([n.id]);
                      setOpen(false);
                    }}
                    className="flex items-start gap-2.5 rounded-2xl px-2.5 py-2.5 transition-colors hover:bg-white"
                  >
                    <span
                      className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl ${
                        n.read ? "bg-[#1b1d45]/[0.05] text-[#1b1d45]/45" : urgent(n) ? "bg-[#c0563f]/12 text-[#c0563f]" : "bg-[#efe5fa] text-[var(--bz-violet)]"
                      }`}
                    >
                      <Icon name={iconFor(n)} className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-[0.76rem] font-extrabold leading-snug ${n.read ? "text-[#1b1d45]/55" : "text-[#1b1d45]"}`}>{n.title}</span>
                      {n.body ? <span className="mt-0.5 line-clamp-2 block text-[0.7rem] font-semibold leading-snug text-[#1b1d45]/55">{n.body}</span> : null}
                      <span className="mt-0.5 block text-[0.64rem] font-semibold text-[#1b1d45]/40">{ago(n.at)}</span>
                    </span>
                    {!n.read ? <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#e5bd2e]" aria-label="Unread" /> : null}
                  </Link>
                </li>
              ))}
              {items.map((n) => {
                const isRead = readNav.has(n.id);
                return (
                  <li key={n.id}>
                    <Link
                      href={n.href}
                      onClick={() => {
                        setReadNav((s) => new Set(s).add(n.id));
                        setOpen(false);
                      }}
                      className="flex items-start gap-2.5 rounded-2xl px-2.5 py-2.5 transition-colors hover:bg-white"
                    >
                      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl ${isRead ? "bg-[#1b1d45]/[0.05] text-[#1b1d45]/45" : "bg-[#efe5fa] text-[var(--bz-violet)]"}`}>
                        <Icon name={n.icon} className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={`block text-[0.76rem] font-extrabold leading-snug ${isRead ? "text-[#1b1d45]/55" : "text-[#1b1d45]"}`}>{n.title}</span>
                        <span className="mt-0.5 block text-[0.66rem] font-semibold text-[#1b1d45]/45">{n.meta}</span>
                      </span>
                      {!isRead ? <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#e5bd2e]" aria-label="Unread" /> : null}
                    </Link>
                  </li>
                );
              })}
              {live.length + items.length === 0 ? <li className="px-3 py-6 text-center text-[0.74rem] font-bold text-[#1b1d45]/45">You’re all caught up.</li> : null}
            </ul>
          </div>
        </div>
      ) : null}

      {/* live pop-ups for notifications that arrive while the page is open */}
      <div aria-live="polite" className="pointer-events-none fixed right-4 top-4 z-50 flex w-[340px] max-w-[calc(100vw-2rem)] flex-col gap-2">
        {toasts.map((n) => (
          <div
            key={`t${n.id}`}
            role="status"
            className={`bz-rise pointer-events-auto flex items-start gap-3 rounded-[20px] border bg-white/97 p-3 shadow-[0_24px_48px_-20px_rgb(27_35_100/0.5)] backdrop-blur-xl ${
              urgent(n) ? "border-[#c0563f]/35" : "border-white"
            }`}
          >
            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${urgent(n) ? "bg-[#c0563f]/12 text-[#c0563f]" : "bg-[#efe5fa] text-[var(--bz-violet)]"}`}>
              <Icon name={iconFor(n)} className="h-4 w-4" />
            </span>
            <Link
              href={n.href}
              onClick={() => {
                markRead([n.id]);
                setToasts((t) => t.filter((x) => x.id !== n.id));
              }}
              className="min-w-0 flex-1"
            >
              <span className="block text-[0.78rem] font-extrabold leading-snug text-[var(--bz-ink)]">{n.title}</span>
              {n.body ? <span className="mt-0.5 line-clamp-2 block text-[0.72rem] font-semibold leading-snug text-[#1b1d45]/60">{n.body}</span> : null}
              <span className="mt-1 block text-[0.64rem] font-bold text-[var(--bz-violet)]">Open →</span>
            </Link>
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => setToasts((t) => t.filter((x) => x.id !== n.id))}
              className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-[#1b1d45]/40 hover:bg-[#1b1d45]/[0.06]"
            >
              <Icon name="x" className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
