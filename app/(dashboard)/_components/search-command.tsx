"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon, type IconName } from "./icon";
import { Overlay } from "./overlay";

/** `record`: a person, project, invoice... listed only once the query matches it, not in the empty palette. */
export type SearchItem = { label: string; sub?: string; href: string; icon?: IconName; record?: boolean };

/**
 * Top-bar search: the field opens a ⌘K palette that filters nav items, recent
 * pages and records (people, projects, invoices, tasks...). A question with no match is sent to the AI assistant.
 */
export function SearchCommand({ placeholder, askHref, items }: { placeholder: string; askHref?: string; items: SearchItem[] }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const query = q.trim().toLowerCase();
  const hits = query ? items.filter((i) => i.label.toLowerCase().includes(query) || i.sub?.toLowerCase().includes(query)) : items.filter((i) => !i.record);
  // a recent item that is also a record (a task due soon) shows once, as the record
  const matches = hits.filter((i) => i.record || !hits.some((r) => r.record && r.label === i.label)).slice(0, 8);

  function go(href: string) {
    setOpen(false);
    setQ("");
    router.push(href);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const query = q.trim();
    if (!query) return;
    if (matches.length > 0) go(matches[0].href);
    else if (askHref) go(`${askHref}?q=${encodeURIComponent(query)}`);
  }

  return (
    <>
      {/* desktop field */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="bz-pane hidden h-11 min-w-0 flex-1 items-center gap-2.5 rounded-full px-4 text-[#1b1d45]/45 sm:flex sm:max-w-[420px]"
      >
        <Icon name="search" className="h-4 w-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate text-left text-[0.82rem] font-semibold">{placeholder}</span>
        <kbd className="rounded-md bg-[#1b1d45]/[0.06] px-1.5 py-0.5 font-sans text-[0.66rem] font-bold">⌘K</kbd>
      </button>

      {/* phones: icon that opens the same palette */}
      <button type="button" aria-label="Search" onClick={() => setOpen(true)} className="bz-pane grid h-11 w-11 shrink-0 place-items-center rounded-full sm:hidden">
        <Icon name="search" className="h-[18px] w-[18px]" />
      </button>

      {open ? (
        <Overlay>
          <div className="fixed inset-0 z-50 flex items-start justify-center bg-[#1b1d45]/40 px-4 pt-[12vh] backdrop-blur-[2px]" role="presentation" onClick={() => setOpen(false)}>
            <div role="dialog" aria-modal="true" aria-label="Search" onClick={(e) => e.stopPropagation()} className="bz-pane w-full max-w-lg overflow-hidden rounded-[24px]">
              <form onSubmit={submit} className="flex items-center gap-2.5 border-b border-[#1b1d45]/[0.07] px-4">
                <Icon name="search" className="h-4 w-4 shrink-0 text-[#1b1d45]/45" />
                <input
                  ref={inputRef}
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder={placeholder}
                  aria-label="Search"
                  className="h-13 min-w-0 flex-1 bg-transparent py-3.5 text-[0.88rem] font-semibold text-[#1b1d45] outline-none placeholder:text-[#1b1d45]/45"
                />
                <button type="button" aria-label="Close search" onClick={() => setOpen(false)} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[#1b1d45]/45 hover:bg-white">
                  <Icon name="x" className="h-4 w-4" />
                </button>
              </form>

              <ul className="max-h-[50vh] overflow-y-auto p-2">
                {matches.map((m) => (
                  <li key={`${m.href}-${m.label}`}>
                    <button type="button" onClick={() => go(m.href)} className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors hover:bg-white/80">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[#efe5fa] text-[var(--bz-violet)]">
                        <Icon name={m.icon ?? "arrowRight"} className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[0.82rem] font-extrabold text-[#1b1d45]">{m.label}</span>
                        {m.sub ? <span className="block truncate text-[0.68rem] font-semibold text-[#1b1d45]/45">{m.sub}</span> : null}
                      </span>
                      <Icon name="arrowRight" className="h-3.5 w-3.5 shrink-0 text-[#1b1d45]/35" />
                    </button>
                  </li>
                ))}
                {matches.length === 0 ? (
                  <li className="px-3 py-6 text-center text-[0.76rem] font-bold text-[#1b1d45]/50">
                    No matches{askHref ? (
                      <>
                        {" "}— press <kbd className="rounded bg-[#1b1d45]/[0.06] px-1 py-0.5 text-[0.7rem]">↵</kbd> to ask Buzz AI instead.
                      </>
                    ) : (
                      "."
                    )}
                  </li>
                ) : null}
              </ul>

              <p className="border-t border-[#1b1d45]/[0.07] px-4 py-2 text-[0.66rem] font-bold text-[#1b1d45]/45">
                <kbd className="rounded bg-[#1b1d45]/[0.06] px-1 py-0.5">↵</kbd> to open · <kbd className="rounded bg-[#1b1d45]/[0.06] px-1 py-0.5">Esc</kbd> to close
              </p>
            </div>
          </div>
        </Overlay>
      ) : null}
    </>
  );
}
