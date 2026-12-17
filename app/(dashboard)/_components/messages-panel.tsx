"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import type { ChatMessage, ChatPerson, ChatQuote, ChatRole, ChatThread } from "@/lib/erp/chat";
import { chatState, sendChat, startDm, type ChatArea, type ChatState } from "../chat-actions";
import { toPerson } from "../coo/_components/erp-ui";
import { AvatarChip } from "./avatar";
import { Icon } from "./icon";
import { officeTime } from "@/lib/erp/dates";

const POLL_MS = 4000;
const tints = ["#6b3f98", "#3f97ab", "#25788c", "#8c62b3", "#b5762f", "#4b2f86"];

const initials = (name: string) =>
  name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

const time = (at: string) => officeTime(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
function dayLabel(at: string) {
  const d = officeTime(at);
  const t = officeTime();
  const y = new Date(t);
  y.setDate(t.getDate() - 1);
  if (d.toDateString() === t.toDateString()) return "Today";
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}
const listTime = (at: string) => (dayLabel(at) === "Today" ? time(at) : dayLabel(at));

/** "COO" / "HR" tag, so the team can tell leadership apart in chats. */
function RoleTag({ role, light = false }: { role: ChatRole; light?: boolean }) {
  if (!role) return null;
  return (
    <span
      className={`ml-1.5 inline-block rounded-full px-1.5 py-px align-middle text-[0.55rem] font-extrabold uppercase leading-[1.4] tracking-wide ${
        light ? "bg-white/20 text-white" : role === "coo" ? "bg-[#6b3f98]/12 text-[#6b3f98]" : "bg-[#3f97ab]/14 text-[#25788c]"
      }`}
    >
      {role === "coo" ? "COO" : "HR"}
    </span>
  );
}

function ThreadAvatar({ t, size = "h-11 w-11" }: { t: ChatThread; size?: string }) {
  if (t.kind === "dm" && t.person) return <AvatarChip person={toPerson(t.person.name, t.person.avatar)} size={size} />;
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full text-[0.72rem] font-extrabold text-white ring-2 ring-white ${size}`}
      style={{ background: tints[t.id % tints.length] }}
      aria-hidden="true"
    >
      {initials(t.name)}
    </span>
  );
}

/** A message on its way to the server, shown at once so nothing seems to vanish while it sends. */
type Pending = { key: number; threadId: number; body: string; reply: ChatQuote | null };

/** Team chat: group threads (everyone, departments) and direct messages, saved in the database. */
export function MessagesPanel({ area, initial, people }: { area: ChatArea; initial: ChatState; people: ChatPerson[] }) {
  const [state, setState] = useState(initial);
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [flash, setFlash] = useState<number | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const [mobileThread, setMobileThread] = useState(false);
  const [filter, setFilter] = useState("");
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(initial.error ?? null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [, startSend] = useTransition();
  const scroller = useRef<HTMLDivElement>(null);
  // The open thread, read by the poller (kept in a ref so the interval needn't restart).
  const activeRef = useRef(initial.activeId);
  // Every load gets a number; only the newest one may update the screen, so a slow
  // background refresh can never overwrite a chat just opened or a message just sent.
  const seq = useRef(0);
  const sendsInFlight = useRef(0);
  const pendingKey = useRef(0);

  async function load(fetch: () => Promise<ChatState>): Promise<ChatState | null> {
    const n = ++seq.current;
    const next = await fetch();
    if (n !== seq.current) return null;
    activeRef.current = next.activeId;
    setState(next);
    return next;
  }

  const active = state.threads.find((t) => t.id === state.activeId) ?? null;
  const q = filter.toLowerCase();
  const visible = state.threads.filter((t) => t.name.toLowerCase().includes(q));
  const newPeople = picking ? people.filter((p) => p.name.toLowerCase().includes(q)) : [];
  // HR and the COO see the whole team under their chats, to message anyone privately in one click.
  const dmWith = new Set(state.threads.flatMap((t) => (t.kind === "dm" && t.person ? [t.person.id] : [])));
  const team = area === "crew" ? [] : people.filter((p) => !dmWith.has(p.id) && p.name.toLowerCase().includes(q));
  const pendingHere = pending.filter((p) => p.threadId === state.activeId);

  // Poll for new messages while the tab is visible.
  useEffect(() => {
    const tick = async () => {
      if (document.visibilityState !== "visible" || sendsInFlight.current) return;
      const n = ++seq.current;
      try {
        const next = await chatState(area, activeRef.current);
        if (n !== seq.current) return; // something newer was loaded meanwhile
        activeRef.current = next.activeId;
        setState(next);
      } catch {
        // offline or signed out: try again on the next tick
      }
    };
    const t = setInterval(tick, POLL_MS);
    return () => clearInterval(t);
  }, [area]);

  const lastId = state.messages[state.messages.length - 1]?.id;
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [state.activeId, lastId, pendingHere.length]);

  function reply(m: ChatMessage) {
    setReplyTo(m);
    input.current?.focus();
  }

  /** Scrolls to a quoted message and briefly highlights it. */
  function jumpTo(id: number) {
    const el = document.getElementById(`msg-${id}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setFlash(id);
    setTimeout(() => setFlash((f) => (f === id ? null : f)), 1600);
  }

  async function open(id: number) {
    setReplyTo(null);
    setMobileThread(true);
    setState((s) => ({ ...s, activeId: id, messages: [] }));
    activeRef.current = id;
    await load(() => chatState(area, id));
  }

  async function dm(p: { id: number }) {
    setReplyTo(null);
    setPicking(false);
    setFilter("");
    setMobileThread(true);
    setError(null);
    try {
      await load(() => startDm(area, p.id));
    } catch {
      setError("Couldn't open that chat. Try again.");
    }
  }

  function send(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !active) return;
    const quoting = replyTo;
    setDraft("");
    setReplyTo(null);
    setError(null);
    const key = ++pendingKey.current;
    const threadId = active.id;
    setPending((p) => [...p, { key, threadId, body: text, reply: quoting ? { id: quoting.id, body: quoting.body.slice(0, 160), sender: quoting.sender.name, mine: quoting.mine } : null }]);
    sendsInFlight.current++;
    startSend(async () => {
      try {
        const next = await load(() => sendChat(area, threadId, text, quoting?.id ?? null));
        if (next?.error) {
          setError(next.error);
          setDraft(text);
          setReplyTo(quoting);
        }
      } catch {
        setError("Couldn't send. Check your connection and try again.");
        setDraft(text);
        setReplyTo(quoting);
      } finally {
        sendsInFlight.current--;
        setPending((p) => p.filter((x) => x.key !== key));
      }
    });
  }

  const subtitle = !active ? "" : active.kind === "group" ? `${active.members} members` : [active.person?.job_title, active.person?.department].filter(Boolean).join(" · ");

  return (
    <div className="bz-msg-grid grid gap-4 fit:h-full fit:min-h-0 md:grid-cols-[minmax(0,270px)_minmax(0,1fr)] lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)] xl:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
      {/* conversation list */}
      <section
        aria-label="Conversations"
        className={`${mobileThread ? "hidden md:flex" : "flex"} min-h-0 flex-col overflow-hidden rounded-[28px] bg-white/85 shadow-[0_22px_44px_-32px_rgb(27_35_100/0.38),inset_0_1px_0_#fff] backdrop-blur-lg`}
      >
        <header className="flex items-center gap-3 px-4 pb-3 pt-4 sm:px-5">
          <h1 className="bz-display flex-1 text-[1.4rem] font-semibold text-[var(--bz-ink)]">{picking ? "New message" : "Messages"}</h1>
          <button
            type="button"
            onClick={() => {
              setPicking((p) => !p);
              setFilter("");
            }}
            aria-label={picking ? "Back to chats" : "New message"}
            className="bz-glow-btn grid h-9 w-9 place-items-center rounded-full text-white"
          >
            <Icon name={picking ? "x" : "plus"} className="h-4 w-4" strokeWidth={2.4} />
          </button>
        </header>

        <label className="mx-4 mb-3 flex h-10 items-center gap-2 rounded-full bg-[#1b1d45]/[0.05] px-3.5 sm:mx-5">
          <Icon name="search" className="h-4 w-4 shrink-0 text-[#1b1d45]/40" />
          <span className="sr-only">{picking ? "Search people" : "Search chats"}</span>
          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder={picking ? "Search people" : "Search chats"}
            className="min-w-0 flex-1 bg-transparent text-[0.8rem] font-semibold text-[var(--bz-ink)] outline-none placeholder:text-[#1b1d45]/40"
          />
        </label>

        <div className="bz-scroll min-h-0 flex-1 overflow-y-auto px-2 pb-3 sm:px-3">
          {picking ? (
            <ul className="space-y-0.5">
              {newPeople.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => dm(p)} className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left hover:bg-white/80">
                    <AvatarChip person={toPerson(p.name, p.avatar)} size="h-10 w-10" />
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block truncate text-[0.85rem] font-extrabold text-[var(--bz-ink)]">
                        {p.name}
                        <RoleTag role={p.role} />
                      </span>
                      <span className="block truncate text-[0.72rem] font-semibold text-[#1b1d45]/55">
                        {p.job_title} · {p.department}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
              {newPeople.length === 0 ? <li className="px-3 py-6 text-center text-[0.76rem] font-bold text-[#1b1d45]/45">No one matches “{filter}”.</li> : null}
            </ul>
          ) : (
            <ul className="space-y-0.5">
              {visible.map((c) => {
                const isActive = c.id === state.activeId;
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => open(c.id)}
                      aria-current={isActive ? "true" : undefined}
                      className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors ${isActive ? "bz-glow" : "hover:bg-white/80"}`}
                    >
                      <ThreadAvatar t={c} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-[0.85rem] font-extrabold text-[var(--bz-ink)]">
                            {c.name}
                            {c.kind === "dm" ? <RoleTag role={c.person?.role ?? null} /> : null}
                          </span>
                          {c.last ? <span className={`shrink-0 text-[0.65rem] font-bold ${c.unread ? "text-[var(--bz-plum)]" : "text-[#1b1d45]/40"}`}>{listTime(c.last.at)}</span> : null}
                        </span>
                        <span className="mt-0.5 flex items-center justify-between gap-2">
                          <span className="truncate text-[0.74rem] font-semibold text-[#1b1d45]/55">
                            {c.last ? `${c.last.mine ? "You" : c.kind === "group" ? c.last.sender : ""}${c.last.mine || c.kind === "group" ? ": " : ""}${c.last.body}` : c.kind === "group" ? `${c.members} members · no messages yet` : "No messages yet"}
                          </span>
                          {c.unread ? (
                            <span className="grid h-[18px] min-w-[18px] shrink-0 place-items-center rounded-full bg-[#e5bd2e] px-1 text-[0.62rem] font-extrabold leading-none text-[#1b1d45]">{c.unread}</span>
                          ) : null}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
              {visible.length === 0 && team.length === 0 ? <li className="px-3 py-6 text-center text-[0.76rem] font-bold text-[#1b1d45]/45">No chats match “{filter}”.</li> : null}
              {team.length ? (
                <li aria-hidden="true" className="px-3 pb-1 pt-4 text-[0.64rem] font-extrabold uppercase tracking-wider text-[#1b1d45]/40">
                  Team · message privately
                </li>
              ) : null}
              {team.map((p) => (
                <li key={`p${p.id}`}>
                  <button type="button" onClick={() => dm(p)} className="flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left hover:bg-white/80">
                    <AvatarChip person={toPerson(p.name, p.avatar)} size="h-10 w-10" />
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block truncate text-[0.84rem] font-extrabold text-[var(--bz-ink)]">
                        {p.name}
                        <RoleTag role={p.role} />
                      </span>
                      <span className="block truncate text-[0.7rem] font-semibold text-[#1b1d45]/50">
                        {p.job_title} · {p.department}
                      </span>
                    </span>
                    <Icon name="chat" className="h-4 w-4 shrink-0 text-[#1b1d45]/35" strokeWidth={2.2} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* thread */}
      <section aria-label={active ? `Chat with ${active.name}` : "Chat"} className={`${mobileThread ? "flex" : "hidden md:flex"} bz-crew-chat min-h-0 flex-col overflow-hidden rounded-[28px]`}>
        {active ? (
          <>
            <header className="flex items-center gap-3 border-b border-white/70 bg-white/60 px-4 py-3 backdrop-blur sm:px-5">
              <button type="button" onClick={() => setMobileThread(false)} aria-label="Back to chats" className="bz-pane grid h-9 w-9 shrink-0 place-items-center rounded-full md:hidden">
                <Icon name="arrowRight" className="h-4 w-4 -rotate-180" />
              </button>
              <ThreadAvatar t={active} size="h-10 w-10" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[0.95rem] font-extrabold text-[var(--bz-ink)]">
                  {active.name}
                  {active.kind === "dm" ? <RoleTag role={active.person?.role ?? null} /> : null}
                </p>
                <p className="truncate text-[0.7rem] font-semibold text-[#1b1d45]/50">{subtitle}</p>
              </div>
            </header>

            <div ref={scroller} className="bz-scroll min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
              {state.messages.length === 0 && pendingHere.length === 0 ? (
                <p className="m-auto mt-10 max-w-[300px] text-center text-[0.8rem] font-semibold text-[#1b1d45]/50">
                  {active.kind === "group" ? `Say hello to ${active.name}.` : `Start your conversation with ${active.name}.`}
                </p>
              ) : null}
              <div className="space-y-3">
                {state.messages.map((m, i) => {
                  const prev = state.messages[i - 1];
                  const showName = !m.mine && active.kind === "group" && prev?.sender.id !== m.sender.id;
                  const day = dayLabel(m.at);
                  const sep = !prev || dayLabel(prev.at) !== day;
                  return (
                    <div key={m.id} id={`msg-${m.id}`} className="scroll-mt-4">
                      {sep ? <p className="mx-auto mb-3 w-fit rounded-full bg-white/80 px-3 py-1 text-[0.65rem] font-extrabold text-[#1b1d45]/50 shadow-sm">{day}</p> : null}
                      <div className={`group flex items-end gap-2 ${m.mine ? "flex-row-reverse" : ""}`}>
                        {!m.mine ? (
                          <span className="shrink-0">
                            <AvatarChip person={toPerson(m.sender.name, m.sender.avatar)} size="h-8 w-8" />
                          </span>
                        ) : null}
                        <div className={`min-w-0 max-w-[78%] ${m.mine ? "text-right" : ""}`}>
                          {showName ? (
                            <p className="mb-1 px-1 text-[0.66rem] font-extrabold text-[var(--bz-plum)]">
                              {m.sender.name}
                              <RoleTag role={m.sender.role} />
                            </p>
                          ) : null}
                          <div
                            className={`inline-block max-w-full whitespace-pre-wrap break-words rounded-2xl px-4 py-2.5 text-left text-[0.82rem] font-semibold leading-relaxed shadow-sm transition-shadow ${
                              m.mine ? "rounded-br-md bg-[var(--bz-ink)] font-bold text-white" : "rounded-bl-md bg-white text-[var(--bz-ink)]"
                            } ${flash === m.id ? "ring-4 ring-[#e5bd2e]/70" : ""}`}
                          >
                            {m.reply ? (
                              <button
                                type="button"
                                onClick={() => jumpTo(m.reply!.id)}
                                className={`mb-1.5 block w-full rounded-lg border-l-[3px] px-2.5 py-1.5 text-left text-[0.72rem] leading-snug ${
                                  m.mine ? "border-[#e5bd2e] bg-white/10 text-white/80" : "border-[var(--bz-plum)] bg-[#1b1d45]/[0.05] text-[#1b1d45]/65"
                                }`}
                              >
                                <span className={`block font-extrabold ${m.mine ? "text-[#e5bd2e]" : "text-[var(--bz-plum)]"}`}>{m.reply.mine ? "You" : m.reply.sender}</span>
                                <span className="line-clamp-2 font-semibold">{m.reply.body}</span>
                              </button>
                            ) : null}
                            {m.body}
                            <span className={`mt-1 block text-[0.6rem] font-bold ${m.mine ? "text-white/55" : "text-[#1b1d45]/40"}`}>{time(m.at)}</span>
                          </div>
                        </div>
                        <div className="flex shrink-0 gap-1 self-center opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                          <button
                            type="button"
                            onClick={() => reply(m)}
                            aria-label={`Reply to ${m.mine ? "your message" : m.sender.name}`}
                            title="Reply"
                            className="grid h-7 w-7 place-items-center rounded-full bg-white/80 text-[#1b1d45]/60 shadow-sm hover:text-[var(--bz-plum)]"
                          >
                            <Icon name="reply" className="h-3.5 w-3.5" strokeWidth={2.2} />
                          </button>
                          {!m.mine && active.kind === "group" ? (
                            <button
                              type="button"
                              onClick={() => dm(m.sender)}
                              aria-label={`Message ${m.sender.name} privately`}
                              title="Message privately"
                              className="grid h-7 w-7 place-items-center rounded-full bg-white/80 text-[#1b1d45]/60 shadow-sm hover:text-[var(--bz-plum)]"
                            >
                              <Icon name="chat" className="h-3.5 w-3.5" strokeWidth={2.2} />
                            </button>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  );
                })}
                {pendingHere.map((p) => (
                  <div key={p.key} className="flex flex-row-reverse items-end gap-2" aria-live="polite">
                    <div className="min-w-0 max-w-[78%] text-right">
                      <div className="inline-block max-w-full whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-[var(--bz-ink)] px-4 py-2.5 text-left text-[0.82rem] font-bold leading-relaxed text-white opacity-70 shadow-sm">
                        {p.reply ? (
                          <span className="mb-1.5 block w-full rounded-lg border-l-[3px] border-[#e5bd2e] bg-white/10 px-2.5 py-1.5 text-[0.72rem] leading-snug text-white/80">
                            <span className="block font-extrabold text-[#e5bd2e]">{p.reply.mine ? "You" : p.reply.sender}</span>
                            <span className="line-clamp-2 font-semibold">{p.reply.body}</span>
                          </span>
                        ) : null}
                        {p.body}
                        <span className="mt-1 block text-[0.6rem] font-bold text-white/55">Sending…</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {error ? <p role="alert" className="bg-[#fde3e3] px-4 py-1.5 text-[0.72rem] font-bold text-[#b5483a]">{error}</p> : null}
            {replyTo ? (
              <div className="flex items-center gap-3 border-t border-white/70 bg-white/75 px-4 py-2 backdrop-blur sm:px-5">
                <Icon name="reply" className="h-4 w-4 shrink-0 text-[var(--bz-plum)]" />
                <div className="min-w-0 flex-1 border-l-[3px] border-[var(--bz-plum)] pl-2.5 leading-snug">
                  <p className="text-[0.7rem] font-extrabold text-[var(--bz-plum)]">Replying to {replyTo.mine ? "yourself" : replyTo.sender.name}</p>
                  <p className="truncate text-[0.74rem] font-semibold text-[#1b1d45]/60">{replyTo.body}</p>
                </div>
                <button type="button" onClick={() => setReplyTo(null)} aria-label="Cancel reply" className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-[#1b1d45]/50 hover:bg-[#1b1d45]/[0.06]">
                  <Icon name="x" className="h-3.5 w-3.5" strokeWidth={2.4} />
                </button>
              </div>
            ) : null}
            <form onSubmit={send} className="flex items-center gap-2 border-t border-white/70 bg-white/60 px-3 py-3 backdrop-blur sm:px-4">
              <label className="flex h-11 min-w-0 flex-1 items-center rounded-full bg-white px-4 shadow-sm ring-1 ring-white/90">
                <span className="sr-only">Message</span>
                <input
                  ref={input}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape" && replyTo) setReplyTo(null);
                  }}
                  maxLength={2000}
                  placeholder={replyTo ? `Reply to ${replyTo.mine ? "yourself" : replyTo.sender.name}…` : `Message ${active.name}…`}
                  className="min-w-0 flex-1 bg-transparent text-[0.84rem] font-semibold text-[var(--bz-ink)] outline-none placeholder:text-[#1b1d45]/40"
                />
              </label>
              <button type="submit" aria-label="Send" disabled={!draft.trim()} className="bz-glow-btn grid h-11 w-11 shrink-0 place-items-center rounded-full text-white transition-opacity disabled:opacity-40">
                <Icon name="send" className="h-4 w-4" />
              </button>
            </form>
          </>
        ) : (
          <p className="m-auto text-[0.85rem] font-bold text-[#1b1d45]/50">Pick a chat or start a new one.</p>
        )}
      </section>
    </div>
  );
}
