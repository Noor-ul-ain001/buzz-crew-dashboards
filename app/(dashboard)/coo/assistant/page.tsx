import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth/viewer";
import { activeModel, aiConfigured } from "@/lib/ai/client";
import { chatMessages, listConversations } from "@/lib/ai/conversations";
import { accessLevel, type Scope } from "@/lib/erp/access";
import { relativeDay } from "@/lib/erp/dates";
import { Icon } from "../../_components/icon";
import { AssistantChat, type InitialMessage } from "../_components/assistant-chat";

export const metadata: Metadata = {
  title: "AI Assistant · The Buzz Crew",
};

const suggestions = ["Which employees have pending tasks?", "Which sales agents booked meetings this week?", "Which projects are delayed?", "What is our monthly revenue?"];

const scopeNames: [Scope, string][] = [
  ["people", "Employees & HR"],
  ["attendance", "Attendance"],
  ["tasks", "Tasks & projects"],
  ["sales", "Sales pipeline"],
  ["finance", "Invoices & payments"],
  ["payroll", "Payroll (confidential)"],
  ["workflows", "Workflows"],
];
const approvalOnly = ["Reassigning tasks", "Moving leads", "Payment reminders", "New tasks"];
const never = ["Salary changes", "Warnings", "Terminations"];

export default async function CooAssistantPage({ searchParams }: PageProps<"/coo/assistant">) {
  const v = await requireRole("coo");
  const sp = await searchParams;
  const c = Number(Array.isArray(sp.c) ? sp.c[0] : sp.c) || null;
  const q = (Array.isArray(sp.q) ? sp.q[0] : sp.q)?.trim() || undefined;

  const history = await listConversations(v, 30);
  const initial: InitialMessage[] = c
    ? (await chatMessages(v, c)).map((m) =>
        m.display.kind === "user"
          ? { role: "user", text: m.display.text }
          : { role: "assistant", text: m.display.text, mode: m.display.mode, sources: m.display.sources, approvals: m.display.approvals },
      )
    : [];
  const conversationId = c && initial.length ? c : null;
  const mode = aiConfigured() ? "claude" : "offline";

  const groups = [
    { day: "Today", items: history.filter((h) => relativeDay(h.updated_at) === "Today") },
    { day: "Yesterday", items: history.filter((h) => relativeDay(h.updated_at) === "Yesterday") },
    { day: "Earlier", items: history.filter((h) => !["Today", "Yesterday"].includes(relativeDay(h.updated_at))) },
  ].filter((g) => g.items.length);

  return (
    <div className="grid gap-5 fit:h-full fit:min-h-0 lg:grid-cols-[minmax(0,1fr)_270px] xl:grid-cols-[minmax(0,1fr)_290px] 2xl:grid-cols-[250px_minmax(0,1fr)_300px] xl:gap-6">
      {/* conversation history */}
      <aside className="hidden flex-col rounded-[26px] bg-[var(--bz-night-2)] p-4 fit:min-h-0 2xl:flex">
        <Link href="/coo/assistant" className="flex h-11 items-center justify-center gap-2 rounded-full bg-white text-[0.8rem] font-extrabold text-[var(--bz-ink)]">
          <Icon name="plus" className="h-4 w-4" /> New question
        </Link>
        <div className="mt-4 min-h-0 flex-1 space-y-4 overflow-y-auto">
          {groups.length ? null : <p className="px-2 text-[0.75rem] font-semibold text-white/45">Your questions will appear here.</p>}
          {groups.map((g) => (
            <div key={g.day}>
              <p className="px-2 text-[0.68rem] font-extrabold uppercase tracking-wider text-white/35">{g.day}</p>
              <ul className="mt-1.5 space-y-0.5">
                {g.items.map((h) => (
                  <li key={h.id}>
                    <Link
                      href={`/coo/assistant?c=${h.id}`}
                      className={`block truncate rounded-xl px-3 py-2 text-[0.78rem] font-bold ${h.id === conversationId ? "bg-white/10 text-white" : "text-white/60 hover:bg-white/5 hover:text-white"}`}
                    >
                      {h.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </aside>

      <AssistantChat key={conversationId ?? `new-${q ?? ""}-${history.length}`} conversationId={conversationId} initial={initial} mode={mode} engine={activeModel()} suggestions={suggestions} autoAsk={conversationId ? undefined : q} />

      {/* access and guard rails */}
      <aside className="flex flex-col gap-4 fit:min-h-0 fit:overflow-y-auto">
        <div className="rounded-[26px] bg-[var(--bz-night-2)] p-5">
          <p className="flex items-center gap-2 text-[0.9rem] font-extrabold">
            <Icon name="lock" className="h-4 w-4 text-[var(--bz-gold)]" /> What I can read
          </p>
          <p className="mt-1 text-[0.72rem] font-semibold text-white/45">For your role ({v.role.toUpperCase()}), read-only.</p>
          <ul className="mt-3 space-y-2">
            {scopeNames.map(([s, label]) => {
              const ok = accessLevel(v, s) !== "none";
              return (
                <li key={s} className={`flex items-center gap-2 text-[0.78rem] font-bold ${ok ? "text-white/75" : "text-white/35 line-through"}`}>
                  <span className={`grid h-5 w-5 place-items-center rounded-full ${ok ? "bg-[#3f97ab]/25 text-[#86c9d4]" : "bg-white/10 text-white/40"}`}>
                    <Icon name={ok ? "check" : "x"} className="h-3 w-3" strokeWidth={3} />
                  </span>
                  {label}
                </li>
              );
            })}
          </ul>
        </div>

        <div className="rounded-[26px] bg-[var(--bz-night-2)] p-5">
          <p className="flex items-center gap-2 text-[0.9rem] font-extrabold">
            <Icon name="shield" className="h-4 w-4 text-[var(--bz-gold)]" /> Needs your approval
          </p>
          <p className="mt-1 text-[0.72rem] font-semibold text-white/45">I can propose these. They only happen after you approve.</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {approvalOnly.map((a) => (
              <span key={a} className="rounded-full bg-[#e5bd2e]/15 px-2.5 py-1 text-[0.7rem] font-extrabold text-[#efd56e]">
                {a}
              </span>
            ))}
          </div>
          <p className="mt-3 text-[0.72rem] font-semibold text-white/45">Never carried out by the system, even if approved:</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {never.map((a) => (
              <span key={a} className="rounded-full bg-[#f08a8a]/15 px-2.5 py-1 text-[0.7rem] font-extrabold text-[#f5a3a3]">
                {a}
              </span>
            ))}
          </div>
        </div>

        <Link href="/coo/audit-log?filter=ai" className="flex items-center gap-3 rounded-[26px] bg-white p-4 text-[var(--bz-ink)]">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--bz-lavender)]">
            <Icon name="log" className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block text-[0.82rem] font-extrabold">Every answer is logged</span>
            <span className="block text-[0.7rem] font-semibold text-black/50">{mode === "claude" ? `Model: ${activeModel()}` : "Open the audit log"}</span>
          </span>
          <Icon name="arrowRight" className="h-4 w-4" />
        </Link>
      </aside>
    </div>
  );
}
