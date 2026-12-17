import type { Metadata } from "next";
import Link from "next/link";
import { after } from "next/server";
import { requireRole } from "@/lib/auth/viewer";
import { aiConfigured } from "@/lib/ai/client";
import { listApprovals } from "@/lib/erp/approvals";
import { refreshRecommendations, runScheduled } from "@/lib/erp/automation";
import { fmtTime, officeTime, relativeDay } from "@/lib/erp/dates";
import { latestReport } from "@/lib/erp/reports";
import { companySnapshot } from "@/lib/erp/queries";
import { AvatarChip } from "../_components/avatar";
import { ActivityCard, CtaCard, FeatureCard, GlassCard, HomeGrid, PromptHero, RailCard } from "../_components/glass";
import { Icon } from "../_components/icon";
import { DecisionButtons } from "./_components/decision-buttons";
import { initials, pkr, pkrShort, signed, toPerson } from "./_components/erp-ui";

export const metadata: Metadata = {
  title: "COO Dashboard · The Buzz Crew",
};

const ask = (q: string) => `/coo/assistant?q=${encodeURIComponent(q)}`;

const chips = [
  { label: "Generate report", icon: "report", href: "/coo/reports", tint: "#6b3f98" },
  { label: "Delayed projects", icon: "alert", href: ask("Which projects are delayed?"), tint: "#c0563f" },
  { label: "Team today", icon: "fingerprint", href: "/coo/team", tint: "#3f97ab" },
  { label: "Priorities", icon: "sliders", href: ask("What should I prioritise this week?"), tint: "#8a6a0c" },
] as const;

export default async function CooOverviewPage() {
  const v = await requireRole("coo");

  // Daily automation: recommendations now (fast, rule-based), reports after the response.
  await refreshRecommendations(v);
  after(() => runScheduled(v).catch(() => undefined));

  const snap = await companySnapshot(v);
  const approvals = await listApprovals(v, { status: "pending" });
  const daily = await latestReport(v, "daily");
  const first = v.name.split(" ")[0];
  const hour = officeTime().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const mtd = snap.revenue.month_to_date;

  const pulses = [
    { dept: "Sales", label: `meetings booked in 7 days (${signed(snap.meetings_last_7d.change_pct)})`, metric: String(snap.meetings_last_7d.total), icon: "briefcase", tint: "#6b3f98", q: "Which sales agents booked meetings this week?" },
    { dept: "Projects", label: "projects behind schedule", metric: String(snap.delayed_projects), icon: "tasks", tint: "#4b2f86", q: "Which projects are delayed?" },
    { dept: "Team", label: `checked in today (${snap.attendance.late} late, ${snap.attendance.not_in_yet} not in yet)`, metric: `${snap.attendance.checked_in}/${snap.attendance.headcount}`, icon: "fingerprint", tint: "#25788c", q: "Show unusual attendance patterns this week" },
    { dept: "Finance", label: `client payments pending, ${pkr(snap.pending_payments.overdue)} overdue`, metric: pkrShort(snap.pending_payments.total), icon: "wallet", tint: "#8a6a0c", q: "Which client payments are overdue?" },
  ] as const;

  return (
    <HomeGrid
      rail={
        <>
          <FeatureCard
            title="Buzz AI COO"
            text={aiConfigured() ? "Company-wide answers from live ERP data." : "Running offline. Add an API key for free-form questions."}
            href="/coo/assistant"
            badge={daily ? `Daily briefing · ${fmtTime(daily.created_at)}` : "Daily briefing · preparing"}
          />
          <RailCard
            title={`Needs your approval${approvals.length ? ` (${approvals.length})` : ""}`}
            action={
              <Link href="/coo/approvals?tab=approvals" className="text-[0.7rem] font-extrabold text-[var(--bz-violet)] hover:underline">
                View all
              </Link>
            }
          >
            {approvals.length ? (
              <ul className="space-y-2">
                {approvals.slice(0, 4).map((a) => (
                  <li key={a.id} className="flex items-center gap-2">
                    {a.subject ? (
                      <AvatarChip person={toPerson(a.subject.name, a.subject.avatar)} size="h-7 w-7" />
                    ) : (
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#e5bd2e] text-[0.6rem] font-extrabold">{initials(a.department ?? "AI")}</span>
                    )}
                    <Link href="/coo/approvals?tab=approvals" title={a.rationale} className="min-w-0 flex-1 truncate text-[0.76rem] font-bold hover:underline">
                      {a.title}
                    </Link>
                    <DecisionButtons id={a.id} title={a.title} sensitive={a.sensitive} tone="rail" />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[0.74rem] font-semibold text-[#1b1d45]/50">Nothing waiting. New proposals from Buzz AI land here.</p>
            )}
          </RailCard>
          <div className="bz-h760">
            <ActivityCard
              title="Today at a glance"
              rows={[
                { label: "Revenue MTD", value: `${pkr(mtd.collected)} (${signed(mtd.collected_vs_last_month_pct)})` },
                { label: "Attendance", value: `${snap.attendance.rate}%` },
                { label: "Overdue tasks", value: String(snap.overdue_tasks) },
              ]}
              points={snap.revenue.months.map((m) => m.collected)}
            />
          </div>
          <div className="lg:mt-auto">
            <CtaCard
              icon="report"
              title="Daily Briefing"
              text={daily ? `${relativeDay(daily.created_at)} · ${daily.content.highlights[0] ?? daily.content.headline.value}` : "Generating now…"}
              href={daily ? `/coo/reports/${daily.id}` : "/coo/reports"}
            />
          </div>
        </>
      }
    >
      <PromptHero
        title={[`${greeting}, ${first}.`, "What do you need today?"]}
        placeholder={["Ask Buzz AI about people, sales, projects or payments…", "Which projects are behind schedule?", "Show unpaid invoices over 30 days", "Who booked the most meetings this week?"]}
        chips={[...chips]}
        action="/coo/assistant"
        footnote={`Live ERP data · ${snap.overdue_tasks} overdue tasks · ${approvals.length} awaiting approval`}
      />

      <div className="bz-stagger mx-auto grid w-full max-w-[760px] grid-cols-2 gap-3 md:grid-cols-4">
        {pulses.map((p) => (
          <GlassCard key={p.dept} title={p.dept} note={p.label} value={p.metric} icon={p.icon} tint={p.tint} href={p.dept === "Team" ? "/coo/team" : ask(p.q)} />
        ))}
      </div>

      <p className="mx-auto flex items-center gap-1.5 text-[0.7rem] font-bold text-[#1b1d45]/45">
        <Icon name="shield" className="h-3.5 w-3.5" /> Buzz AI analyses and recommends; changes wait for your approval.
      </p>
    </HomeGrid>
  );
}
