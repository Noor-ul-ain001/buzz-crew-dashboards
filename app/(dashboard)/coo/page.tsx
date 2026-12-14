import type { Metadata } from "next";
import Link from "next/link";
import { AvatarChip } from "../_components/avatar";
import { ActivityCard, CtaCard, FeatureCard, GlassCard, HomeGrid, PromptHero, RailCard } from "../_components/glass";
import { Icon } from "../_components/icon";
import { alerts } from "./_components/data";
import { pulses } from "./_components/pulses";

export const metadata: Metadata = {
  title: "COO Dashboard · The Buzz Crew",
};

const chips = [
  { label: "Generate report", icon: "report", href: "/coo/reports", tint: "#6b3f98" },
  { label: "Delayed projects", icon: "alert", href: "/coo/assistant", tint: "#c0563f" },
  { label: "Attendance", icon: "fingerprint", href: "/coo/assistant", tint: "#3f97ab" },
  { label: "More", icon: "sliders", href: "/coo/assistant", tint: "#8a6a0c" },
] as const;

export default function CooOverviewPage() {
  const approvals = alerts.filter((a) => a.status === "approval");

  return (
    <HomeGrid
      rail={
        <>
          <FeatureCard title="Buzz AI COO" text="Company-wide answers from live ERP data." href="/coo/assistant" badge="Daily briefing · 08:30" />
          <RailCard
            title="Needs your approval"
            action={<Link href="/coo/approvals" className="text-[0.7rem] font-extrabold text-[var(--bz-violet)] hover:underline">View all</Link>}
          >
            <ul className="space-y-2">
              {approvals.map((a) => (
                <li key={a.event} className="flex items-center gap-2">
                  {typeof a.from === "string" ? null : <AvatarChip person={a.from} size="h-7 w-7" />}
                  <span className="min-w-0 flex-1 truncate text-[0.76rem] font-bold">{a.event}</span>
                  <button type="button" aria-label={`Approve: ${a.event}`} className="grid h-7 w-7 place-items-center rounded-full bg-[#3f97ab] text-[#fff]">
                    <Icon name="check" className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" aria-label={`Decline: ${a.event}`} className="grid h-7 w-7 place-items-center rounded-full bg-[#1b1d45]/[0.06]">
                    <Icon name="x" className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          </RailCard>
          <div className="bz-h760">
            <ActivityCard
              title="Today at a glance"
              rows={[
                { label: "Revenue MTD", value: "+12%" },
                { label: "Attendance", value: "92%" },
                { label: "Overdue tasks", value: "14" },
              ]}
              points={[12, 18, 14, 22, 19, 27, 24, 31, 28, 35, 33, 40]}
            />
          </div>
          <div className="lg:mt-auto">
            <CtaCard icon="report" title="Daily Briefing" text="#14 Dec · generated 08:30" href="/coo/reports" />
          </div>
        </>
      }
    >
      <PromptHero
        title={["Good morning, Sara.", "What do you need today?"]}
        placeholder={["Ask Buzz AI about people, sales, projects or payments…", "Which projects are behind schedule?", "Show unpaid invoices over 30 days", "Who booked the most meetings this week?"]}
        chips={[...chips]}
      />

      <div className="bz-stagger mx-auto grid w-full max-w-[760px] grid-cols-2 gap-3 md:grid-cols-4">
        {pulses.map((p) => (
          <GlassCard key={p.dept} title={p.dept} note={p.label} value={p.metric} icon={p.icon} tint={p.ink} href="/coo/reports" />
        ))}
      </div>
    </HomeGrid>
  );
}
