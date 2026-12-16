"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { AvatarChip } from "../../_components/avatar";
import { Icon } from "../../_components/icon";
import { assignTaskAction, type ActionResult } from "../../actions";
import type { AssignedTask, Priority, Staff } from "./hr-data";

const priorities: Priority[] = ["Low", "Normal", "High", "Urgent"];

const priorityStyle: Record<Priority, string> = {
  Low: "bg-[#1b1d45]/[0.06] text-[#1b1d45]/60",
  Normal: "bg-[#c8acdf]/40 text-[#5b3f86]",
  High: "bg-[#e5bd2e]/30 text-[#8a6a0c]",
  Urgent: "bg-[#c0563f]/15 text-[#c0563f]",
};

const field =
  "h-11 w-full rounded-2xl bg-white px-4 text-[0.84rem] font-semibold text-[var(--bz-ink)] outline-none ring-1 ring-white/90 transition placeholder:text-[#1b1d45]/40 focus:ring-2 focus:ring-[#8c62b3]/60";
const labelCls = "mb-1.5 block text-[0.7rem] font-extrabold uppercase tracking-[0.1em] text-[var(--bz-plum)]";

type Props = {
  initialPerson?: string;
  people: Staff[];
  projects: { id: number; name: string; department: string }[];
  /** open task count per employee id */
  openCounts: Record<number, number>;
  /** tasks this HR user assigned recently */
  recent: AssignedTask[];
};

