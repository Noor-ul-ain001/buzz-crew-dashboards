import { Icon } from "../../_components/icon";
import { requireRole } from "@/lib/auth/viewer";
import { activeModel, aiConfigured } from "@/lib/ai/client";
import { chatMessages } from "@/lib/ai/conversations";
import { AssistantChat, type InitialMessage } from "../../coo/_components/assistant-chat";

const suggestions = ["Who is overloaded right now?", "Which tasks are due today?", "Who was late this week?", "Who is on leave?"];

const canHelp = ["Workload and rebalancing", "Tasks due today and this week", "Attendance and punctuality", "Pending leave requests"];
const cannot = ["Salaries and payroll figures", "HR cases and warnings", "Personal medical notes"];

/** Reads `?q=` (streamed under Suspense — searchParams can't be awaited during prerender). */
export default async function AssistantView({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const q = (Array.isArray(sp.q) ? sp.q[0] : sp.q)?.trim() || undefined;
  const c = Number(Array.isArray(sp.c) ? sp.c[0] : sp.c) || null;
  const v = await requireRole("hr");
  const initial: InitialMessage[] = c
    ? (await chatMessages(v, c)).map((m) =>
        m.display.kind === "user"
          ? { role: "user", text: m.display.text }
          : { role: "assistant", text: m.display.text, mode: m.display.mode, sources: m.display.sources, approvals: m.display.approvals },
      )
    : [];
  const conversationId = c && initial.length ? c : null;

  return (
    <div className="grid grid-cols-1 gap-5 fit:h-full fit:min-h-0 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_340px] xl:gap-6">
      <AssistantChat
        key={conversationId ?? `new-${q ?? ""}`}
        base="/hr"
        conversationId={conversationId}
        initial={initial}
        mode={aiConfigured() ? "claude" : "offline"}
        engine={activeModel()}
        suggestions={suggestions}
        autoAsk={conversationId ? undefined : q}
      />

      <aside className="flex flex-col gap-4 fit:min-h-0 fit:overflow-y-auto">
        <div className="rounded-[24px] bg-white p-5">
          <p className="flex items-center gap-2 text-[0.92rem] font-extrabold text-[var(--bz-ink)]">
            <Icon name="sparkles" className="h-4 w-4 text-[var(--bz-plum)]" /> I can help with
          </p>
          <ul className="mt-3 space-y-2">
            {canHelp.map((c) => (
              <li key={c} className="flex items-center gap-2 text-[0.78rem] font-bold text-[var(--bz-ink)]/80">
                <span className="grid h-5 w-5 place-items-center rounded-full bg-[#dff1f2] text-[#25788c]">
                  <Icon name="check" className="h-3 w-3" strokeWidth={3} />
                </span>
                {c}
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-[24px] bg-white p-5">
          <p className="flex items-center gap-2 text-[0.92rem] font-extrabold text-[var(--bz-ink)]">
            <Icon name="lock" className="h-4 w-4 text-[var(--bz-plum)]" /> Kept private
          </p>
          <ul className="mt-3 space-y-2">
            {cannot.map((c) => (
              <li key={c} className="flex items-center gap-2 text-[0.78rem] font-bold text-[var(--bz-muted)]">
                <span className="grid h-5 w-5 place-items-center rounded-full bg-[#fde3e3] text-[#b5483a]">
                  <Icon name="x" className="h-3 w-3" strokeWidth={3} />
                </span>
                {c}
              </li>
            ))}
          </ul>
        </div>

        <p className="bz-pane mt-auto flex items-start gap-2 rounded-2xl p-4 text-[0.72rem] font-semibold leading-relaxed text-[var(--bz-muted)]">
          <Icon name="log" className="mt-0.5 h-4 w-4 shrink-0 text-[var(--bz-gold)]" />
          Your questions are recorded in the company audit log so access stays fair and accountable.
        </p>
      </aside>
    </div>
  );
}
