import Link from "next/link";
import type { Activity, TeamDay } from "@/lib/erp/work";
import { fmtTime, iso, relativeDay } from "@/lib/erp/dates";
import { toPerson } from "../coo/_components/erp-ui";
import { AvatarChip } from "./avatar";
import { Icon, type IconName } from "./icon";

/* Shared by HR and the COO: who's in today, and what just happened. */

const dayMeta: Record<TeamDay["status"], { label: string; cls: string }> = {
  present: { label: "On time", cls: "bg-[#dff1f2] text-[#25788c]" },
  late: { label: "Late", cls: "bg-[#fbf0c8] text-[#8a6a0c]" },
  remote: { label: "Remote", cls: "bg-[#efe5fa] text-[#6b3f98]" },
  leave: { label: "On leave", cls: "bg-[#c8acdf]/40 text-[#5b3f86]" },
  absent: { label: "Absent", cls: "bg-[#c0563f]/15 text-[#c0563f]" },
  not_in: { label: "Not in yet", cls: "bg-[#1b1d45]/[0.06] text-[#1b1d45]/55" },
};

export function AttendanceSummary({ team }: { team: TeamDay[] }) {
  const inNow = team.filter((t) => t.check_in && !t.check_out).length;
  const late = team.filter((t) => t.status === "late").length;
  const left = team.filter((t) => t.check_out).length;
  const notIn = team.filter((t) => t.status === "not_in").length;
  const stats: { label: string; value: number; icon: IconName; tone: string }[] = [
    { label: "In the office now", value: inNow, icon: "fingerprint", tone: "bg-[#dff1f2] text-[#25788c]" },
    { label: "Late today", value: late, icon: "clock", tone: "bg-[#fbf0c8] text-[#8a6a0c]" },
    { label: "Checked out", value: left, icon: "check", tone: "bg-[#efe5fa] text-[#6b3f98]" },
    { label: "Not in yet", value: notIn, icon: "alert", tone: "bg-[#c0563f]/12 text-[#c0563f]" },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {stats.map((s) => (
        <div key={s.label} className="bz-lift flex items-center gap-3 rounded-[22px] bg-white p-3.5">
          <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl ${s.tone}`}>
            <Icon name={s.icon} className="h-5 w-5" />
          </span>
          <div className="min-w-0 leading-tight">
            <p className="bz-display text-[1.35rem] font-semibold text-[var(--bz-ink)]">{s.value}</p>
            <p className="truncate text-[0.7rem] font-bold text-[var(--bz-muted)]">{s.label}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

/** With `message`, each person (but the viewer, `selfId`) gets a button opening a private chat on that messages page. */
export function TeamTodayList({ team, message, selfId }: { team: TeamDay[]; message?: string; selfId?: number }) {
  return (
    <ul>
      {team.map((t) => {
        const m = dayMeta[t.status] ?? dayMeta.not_in;
        return (
          <li key={t.person.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-t border-black/[0.05] py-2.5 first:border-t-0 sm:grid-cols-[minmax(0,1fr)_70px_70px_auto]">
            <span className="flex min-w-0 items-center gap-2.5">
              <AvatarChip person={toPerson(t.person.name, t.person.avatar)} size="h-8 w-8" ring="ring-0" />
              <span className="min-w-0 leading-tight">
                <span className="block truncate text-[0.8rem] font-extrabold">{t.person.name}</span>
                <span className="block truncate text-[0.66rem] font-semibold text-[#1b1d45]/50">{t.person.job_title}</span>
              </span>
            </span>
            <span className="hidden text-[0.74rem] font-bold text-[#1b1d45]/55 sm:block">
              In <b className="text-[var(--bz-ink)]">{t.check_in ?? "—"}</b>
            </span>
            <span className="hidden text-[0.74rem] font-bold text-[#1b1d45]/55 sm:block">
              Out <b className="text-[var(--bz-ink)]">{t.check_out ?? (t.check_in ? "…" : "—")}</b>
            </span>
            <span className="flex items-center justify-self-end gap-2">
              <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[0.64rem] font-extrabold ${m.cls}`}>{m.label}</span>
              {message && t.person.id !== selfId ? (
                <Link
                  href={`${message}?to=${t.person.id}`}
                  aria-label={`Message ${t.person.name}`}
                  title="Message privately"
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#1b1d45]/[0.05] text-[var(--bz-violet)] transition-colors hover:bg-[#1b1d45]/[0.09]"
                >
                  <Icon name="chat" className="h-3.5 w-3.5" strokeWidth={2.2} />
                </Link>
              ) : null}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

const kindIcon: Record<string, { icon: IconName; tone: string }> = {
  task_assigned: { icon: "plus", tone: "bg-[#efe5fa] text-[#6b3f98]" },
  task_status: { icon: "tasks", tone: "bg-[#dff1f2] text-[#25788c]" },
  check_in: { icon: "fingerprint", tone: "bg-[#dff1f2] text-[#25788c]" },
  check_out: { icon: "arrowRight", tone: "bg-[#fbf0c8] text-[#8a6a0c]" },
  leave_requested: { icon: "calendar", tone: "bg-[#efe5fa] text-[#6b3f98]" },
  leave_decided: { icon: "calendar", tone: "bg-[#dff1f2] text-[#25788c]" },
  report: { icon: "report", tone: "bg-[#fbf0c8] text-[#8a6a0c]" },
};

export function ActivityFeed({ items, empty = "Nothing yet today." }: { items: Activity[]; empty?: string }) {
  if (!items.length) return <p className="py-6 text-center text-[0.76rem] font-bold text-[#1b1d45]/45">{empty}</p>;
  return (
    <ul className="space-y-1">
      {items.map((a) => {
        const k = a.text.includes(" completed ") ? { icon: "check" as IconName, tone: "bg-[#3fbf7f]/18 text-[#1f7a4d]" } : (kindIcon[a.kind] ?? kindIcon.task_status);
        return (
          <li key={a.id} className="flex items-start gap-2.5 rounded-xl px-1 py-1.5">
            <span className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full ${k.tone}`}>
              <Icon name={k.icon} className="h-3.5 w-3.5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[0.76rem] font-bold leading-snug">{a.text}</span>
              <span className="block text-[0.64rem] font-semibold text-[#1b1d45]/45">
                {relativeDay(iso(new Date(a.at)))} · {fmtTime(a.at)}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
