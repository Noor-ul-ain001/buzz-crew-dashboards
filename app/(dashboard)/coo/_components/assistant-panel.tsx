import Image from "next/image";
import { Icon, Verified } from "../../_components/icon";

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
      <div className="bz-glass min-w-0 flex-1 rounded-2xl rounded-tl-md px-3.5 py-2.5 text-[0.8rem] font-semibold leading-relaxed">{children}</div>
    </div>
  );
}

export function UserBubble({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex justify-end">
      <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-tr-md bg-[var(--bz-ink)] px-3.5 py-2.5 text-[0.8rem] font-bold text-white">{children}</p>
    </div>
  );
}

const scopeLabel: Record<string, string> = {
  people: "Employees",
  attendance: "Attendance",
  tasks: "Tasks",
  projects: "Projects",
  sales: "Sales",
  finance: "Invoices & revenue",
  payroll: "Payroll",
  workflows: "Workflows",
  governance: "Approvals",
  "sql query": "SQL query",
};

/** The data an answer was built from, and the audit note. */
export function SourceChips({ sources, offline = false }: { sources: string[]; offline?: boolean }) {
  const names = [...new Set(sources.map((s) => scopeLabel[s] ?? s))];
  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[0.65rem] font-bold text-black/50">
      {names.length ? (
        <span className="flex items-center gap-1 rounded-full bg-white/70 px-2 py-0.5">
          <Icon name="report" className="h-3 w-3" /> {names.join(" · ")}
        </span>
      ) : null}
      <span className="flex items-center gap-1 rounded-full bg-white/70 px-2 py-0.5">
        <Icon name="log" className="h-3 w-3" /> Logged to audit trail
      </span>
      {offline ? <span className="rounded-full bg-[#e5bd2e]/25 px-2 py-0.5 text-[#8a6a0c]">Offline mode</span> : null}
    </div>
  );
}

export const assistantSurface =
  "radial-gradient(60% 40% at 100% 0%, rgb(140 98 179 / 0.14), transparent 70%), radial-gradient(50% 35% at 0% 100%, rgb(229 189 46 / 0.16), transparent 70%), rgb(255 255 255 / 0.72)";

const identity = {
  "/coo": { name: "Buzz AI COO", scope: "@company-wide access" },
  "/hr": { name: "Buzz AI for HR", scope: "@people, attendance & tasks" },
  "/crew": { name: "Buzz AI", scope: "@your own data only" },
} as const;

export function AssistantIdentity({ action, mode, engine, base = "/coo" }: { action?: React.ReactNode; mode: "claude" | "offline"; engine?: string; base?: keyof typeof identity }) {
  return (
    <header className="flex items-center gap-3">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white ring-4 ring-white/60">
        <Image src="/logo-full.png" alt="" width={441} height={463} className="h-9 w-auto" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="bz-display flex items-center gap-1.5 text-[1.25rem] font-semibold leading-tight">
          {identity[base].name}
          <Verified className="h-[18px] w-[18px] text-[var(--bz-violet)]" />
        </p>
        <p className="text-[0.75rem] font-semibold text-black/45">
          {identity[base].scope} ·{" "}
          {mode === "claude" ? <span className="text-[#237482]">{(engine ?? "AI").split(" · ")[0]} connected</span> : <span className="text-[#8a6a0c]">offline mode (no API key)</span>}
        </p>
      </div>
      {action}
    </header>
  );
}
