"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "../../_components/icon";
import { TypingDots } from "../../_components/typing";
import { AiBubble, AssistantIdentity, SourceChips, UserBubble, assistantSurface } from "./assistant-panel";
import { Markdown } from "./markdown";

type Step = { id: string; label: string; status: "running" | "done" | "error" | "denied" };
type Msg =
  | { role: "user"; text: string }
  | { role: "assistant"; text: string; mode: "claude" | "offline"; sources: string[]; approvals: { id: number; title: string }[]; steps: Step[]; pending?: boolean; error?: boolean };

export type InitialMessage = { role: "user" | "assistant"; text: string; mode?: "claude" | "offline"; sources?: string[]; approvals?: { id: number; title: string }[] };

type Event =
  | { type: "conversation"; id: number }
  | { type: "tool"; id: string; name: string; label: string; status: Step["status"] }
  | { type: "approval"; id: number; title: string }
  | { type: "answer"; text: string; mode: "claude" | "offline"; sources: string[] }
  | { type: "error"; message: string };

export function AssistantChat({
  conversationId,
  initial,
  mode,
  suggestions,
  autoAsk,
  base = "/coo",
  engine,
}: {
  /** provider and model, e.g. "Groq · openai/gpt-oss-120b" */
  engine?: string;
  /** which area this chat lives in: sets the API route and links */
  base?: "/coo" | "/hr" | "/crew";
  conversationId: number | null;
  initial: InitialMessage[];
  mode: "claude" | "offline";
  suggestions: string[];
  autoAsk?: string;
}) {
  const router = useRouter();
  const [convId, setConvId] = useState(conversationId);
  const [messages, setMessages] = useState<Msg[]>(() =>
    initial.map((m) =>
      m.role === "user" ? { role: "user", text: m.text } : { role: "assistant", text: m.text, mode: m.mode ?? "claude", sources: m.sources ?? [], approvals: m.approvals ?? [], steps: [] },
    ),
  );
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  const asked = useRef(false);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  const patchLast = (fn: (m: Extract<Msg, { role: "assistant" }>) => Extract<Msg, { role: "assistant" }>) =>
    setMessages((ms) => {
      const copy = [...ms];
      const last = copy[copy.length - 1];
      if (last?.role === "assistant") copy[copy.length - 1] = fn(last);
      return copy;
    });

  async function ask(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    setBusy(true);
    setDraft("");
    setMessages((ms) => [...ms, { role: "user", text: q }, { role: "assistant", text: "", mode, sources: [], approvals: [], steps: [], pending: true }]);
    let newId = convId;
    try {
      const res = await fetch(`/api${base}/assistant`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, conversationId: convId }),
      });
      if (!res.ok || !res.body) throw new Error(res.status === 401 ? "Your session has ended. Sign in again." : `Request failed (${res.status}).`);
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line) continue;
          const e = JSON.parse(line) as Event;
          if (e.type === "conversation") {
            newId = e.id;
            setConvId(e.id);
          } else if (e.type === "tool") {
            patchLast((m) => {
              const steps = m.steps.some((s) => s.id === e.id) ? m.steps.map((s) => (s.id === e.id ? { ...s, status: e.status } : s)) : [...m.steps, { id: e.id, label: e.label, status: e.status }];
              return { ...m, steps };
            });
          } else if (e.type === "approval") {
            patchLast((m) => ({ ...m, approvals: [...m.approvals, { id: e.id, title: e.title }] }));
          } else if (e.type === "answer") {
            patchLast((m) => ({ ...m, text: e.text, mode: e.mode, sources: e.sources, pending: false }));
          } else if (e.type === "error") {
            patchLast((m) => ({ ...m, text: e.message, pending: false, error: true }));
          }
        }
      }
    } catch (err) {
      patchLast((m) => ({ ...m, text: err instanceof Error ? err.message : "Something went wrong.", pending: false, error: true }));
    } finally {
      setBusy(false);
      if (newId) window.history.replaceState(null, "", `${base}/assistant?c=${newId}`);
      router.refresh(); // updates "Recent questions" and badges
    }
  }

  useEffect(() => {
    if (autoAsk && !asked.current) {
      asked.current = true;
      void ask(autoAsk);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoAsk]);

  function download() {
    const md = messages.map((m) => (m.role === "user" ? `**You:** ${m.text}` : `**Buzz AI:**\n\n${m.text}`)).join("\n\n---\n\n");
    const url = URL.createObjectURL(new Blob([`# Buzz AI conversation\n\n${md}\n`], { type: "text/markdown" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `buzz-ai-conversation-${convId ?? "new"}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section aria-label="Conversation" className="relative flex min-h-[70vh] flex-col gap-4 overflow-hidden rounded-[30px] p-5 text-[var(--bz-ink)] md:min-h-[540px] fit:min-h-0 xl:p-6" style={{ background: assistantSurface }}>
      <AssistantIdentity
        base={base}
        mode={mode}
        engine={engine}
        action={
          <button type="button" onClick={download} disabled={!messages.length} aria-label="Download conversation" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white shadow-sm disabled:opacity-40">
            <Icon name="download" className="h-[18px] w-[18px]" />
          </button>
        }
      />

      <div ref={scroller} className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-1" aria-live="polite">
        {!messages.length ? (
          <div className="m-auto max-w-[420px] text-center">
            <p className="bz-display text-[1.3rem] font-semibold">{base === "/crew" ? "Ask about your work" : base === "/hr" ? "Ask about your people" : "Ask about your company"}</p>
            <p className="mt-1 text-[0.8rem] font-semibold text-black/50">
              {base === "/crew"
                ? "Answers come from your live records: your tasks, attendance and leave. Every question is logged."
                : base === "/hr"
                  ? "Answers come from live records: people, attendance, leave, tasks and projects. Every question is logged."
                  : "Answers are built from live ERP records: people, attendance, tasks, projects, sales, invoices and workflows. Every question is logged, and any change I suggest waits for your approval."}
            </p>
          </div>
        ) : null}
        {messages.map((m, i) =>
          m.role === "user" ? (
            <UserBubble key={i}>{m.text}</UserBubble>
          ) : (
            <AiBubble key={i}>
              {m.steps.length ? (
                <ul className="mb-1.5 space-y-0.5 text-[0.7rem] font-bold text-black/50">
                  {m.steps.map((s) => (
                    <li key={s.id} className="flex items-center gap-1.5">
                      <span className={`h-1.5 w-1.5 rounded-full ${s.status === "running" ? "animate-pulse bg-[#e5bd2e]" : s.status === "done" ? "bg-[#3f97ab]" : "bg-[#c0563f]"}`} />
                      {s.label}
                      {s.status === "denied" ? " (access denied)" : s.status === "error" ? " (failed)" : ""}
                    </li>
                  ))}
                </ul>
              ) : null}
              {m.pending ? <TypingDots /> : <div className={m.error ? "text-[#a3402c]" : ""}>{m.error ? m.text : <Markdown text={m.text} />}</div>}
              {m.approvals.length ? (
                <div className="mt-2 space-y-1">
                  {m.approvals.map((a) => (
                    <Link key={a.id} href="/coo/approvals?tab=approvals" className="flex items-center gap-2 rounded-xl bg-[#e5bd2e]/20 px-2.5 py-1.5 text-[0.72rem] font-extrabold text-[#8a6a0c] hover:bg-[#e5bd2e]/30">
                      <Icon name="shield" className="h-3.5 w-3.5" />
                      Awaiting your approval: {a.title}
                    </Link>
                  ))}
                </div>
              ) : null}
              {!m.pending && !m.error ? <SourceChips sources={m.sources} offline={m.mode === "offline"} /> : null}
            </AiBubble>
          ),
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {suggestions.map((s, i) => (
          <button
            key={s}
            type="button"
            disabled={busy}
            onClick={() => ask(s)}
            className={`rounded-full bg-white/70 px-3 py-1 text-[0.72rem] font-extrabold text-[var(--bz-violet)] transition-colors hover:bg-white disabled:opacity-50 ${i > 1 ? "hidden sm:block" : ""}`}
          >
            {s}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(draft);
        }}
        className="flex items-center gap-2"
      >
        <label className="bz-pane flex h-12 min-w-0 flex-1 items-center gap-2 rounded-full pl-4 pr-1.5 text-[var(--bz-ink)]">
          <Icon name="sparkles" className="h-4 w-4 shrink-0 text-[var(--bz-gold)]" />
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={4000}
            aria-label="Ask Buzz AI"
            placeholder={busy ? "Working on it…" : base === "/crew" ? "Ask about your tasks, attendance or leave…" : base === "/hr" ? "Ask about people, attendance, leave, tasks…" : "Ask about people, sales, projects, payments…"}
            className="min-w-0 flex-1 bg-transparent text-[0.82rem] font-semibold outline-none placeholder:text-[#1b1d45]/45"
          />
          <button type="submit" disabled={busy || !draft.trim()} aria-label="Send" className="bz-glow-btn grid h-9 w-9 shrink-0 place-items-center rounded-full text-[#fff] disabled:opacity-50">
            <Icon name="send" className="h-4 w-4" />
          </button>
        </label>
        <Link href={`${base}/assistant`} aria-label="New conversation" title="New conversation" className="bz-pane grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-[var(--bz-violet)]">
          <Icon name="plus" className="h-5 w-5" />
        </Link>
      </form>
    </section>
  );
}
