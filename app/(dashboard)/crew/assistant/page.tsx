import type { Metadata } from "next";
import { TypedReply, TypingInput } from "../../_components/typing";
import { PageMark } from "../../_components/low-poly";
import Image from "next/image";
import { Icon } from "../../_components/icon";

export const metadata: Metadata = {
  title: "Ask AI · The Buzz Crew",
};

const canHelp = ["Your tasks and deadlines", "Your attendance and leave", "Team progress and the leaderboard", "Company policies and how-tos"];
const cannot = ["Other people's salaries", "HR cases and warnings", "Company finances"];
const prompts = ["What's due this week?", "How many leave days do I have?", "Summarise my day"];

function AiMark() {
  return (
    <span className="bz-keep-light grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white shadow-sm">
      <Image src="/logo-full.png" alt="" width={441} height={463} className="h-6 w-auto" />
    </span>
  );
}

function Ai({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex gap-2">
      <AiMark />
      <div className="min-w-0 flex-1 rounded-2xl rounded-tl-md bg-white px-4 py-3 text-[0.82rem] font-semibold leading-relaxed text-[var(--bz-ink)] shadow-sm">
        {children}
      </div>
    </div>
  );
}

function Me({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex justify-end">
      <p className="rounded-2xl rounded-tr-md bg-[var(--bz-ink)] px-4 py-2.5 text-[0.82rem] font-bold text-white">{children}</p>
    </div>
  );
}

export default function CrewAssistantPage() {
  return (
    <div className="grid grid-cols-1 gap-5 lg:h-full lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_340px] xl:gap-6">
      <main className="bz-crew-chat flex min-h-0 flex-col gap-4 rounded-[28px] p-4 sm:p-5">
        <div>
          <h1 className="bz-display flex items-center gap-3 text-[1.8rem] font-semibold text-[var(--bz-ink)]">
            <PageMark seed={6} />
            Ask AI</h1>
          <p className="text-[0.75rem] font-semibold text-[var(--bz-muted)]">Answers come from your own records in the ERP.</p>
        </div>

        <div className="bz-stagger flex min-h-0 flex-1 flex-col justify-end gap-3 overflow-hidden">
          <div className="bz-h760 flex flex-col gap-3">
            <Me>What&rsquo;s due this week?</Me>
            <Ai>
              You have <b>6 tasks</b> due this week. The most urgent is <b>Client Portal UI</b>, due today (about 45 min left).
              <div className="mt-2 flex flex-wrap gap-1.5">
                {["Client Portal UI · Today", "Q4 Sales Deck · Mon", "Brand Refresh · Tue"].map((t) => (
                  <span key={t} className="rounded-full bg-[#efe5fa] px-2.5 py-1 text-[0.7rem] font-extrabold text-[var(--bz-plum)]">
                    {t}
                  </span>
                ))}
              </div>
            </Ai>
          </div>

          <Me>Can you show me my team&rsquo;s salaries?</Me>
          <Ai>
            <span className="flex items-start gap-2">
              <Icon name="lock" className="mt-0.5 h-4 w-4 shrink-0 text-[var(--bz-plum)]" />
              <TypedReply text="Sorry, salary information is confidential and only management can see it. I can show your own payslips, or help you ask HR a question." />
            </span>
          </Ai>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {prompts.map((p) => (
            <button key={p} type="button" className="rounded-full bg-white px-3 py-1 text-[0.72rem] font-extrabold text-[var(--bz-violet)] shadow-sm">
              {p}
            </button>
          ))}
        </div>
        <label className="bz-pane flex h-12 items-center gap-2 rounded-full pl-4 pr-1.5 text-[var(--bz-ink)]">
          <Icon name="sparkles" className="h-4 w-4 shrink-0 text-[var(--bz-gold)]" />
          <TypingInput label="Ask a question" phrases={["Ask about your tasks, attendance or leave…", "When is Client Portal UI due?", "How many sick days have I used?", "What did I finish last week?"]} className="min-w-0 flex-1 bg-transparent text-[0.82rem] font-semibold outline-none placeholder:text-[#1b1d45]/45" />
          <button type="button" aria-label="Send" className="bz-glow-btn grid h-9 w-9 shrink-0 place-items-center rounded-full text-[#fff]">
            <Icon name="send" className="h-4 w-4" />
          </button>
        </label>
      </main>

      <aside className="flex flex-col gap-4 lg:min-h-0">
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
