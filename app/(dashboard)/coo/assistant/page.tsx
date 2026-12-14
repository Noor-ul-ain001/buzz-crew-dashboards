import type { Metadata } from "next";
import Link from "next/link";
import { AvatarChip } from "../../_components/avatar";
import { Icon } from "../../_components/icon";
import { TypedReply } from "../../_components/typing";
import { AiBubble, AssistantIdentity, Composer, SourceChips, UserBubble, assistantSurface } from "../_components/assistant-panel";
import { meetingsThisWeek, pendingByEmployee } from "../_components/data";

export const metadata: Metadata = {
  title: "AI Assistant · The Buzz Crew",
};

const history = [
  { day: "Today", items: ["Pending tasks by employee", "Meetings booked this week", "Which projects are delayed?"] },
  { day: "Yesterday", items: ["What is our monthly revenue?", "Late check-ins this week"] },
  { day: "This week", items: ["Workload by department", "Unpaid invoices over 30 days"] },
];

const suggestions = ["Which projects are delayed?", "What is our monthly revenue?", "Who has the most overdue tasks?", "Show unusual attendance"];

const access = ["Employees & HR", "Attendance", "Tasks & projects", "Sales pipeline", "Invoices & payments"];
const approvalOnly = ["Reassigning tasks", "Salary changes", "Warnings", "Terminations"];