export function AssignForm({ initialPerson, people, projects, openCounts, recent }: Props) {
  const preset = initialPerson ? people.find((x) => x.name === initialPerson || String(x.id) === initialPerson) : undefined;
  // Domains are the departments that have someone to assign to.
  const domains = [...new Set(people.map((p) => p.department))].sort((a, b) => a.localeCompare(b));
  const [domain, setDomain] = useState(preset?.department ?? "");
  const [title, setTitle] = useState("");
  const [project, setProject] = useState("");
  const [due, setDue] = useState("");
  const [priority, setPriority] = useState<Priority>("Normal");
  const [details, setDetails] = useState("");
  const [picked, setPicked] = useState<number[]>(() => (preset ? [preset.id] : []));
  const [error, setError] = useState("");
  const [result, action, pending] = useActionState<ActionResult, FormData>(assignTaskAction, { ok: false });
  const [dismissed, setDismissed] = useState(false);
  const lastHandled = useRef<ActionResult | null>(null);

  // Clear the form once the server confirms the assignment.
  useEffect(() => {
    if (result === lastHandled.current || !result.ok) return;
    lastHandled.current = result;
    setTitle("");
    setDetails("");
    setPicked([]);
    setDue("");
    setPriority("Normal");
    setDismissed(false);
  }, [result]);

  const toggle = (id: number) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const team = people.filter((p) => p.department === domain);
  const domainProjects = projects.filter((p) => p.department === domain);
  const allPicked = team.length > 0 && team.every((p) => picked.includes(p.id));

  /** Switching domain drops people and a project from the old one. */
  function chooseDomain(d: string) {
    setDomain(d);
    setPicked((ids) => ids.filter((id) => people.find((p) => p.id === id)?.department === d));
    if (project && !projects.some((p) => String(p.id) === project && p.department === d)) setProject("");
    setError("");
  }

  function validate(e: React.FormEvent<HTMLFormElement>) {
    if (!domain) {
      e.preventDefault();
      return setError("Pick the domain first.");
    }
    if (!title.trim()) {
      e.preventDefault();
      return setError("Give the task a title.");
    }
    if (picked.length === 0) {
      e.preventDefault();
      return setError("Pick at least one employee.");
    }
    setError("");
  }

  const pool = domain ? team : people;
  const maxOpen = Math.max(1, ...pool.map((p) => openCounts[p.id] ?? 0));
  const workload = pool
    .map((p) => ({ p, open: openCounts[p.id] ?? 0 }))
    .sort((a, b) => b.open - a.open)
    .slice(0, 5);
  return (
    <div className="grid gap-4 fit:h-full fit:min-h-0 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_330px] xl:gap-5">
      {/* form */}
      <section className="bz-crew-chat flex min-h-0 flex-col gap-4 overflow-hidden rounded-[28px] p-4 sm:p-5 fit:overflow-y-auto">
        <header className="bz-rise flex items-center justify-between gap-3">
          <div>
            <h1 className="bz-display flex items-center gap-3 text-[1.7rem] font-semibold text-[var(--bz-ink)]">
              <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-[14px] bg-white shadow-sm ring-2 ring-white/70">
                <Icon name="plus" className="h-5 w-5 text-[var(--bz-plum)]" strokeWidth={2.4} />
              </span>
              Assign Tasks
            </h1>
            <p className="mt-1 text-[0.76rem] font-semibold text-[#1b1d45]/55">
              Create a task and it lands straight on the employee&rsquo;s desk.
            </p>
          </div>
        </header>

        {result.ok && !dismissed ? (
          <div role="status" className="bz-rise flex flex-wrap items-center gap-2 rounded-2xl bg-[#3fbf7f]/15 px-4 py-3 text-[0.78rem] font-extrabold text-[#1f7a4d]">
            <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#3fbf7f] text-white">
              <Icon name="check" className="h-3 w-3" strokeWidth={3} />
            </span>
            {result.message} · it&rsquo;s on their desk now
            <button type="button" onClick={() => setDismissed(true)} aria-label="Dismiss" className="ml-auto text-[#1f7a4d]/70 hover:text-[#1f7a4d]">
              <Icon name="x" className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        <form action={action} onSubmit={validate} className="bz-stagger flex flex-col gap-4">
          {picked.map((id) => (
            <input key={id} type="hidden" name="assignee" value={id} />
          ))}
          <input type="hidden" name="priority" value={priority} />
          <input type="hidden" name="domain" value={domain} />

          <div>
            <span className={labelCls}>Domain</span>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Domain">
              {domains.map((d) => {
                const on = d === domain;
                const n = people.filter((p) => p.department === d).length;
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={on}
                    onClick={() => chooseDomain(d)}
                    className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[0.76rem] font-extrabold transition-all ${
                      on ? "bz-glow text-[var(--bz-violet)]" : "bg-white text-[#1b1d45]/60 ring-1 ring-white/90 hover:text-[#1b1d45]"
                    }`}
                  >
                    {d}
                    <span className={`rounded-full px-1.5 text-[0.62rem] ${on ? "bg-[var(--bz-violet)]/10" : "bg-[#1b1d45]/[0.06]"}`}>{n}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className={labelCls} htmlFor="hr-title">Task title</label>
            <input
              id="hr-title"
              name="title"
              className={field}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Review Q4 sales deck"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
            <div>
              <label className={labelCls} htmlFor="hr-project">Project</label>
              <select id="hr-project" name="project" className={field} value={project} onChange={(e) => setProject(e.target.value)} disabled={!domain}>
                <option value="">{domain && domainProjects.length === 0 ? `General (no ${domain} projects)` : "General (no project)"}</option>
                {domainProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls} htmlFor="hr-due">Due date</label>
              <input id="hr-due" name="due" type="date" className={field} value={due} onChange={(e) => setDue(e.target.value)} />
            </div>
            <div className="sm:col-span-2 2xl:col-span-1">
              <span className={labelCls}>Priority</span>
              <div className="flex gap-1 rounded-2xl bg-white p-1 ring-1 ring-white/90">
                {priorities.map((p) => (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={priority === p}
                    onClick={() => setPriority(p)}
                    className={`min-w-0 flex-1 rounded-xl px-1 py-1.5 text-[0.68rem] font-extrabold transition-colors ${
                      priority === p ? priorityStyle[p] : "text-[#1b1d45]/45 hover:text-[#1b1d45]"
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className={`${labelCls} mb-0`}>
                Assign to{domain ? ` · ${domain}` : ""} · {picked.length} selected
              </span>
              {team.length > 1 ? (
                <button
                  type="button"
                  onClick={() => setPicked(allPicked ? [] : team.map((p) => p.id))}
                  className="text-[0.7rem] font-extrabold text-[var(--bz-violet)] hover:underline"
                >
                  {allPicked ? "Clear all" : `Select all ${team.length}`}
                </button>
              ) : null}
            </div>
            {!domain ? (
              <p className="rounded-2xl bg-white/70 px-4 py-3 text-[0.76rem] font-semibold text-[#1b1d45]/55">Pick a domain above to see who works in it.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {team.map((p) => {
                  const on = picked.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={on}
                      title={`${p.role} · ${openCounts[p.id] ?? 0} open`}
                      onClick={() => toggle(p.id)}
                      className={`flex items-center gap-2 rounded-full py-1.5 pl-1.5 pr-3.5 text-left text-[0.76rem] font-extrabold transition-all ${
                        on ? "bz-glow text-[var(--bz-violet)]" : "bg-white text-[#1b1d45]/60 ring-1 ring-white/90 hover:text-[#1b1d45]"
                      }`}
                    >
                      <AvatarChip person={p} size="h-7 w-7" />
                      <span className="leading-tight">
                        <span className="block">{p.name}</span>
                        <span className="block text-[0.62rem] font-bold opacity-60">
                          {p.role} · {openCounts[p.id] ?? 0} open
                        </span>
                      </span>
                      {on ? <Icon name="check" className="h-3.5 w-3.5" strokeWidth={3} /> : null}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <label className={labelCls} htmlFor="hr-details">Details</label>
            <textarea
              id="hr-details"
              name="details"
              rows={3}
              className={`${field} h-auto resize-none py-3`}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="What exactly needs to be done? Add links or acceptance criteria…"
            />
          </div>

          {error || (!result.ok && result.error) ? (
            <p role="alert" className="flex items-center gap-2 text-[0.76rem] font-extrabold text-[#c0563f]">
              <Icon name="alert" className="h-4 w-4 shrink-0" /> {error || result.error}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={pending} className="bz-glow-btn flex h-12 items-center gap-2 rounded-full px-6 text-[0.88rem] font-extrabold text-white disabled:opacity-60">
              <Icon name="send" className="h-4 w-4" /> {pending ? "Assigning…" : "Assign task"}
            </button>
            <button
              type="button"
              onClick={() => { setTitle(""); setDetails(""); setPicked([]); setError(""); }}
              className="h-12 rounded-full px-5 text-[0.8rem] font-extrabold text-[#1b1d45]/55 hover:text-[#1b1d45]"
            >
              Clear
            </button>
            <span className="hidden text-[0.7rem] font-semibold text-[#1b1d45]/45 sm:inline">
              It shows on their desk right away.
            </span>
          </div>
        </form>
      </section>

      {/* side rail */}
      <aside className="bz-stagger flex flex-col gap-3 fit:min-h-0">
        <section className="bz-pane rounded-[24px] p-4">
          <h2 className="flex items-center justify-between text-[0.85rem] font-extrabold">
            Recently assigned
            <span className="rounded-full bg-[#1b1d45]/[0.06] px-2 text-[0.66rem]">{recent.length}</span>
          </h2>
          {recent.length === 0 ? (
            <p className="mt-3 flex items-start gap-2 rounded-2xl bg-[#1b1d45]/[0.04] p-3 text-[0.72rem] font-semibold leading-relaxed text-[#1b1d45]/50">
              <Icon name="log" className="mt-0.5 h-4 w-4 shrink-0 text-[var(--bz-gold)]" />
              Nothing assigned yet. Pick a domain, then a person: the task appears here and on their desk.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {recent.map((d) => (
                <li key={d.id} className="rounded-2xl bg-white p-3 ring-1 ring-white/90">
                  <p className="truncate text-[0.78rem] font-extrabold">{d.title}</p>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <AvatarChip person={d.assignee} size="h-6 w-6" />
                      <span className="truncate text-[0.68rem] font-bold text-[#1b1d45]/60">{d.assignee.name}</span>
                    </span>
                    <span className="shrink-0 rounded-full bg-[#1b1d45]/[0.06] px-2 py-0.5 text-[0.6rem] font-extrabold text-[#1b1d45]/60">
                      {d.status === "done" ? "Done" : `${d.progress}%`}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="bz-pane rounded-[24px] p-4">
          <h2 className="text-[0.85rem] font-extrabold">Workload check{domain ? ` · ${domain}` : ""}</h2>
          <ul className="mt-3 space-y-2.5">
            {workload.map(({ p, open }) => (
              <li key={p.id} className="flex items-center gap-2">
                <AvatarChip person={p} size="h-7 w-7" />
                <span className="min-w-0 flex-1">
                  <span className="flex justify-between gap-2 text-[0.74rem] font-bold">
                    <span className="truncate">{p.name}</span>
                    <span className="shrink-0 text-[#1b1d45]/50">{open} open</span>
                  </span>
                  <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-[#1b1d45]/[0.06]">
                    <span className="block h-full rounded-full" style={{ width: `${Math.max(4, (open / maxOpen) * 100)}%`, background: "linear-gradient(90deg,#8c62b3,#3f97ab)" }} />
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <p className="bz-pane mt-auto flex items-start gap-2 rounded-2xl p-4 text-[0.72rem] font-semibold leading-relaxed text-[var(--bz-muted)]">
          <Icon name="lock" className="mt-0.5 h-4 w-4 shrink-0 text-[var(--bz-gold)]" />
          Assignments are logged — who assigned what, and when, stays in the audit trail.
        </p>
      </aside>
    </div>
  );
}
