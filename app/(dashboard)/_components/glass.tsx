import Link from "next/link";
import { Icon, type IconName } from "./icon";
import { LowPoly } from "./low-poly";
import { TypeLines, TypingTextarea } from "./typing";

/** Big centred question with a composer and quick-action chips. */
export function PromptHero({
  title,
  placeholder,
  chips,
  action,
  footnote = "Answers come from live ERP data",
}: {
  title: string[];
  placeholder: string[];
  chips: { label: string; icon: IconName; href: string; tint: string }[];
  /** when set, the composer submits `?q=<question>` to this URL */
  action?: string;
  footnote?: string;
}) {
  const Box = action ? "form" : "label";
  return (
    <section className="bz-stagger flex flex-col items-center text-center">
      <h1 className="bz-display max-w-[560px] text-[1.75rem] font-semibold leading-[1.15] sm:text-[2.15rem]">
        <TypeLines lines={title} />
      </h1>
      <Box {...(action ? { action, method: "get" } : {})} className="bz-pane mt-5 flex w-full max-w-[720px] flex-col rounded-[26px] p-4 text-left">
        <TypingTextarea
          name={action ? "q" : undefined}
          label="Ask Buzz AI"
          phrases={placeholder}
          className="w-full resize-none bg-transparent text-[0.9rem] font-semibold outline-none placeholder:text-[#1b1d45]/40"
        />
        <span className="mt-2 flex items-center justify-end sm:justify-between">
          <span className="hidden items-center gap-1.5 text-[#1b1d45]/45 sm:flex">
            <Icon name="plus" className="h-4 w-4" />
            <span className="text-[0.7rem] font-bold">{footnote}</span>
          </span>
          <span className="flex items-center gap-2">
            <button type="button" aria-label="Voice input" className="grid h-10 w-10 place-items-center rounded-full bg-[#1b1d45]/[0.05] text-[var(--bz-violet)]">
              <Icon name="mic" className="h-[18px] w-[18px]" />
            </button>
            <button type={action ? "submit" : "button"} aria-label="Send" className="bz-glow-btn grid h-10 w-10 place-items-center rounded-full text-[#fff]">
              <Icon name="send" className="h-[18px] w-[18px]" />
            </button>
          </span>
        </span>
      </Box>
      <div className="mt-3 flex max-w-[720px] flex-wrap justify-center gap-2">
        {chips.map((c) => (
          <Link key={c.label} href={c.href} className="bz-pane flex h-10 items-center gap-2 rounded-2xl px-3.5 text-[0.78rem] font-extrabold transition-transform hover:-translate-y-0.5">
            <span className="grid h-6 w-6 place-items-center rounded-lg" style={{ background: `${c.tint}26`, color: c.tint }}>
              <Icon name={c.icon} className="h-3.5 w-3.5" />
            </span>
            {c.label}
          </Link>
        ))}
      </div>
    </section>
  );
}

/** Tall glass card: two-line title, small note, value, icon at the bottom. */
export function GlassCard({
  title,
  note,
  value,
  icon,
  tint,
  href,
  className = "",
}: {
  title: string;
  note: string;
  value?: string;
  icon: IconName;
  tint: string;
  href: string;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={`bz-pane group relative flex min-h-[150px] flex-col overflow-hidden rounded-[22px] p-4 transition-transform hover:-translate-y-1 ${className}`}
    >
      <span aria-hidden="true" className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full blur-2xl" style={{ background: `${tint}40` }} />
      <span className="relative text-[0.95rem] font-extrabold leading-snug">{title}</span>
      <span className="relative mt-1 text-[0.72rem] font-semibold text-[#1b1d45]/50">{note}</span>
      <span className="relative mt-auto flex items-end justify-between gap-2 pt-4">
        <span className="grid h-9 w-9 place-items-center rounded-xl" style={{ background: `${tint}22`, color: tint }}>
          <Icon name={icon} className="h-[18px] w-[18px]" />
        </span>
        {value ? (
          <span className="bz-display text-[1.45rem] font-semibold leading-none" style={{ color: tint }}>
            {value}
          </span>
        ) : null}
      </span>
    </Link>
  );
}