export default function CooAssistantPage() {
  return (
    <div className="grid gap-5 lg:h-full lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_270px] xl:grid-cols-[minmax(0,1fr)_290px] 2xl:grid-cols-[250px_minmax(0,1fr)_300px] xl:gap-6">
      {/* conversation history */}
      <aside className="hidden flex-col rounded-[26px] bg-[var(--bz-night-2)] p-4 lg:min-h-0 2xl:flex">
        <button type="button" className="flex h-11 items-center justify-center gap-2 rounded-full bg-white text-[0.8rem] font-extrabold text-[var(--bz-ink)]">
          <Icon name="plus" className="h-4 w-4" /> New question
        </button>
        <div className="mt-4 min-h-0 flex-1 space-y-4 overflow-hidden">
          {history.map((g, gi) => (
            <div key={g.day} className={gi === 2 ? "bz-h830" : ""}>
              <p className="px-2 text-[0.68rem] font-extrabold uppercase tracking-wider text-white/35">{g.day}</p>
              <ul className="mt-1.5 space-y-0.5">
                {g.items.map((q, i) => (
                  <li
                    key={q}
                    className={`cursor-pointer truncate rounded-xl px-3 py-2 text-[0.78rem] font-bold ${
                      gi === 0 && i === 0 ? "bg-white/10 text-white" : "text-white/60 hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    {q}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </aside>

      {/* chat */}
      <section
        aria-label="Conversation"
        className="relative flex flex-col gap-4 overflow-hidden rounded-[30px] p-5 text-[var(--bz-ink)] lg:min-h-0 xl:p-6"
        style={{ background: assistantSurface }}
      >
        <AssistantIdentity
          action={
            <button type="button" aria-label="Download conversation" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white shadow-sm">
              <Icon name="download" className="h-[18px] w-[18px]" />
            </button>
          }
        />

        <div className="bz-stagger flex min-h-0 flex-1 flex-col justify-end gap-3 overflow-hidden">
          <div className="bz-h830 flex flex-col gap-3">
            <UserBubble>Which employees have pending tasks?</UserBubble>
            <AiBubble>
              <p>12 people have pending work. The heaviest loads:</p>
              <ul className="mt-2 grid gap-1.5 sm:grid-cols-3">
                {pendingByEmployee.map((p) => (
                  <li key={p.person.name} className="flex items-center gap-2 rounded-xl bg-white/70 px-2.5 py-2">
                    <AvatarChip person={p.person} size="h-7 w-7" />
                    <div className="min-w-0 leading-tight">
                      <p className="truncate text-[0.74rem] font-extrabold">{p.person.name.split(" ")[0]}</p>
                      <p className="text-[0.64rem] font-bold text-black/50">
                        {p.pending} pending · <span className={p.overdue ? "text-[#c0563f]" : ""}>{p.overdue} overdue</span>
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
              <SourceChips sources="Tasks · Employees" />
            </AiBubble>
          </div>

          <UserBubble>Which sales agents booked meetings this week?</UserBubble>
          <AiBubble>
            <p>
              <b className="text-[var(--bz-violet)]">18 meetings</b> were booked by 3 agents, up 12% on last week.
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {meetingsThisWeek.map((m) => (
                <span key={m.person.name} className="flex items-center gap-1.5 rounded-full bg-white/70 py-1 pl-1 pr-3 text-[0.74rem] font-extrabold">
                  <AvatarChip person={m.person} size="h-6 w-6" ring="ring-0" />
                  {m.person.name.split(" ")[0]} · {m.count}
                </span>
              ))}
            </div>
            <SourceChips sources="Sales · Calendar" />
          </AiBubble>

          <AiBubble>
            <TypedReply
              text="Zara is close to capacity. I can suggest moving 2 new leads to Alice; it will wait for your approval."
              after={
                <span className="mt-2 flex gap-2">
                  <button type="button" className="rounded-full bg-[var(--bz-violet)] px-3 py-1 text-[0.72rem] font-extrabold text-white">
                    Suggest it
                  </button>
                  <button type="button" className="rounded-full bg-white/80 px-3 py-1 text-[0.72rem] font-extrabold">
                    Not now
                  </button>
                </span>
              }
            />
          </AiBubble>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {suggestions.map((s, i) => (
            <button
              key={s}
              type="button"
              className={`rounded-full bg-white/70 px-3 py-1 text-[0.72rem] font-extrabold text-[var(--bz-violet)] ${i > 1 ? "hidden sm:block" : ""}`}
            >
              {s}
            </button>
          ))}
        </div>
        <Composer phrases={["Ask about people, sales, projects…", "Who has the most overdue tasks?", "Compare revenue with last month", "Draft a note to the Ops team"]} />
      </section>

      {/* access and guard rails */}
      <aside className="flex flex-col gap-4 lg:min-h-0">
        <div className="rounded-[26px] bg-[var(--bz-night-2)] p-5">
          <p className="flex items-center gap-2 text-[0.9rem] font-extrabold">
            <Icon name="lock" className="h-4 w-4 text-[var(--bz-gold)]" /> What I can read
          </p>
          <ul className="mt-3 space-y-2">
            {access.map((a) => (
              <li key={a} className="flex items-center gap-2 text-[0.78rem] font-bold text-white/75">
                <span className="grid h-5 w-5 place-items-center rounded-full bg-[#3f97ab]/25 text-[#86c9d4]">
                  <Icon name="check" className="h-3 w-3" strokeWidth={3} />
                </span>
                {a}
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-[26px] bg-[var(--bz-night-2)] p-5">
          <p className="flex items-center gap-2 text-[0.9rem] font-extrabold">
            <Icon name="shield" className="h-4 w-4 text-[var(--bz-gold)]" /> Needs your approval
          </p>
          <p className="mt-1 text-[0.72rem] font-semibold text-white/45">I can suggest these, but never do them on my own.</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {approvalOnly.map((a) => (
              <span key={a} className="rounded-full bg-[#e5bd2e]/15 px-2.5 py-1 text-[0.7rem] font-extrabold text-[#efd56e]">
                {a}
              </span>
            ))}
          </div>
        </div>

        <Link href="/coo/audit-log" className="flex items-center gap-3 rounded-[26px] bg-white p-4 text-[var(--bz-ink)]">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--bz-lavender)]">
            <Icon name="log" className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block text-[0.82rem] font-extrabold">Every answer is logged</span>
            <span className="block text-[0.7rem] font-semibold text-black/50">Open the audit log</span>
          </span>
          <Icon name="arrowRight" className="h-4 w-4" />
        </Link>
      </aside>
    </div>
  );
}
