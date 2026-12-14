import Image from "next/image";
import Link from "next/link";
import { AvatarChip } from "../../_components/avatar";
import { Icon, Verified } from "../../_components/icon";
import { delayedProjects } from "./data";
import { TypingInput } from "../../_components/typing";

export function AiMark({ size = "h-7 w-7" }: { size?: string }) {
  return (
    <span className={`grid shrink-0 place-items-center rounded-full bg-white ${size}`}>
      <Image src="/logo-full.png" alt="" width={441} height={463} className="h-[78%] w-auto" />
    </span>
  );
}

export function AiBubble({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex gap-2">
      <AiMark />
      <div className="bz-glass min-w-0 flex-1 rounded-2xl rounded-tl-md px-3.5 py-2.5 text-[0.8rem] font-semibold leading-relaxed">
        {children}
      </div>
    </div>
  );
}

export function UserBubble({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex justify-end">
      <p className="rounded-2xl rounded-tr-md bg-[var(--bz-ink)] px-3.5 py-2.5 text-[0.8rem] font-bold text-white">{children}</p>
    </div>
  );
}

export function SourceChips({ sources }: { sources: string }) {
  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[0.65rem] font-bold text-black/50">
      <span className="flex items-center gap-1 rounded-full bg-white/70 px-2 py-0.5">
        <Icon name="report" className="h-3 w-3" /> {sources}
      </span>
      <span className="flex items-center gap-1 rounded-full bg-white/70 px-2 py-0.5">
        <Icon name="log" className="h-3 w-3" /> Logged to audit trail
      </span>
    </div>
  );
}

/** Answer card listing delayed projects. `fit` hides rows on short screens. */
export function DelayedAnswer({ fit = [], showSources = true }: { fit?: string[]; showSources?: boolean }) {
  return (
    <AiBubble>
      <p>3 projects are past their deadline:</p>
      <ul className="mt-2 space-y-1.5">
        {delayedProjects.map((d, i) => (
          <li key={d.name} className={`flex items-center gap-2.5 rounded-xl bg-white/70 px-2.5 py-2 ${fit[i] ?? ""}`}>
            <AvatarChip person={d.owner} size="h-7 w-7" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2 text-[0.75rem] font-extrabold">
                <span className="truncate">{d.name}</span>
                <span className="shrink-0 text-[0.66rem] text-[#c0563f]">{d.late}</span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-[var(--bz-lavender)]">
                <div className="h-full rounded-full bg-[var(--bz-plum)]" style={{ width: `${d.progress}%` }} />
              </div>
            </div>
          </li>
        ))}
      </ul>
      {showSources && <SourceChips sources="Projects · Tasks" />}
    </AiBubble>
  );
}

export function Composer({ placeholder = "Ask your AI COO…", phrases }: { placeholder?: string; phrases?: string[] }) {
  return (
    <div className="flex items-center gap-2">
      <label className="bz-pane flex h-12 min-w-0 flex-1 items-center gap-2 rounded-full pl-4 pr-1.5 text-[var(--bz-ink)]">
        <Icon name="sparkles" className="h-4 w-4 shrink-0 text-[var(--bz-gold)]" />
        <TypingInput label="Ask the AI COO" phrases={phrases ?? [placeholder]} className="min-w-0 flex-1 bg-transparent text-[0.82rem] font-semibold outline-none placeholder:text-[#1b1d45]/45" />
        <button type="button" aria-label="Send" className="bz-glow-btn grid h-9 w-9 shrink-0 place-items-center rounded-full text-[#fff]">
          <Icon name="send" className="h-4 w-4" />
        </button>
      </label>
      <button type="button" aria-label="Voice input" className="bz-pane grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-[var(--bz-violet)]">
        <Icon name="mic" className="h-5 w-5" />
      </button>
    </div>
  );
}

export const assistantSurface = "radial-gradient(60% 40% at 100% 0%, rgb(140 98 179 / 0.14), transparent 70%), radial-gradient(50% 35% at 0% 100%, rgb(229 189 46 / 0.16), transparent 70%), rgb(255 255 255 / 0.72)";

export function AssistantIdentity({ action }: { action?: React.ReactNode }) {
  return (
    <header className="flex items-center gap-3">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white ring-4 ring-white/60">
        <Image src="/logo-full.png" alt="" width={441} height={463} className="h-9 w-auto" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="bz-display flex items-center gap-1.5 text-[1.25rem] font-semibold leading-tight">
          Buzz AI COO
          <Verified className="h-[18px] w-[18px] text-[var(--bz-violet)]" />
        </p>
        <p className="text-[0.75rem] font-semibold text-black/45">@company-wide access</p>
      </div>
      {action}
    </header>
  );
}

/** Overview card: today's briefing plus the latest answer, with a link to the full chat. */
export function AssistantPreview() {
  return (
    <section
      aria-label="AI COO assistant"
      className="relative flex flex-col gap-3 overflow-hidden rounded-[30px] p-5 text-[var(--bz-ink)] lg:h-full"
      style={{ background: assistantSurface }}
    >
      <div aria-hidden="true" className="pointer-events-none absolute -right-16 top-24 h-56 w-56 rounded-full bg-white/40 blur-2xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -left-10 bottom-40 h-48 w-48 rounded-full bg-[#e5bd2e]/30 blur-2xl" />

      <div className="relative">
        <AssistantIdentity
          action={
            <Link href="/coo/assistant" aria-label="Open full chat" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white shadow-sm">
              <Icon name="arrowRight" className="h-[18px] w-[18px]" />
            </Link>
          }
        />
      </div>

      <div className="relative flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden">
        <AiBubble>
          Revenue is up <b className="text-[var(--bz-violet)]">12%</b> this month, <b className="text-[var(--bz-violet)]">3 projects</b> are slipping and{" "}
          <b className="text-[var(--bz-violet)]">2 decisions</b> need your approval.
        </AiBubble>
        <div className="bz-h830 flex flex-col gap-2.5">
          <UserBubble>Which projects are delayed?</UserBubble>
          <DelayedAnswer fit={["", "bz-h900", "bz-h970"]} showSources={false} />
        </div>
      </div>

      <div className="bz-h900 relative flex flex-wrap gap-1.5">
        {["Who has the most overdue tasks?", "Monthly revenue", "Unusual attendance"].map((q) => (
          <Link key={q} href="/coo/assistant" className="rounded-full bg-white/60 px-3 py-1 text-[0.7rem] font-extrabold text-[var(--bz-violet)] transition-colors hover:bg-white">
            {q}
          </Link>
        ))}
      </div>

      <footer className="relative">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="bz-display text-[1.85rem] font-semibold leading-none">Daily Briefing</p>
            <p className="bz-display text-[1.35rem] font-semibold leading-tight text-black/25">#14 Dec</p>
          </div>
          <Link href="/coo/assistant" className="mb-1 shrink-0 text-[0.75rem] font-extrabold text-[var(--bz-violet)] underline-offset-2 hover:underline">
            Open chat →
          </Link>
        </div>
        <div className="mt-3">
          <Composer />
        </div>
      </footer>
    </section>
  );
}