/** Right-column pane with a title row. */
export function RailCard({ title, action, children, className = "" }: { title: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`bz-pane rounded-[22px] p-4 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[0.85rem] font-extrabold">{title}</h2>
        {action}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** Feature card with the logo's faceted art, like a product highlight. */
export function FeatureCard({ title, text, href, badge }: { title: string; text: string; href: string; badge?: string }) {
  return (
    <Link href={href} className="bz-pane group relative flex min-h-[150px] overflow-hidden rounded-[22px] p-4">
      <div className="relative z-10 max-w-[54%]">
        <p className="flex items-center gap-1.5 text-[0.95rem] font-extrabold">
          {title}
          <Icon name="sparkles" className="h-3.5 w-3.5 text-[var(--bz-gold)]" />
        </p>
        <p className="mt-1 text-[0.72rem] font-semibold leading-snug text-[#1b1d45]/55">{text}</p>
        {badge ? <span className="mt-3 inline-block rounded-full bg-[#1b1d45]/[0.06] px-2.5 py-1 text-[0.66rem] font-extrabold text-[var(--bz-violet)]">{badge}</span> : null}
      </div>
      <div
        aria-hidden="true"
        className="bz-float absolute -bottom-8 -right-8 h-[140px] w-[150px] rotate-[-8deg] overflow-hidden rounded-[28px] shadow-[0_20px_40px_-20px_rgb(75_47_134/0.6)] transition-transform duration-300 group-hover:rotate-[-4deg]"
      >
        <LowPoly className="h-full w-full" cols={4} rows={3} seed={11} />
      </div>
    </Link>
  );
}

/** A row of label/value pairs with a soft area sparkline underneath. */
export function ActivityCard({ title, rows, points }: { title: string; rows: { label: string; value: string }[]; points: number[] }) {
  const max = Math.max(...points);
  const min = Math.min(...points);
  const xy = points.map((p, i) => [(i / (points.length - 1)) * 100, 30 - ((p - min) / (max - min || 1)) * 24 - 3]);
  const line = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
  return (
    <RailCard title={title}>
      <dl className="space-y-1.5">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between text-[0.76rem]">
            <dt className="font-semibold text-[#1b1d45]/55">{r.label}</dt>
            <dd className="font-extrabold">{r.value}</dd>
          </div>
        ))}
      </dl>
      <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="mt-2 h-12 w-full" aria-hidden="true">
        <defs>
          <linearGradient id="bz-spark" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8c62b3" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#8c62b3" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`${line}L100,30L0,30Z`} fill="url(#bz-spark)" />
        <path d={line} pathLength={1} className="bz-draw" fill="none" stroke="#6b3f98" strokeWidth="1.4" vectorEffect="non-scaling-stroke" />
      </svg>
    </RailCard>
  );
}

/** Small call-to-action pane at the bottom of the rail. */
export function CtaCard({ icon, title, text, href }: { icon: IconName; title: string; text: string; href: string }) {
  return (
    <Link href={href} className="bz-pane flex items-center gap-3 rounded-[22px] p-3.5 transition-colors hover:text-[var(--bz-violet)]">
      <span className="bz-glow-btn grid h-10 w-10 shrink-0 place-items-center rounded-full text-[#fff]">
        <Icon name={icon} className="h-[18px] w-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[0.82rem] font-extrabold">{title}</span>
        <span className="block truncate text-[0.68rem] font-semibold text-[#1b1d45]/50">{text}</span>
      </span>
      <Icon name="arrowRight" className="h-4 w-4 shrink-0" />
    </Link>
  );
}

/** Centre column + right rail layout used by the two home pages. */
export function HomeGrid({ children, rail }: { children: React.ReactNode; rail: React.ReactNode }) {
  return (
    <div className="grid gap-5 fit:h-full fit:min-h-0 lg:grid-cols-[minmax(0,1fr)_280px] xl:grid-cols-[minmax(0,1fr)_310px] xl:gap-6">
      <div className="flex min-w-0 flex-col justify-center gap-6 fit:min-h-0">{children}</div>
      <aside className="bz-stagger flex flex-col gap-3 md:grid md:grid-cols-2 md:items-start lg:flex fit:min-h-0 lg:items-stretch">{rail}</aside>
    </div>
  );
}
