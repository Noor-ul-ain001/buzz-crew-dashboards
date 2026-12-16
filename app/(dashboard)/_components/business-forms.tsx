"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import type { Client, InvoiceRow, LeadRow, ProjectRow, RosterRow, SalaryRow } from "@/lib/erp/business";
import type { ActionResult } from "../actions";
import {
  addClientAction,
  addInvoiceAction,
  addLeadAction,
  addProjectAction,
  bookMeetingAction,
  meetingOutcomeAction,
  recordPaymentAction,
  setSalaryAction,
  updateClientAction,
  updateLeadAction,
  updateEmployeeAction,
  updateProjectAction,
  type Area,
} from "../business-actions";
import { Icon } from "./icon";

/* Shared bits ------------------------------------------------------------- */

export const field =
  "h-10 w-full rounded-2xl bg-[#f3eff7] px-3 text-[0.8rem] font-bold text-[var(--bz-ink)] outline-none placeholder:font-semibold placeholder:text-[#1b1d45]/40 focus:ring-2 focus:ring-[var(--bz-violet)]/30";
const label = "mb-1 block text-[0.68rem] font-extrabold text-[var(--bz-muted)]";
const card = "rounded-[24px] bg-white p-5";
const btn = "bz-glow-btn h-10 rounded-full px-5 text-[0.8rem] font-extrabold text-white disabled:opacity-60";
const ghost = "h-9 rounded-full bg-[#f3eff7] px-3.5 text-[0.74rem] font-extrabold text-[var(--bz-ink)] hover:bg-[#e9e2f1] disabled:opacity-50";

export const pkr = (n: number) => `PKR ${n.toLocaleString("en-PK")}`;
const short = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

type Act = (prev: ActionResult, form: FormData) => Promise<ActionResult>;

/** A form wired to a server action, with an inline status line; resets on success when asked. */
function ActionForm({ action, children, className, reset = false }: { action: Act; children: React.ReactNode; className?: string; reset?: boolean }) {
  const [state, run, pending] = useActionState<ActionResult, FormData>(action, { ok: false });
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok && reset) ref.current?.reset();
  }, [state, reset]);
  return (
    <form ref={ref} action={run} className={className}>
      <fieldset disabled={pending} className="contents">
        {children}
      </fieldset>
      <Status state={state} pending={pending} />
    </form>
  );
}

function Status({ state, pending }: { state: ActionResult; pending: boolean }) {
  if (pending) return <p className="col-span-full text-[0.72rem] font-bold text-[var(--bz-muted)]">Saving…</p>;
  if (state.error)
    return (
      <p role="alert" className="col-span-full rounded-2xl bg-[#c0563f]/10 px-3 py-1.5 text-[0.72rem] font-bold text-[#b5483a]">
        {state.error}
      </p>
    );
  if (state.ok && state.message)
    return (
      <p role="status" className="col-span-full flex items-center gap-1.5 text-[0.72rem] font-bold text-[#25788c]">
        <Icon name="check" className="h-3.5 w-3.5" /> {state.message}
      </p>
    );
  return null;
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-2xl bg-[#f7f4fa] px-4 py-5 text-center text-[0.78rem] font-semibold text-[var(--bz-muted)]">{children}</p>;
}

/* Leads ------------------------------------------------------------------- */

const stageTone: Record<string, string> = {
  new: "bg-[#eef0f6] text-[#4b5275]",
  contacted: "bg-[#e7f3f5] text-[#25788c]",
  meeting: "bg-[#efe7f6] text-[#6b3f98]",
  proposal: "bg-[#fbf1d6] text-[#8a6a0c]",
  won: "bg-[#dff3e4] text-[#2f7a46]",
  lost: "bg-[#fde3e3] text-[#b5483a]",
};
const STAGES = ["new", "contacted", "meeting", "proposal", "won", "lost"] as const;
const outcomeLabel: Record<string, string> = { held: "Held", no_show: "No-show", rescheduled: "Rescheduled" };

export function LeadsBoard({ leads, area, people, today }: { leads: LeadRow[]; area: Area; people?: { id: number; name: string; department: string }[]; today: string }) {
  const [filter, setFilter] = useState<string>("open");
  const [who, setWho] = useState<string>("all");
  const shown = leads.filter(
    (l) => (filter === "all" || (filter === "open" ? !["won", "lost"].includes(l.stage) : l.stage === filter)) && (who === "all" || String(l.agent.id) === who),
  );
  const count = (s: string) => leads.filter((l) => l.stage === s).length;
  const openValue = leads.filter((l) => !["won", "lost"].includes(l.stage)).reduce((a, l) => a + l.value, 0);
  const upcoming = leads.flatMap((l) => l.meetings.filter((m) => !m.outcome && m.scheduled_for >= today)).length;

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { k: "Open leads", v: String(leads.filter((l) => !["won", "lost"].includes(l.stage)).length) },
          { k: "Open value", v: pkr(openValue) },
          { k: "Upcoming meetings", v: String(upcoming) },
          { k: "Won / lost", v: `${count("won")} / ${count("lost")}` },
        ].map((s) => (
          <div key={s.k} className="rounded-[20px] bg-white px-4 py-3">
            <p className="text-[0.68rem] font-extrabold text-[var(--bz-muted)]">{s.k}</p>
            <p className="bz-display text-[1.35rem] font-semibold text-[var(--bz-ink)]">{s.v}</p>
          </div>
        ))}
      </div>

      <section className={card}>
        <h2 className="bz-display text-[1.15rem] font-semibold text-[var(--bz-ink)]">Add a lead</h2>
        <ActionForm action={addLeadAction.bind(null, area)} reset className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1.3fr_1fr_1fr_auto]">
          <label>
            <span className={label}>Company</span>
            <input name="company" required minLength={2} maxLength={80} placeholder="Company name" className={field} />
          </label>
          <label>
            <span className={label}>Industry</span>
            <input name="industry" maxLength={40} placeholder="e.g. Retail" className={field} />
          </label>
          <label>
            <span className={label}>Deal value (PKR)</span>
            <input name="value" inputMode="numeric" placeholder="0" className={field} />
          </label>
          <label>
            <span className={label}>Stage</span>
            <select name="stage" defaultValue="new" className={field}>
              {STAGES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          {people ? (
            <label className="sm:col-span-2 lg:col-span-1">
              <span className={label}>Owner</span>
              <select name="agent_id" required className={field}>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {p.department}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <div className="flex items-end">
            <button type="submit" className={`${btn} w-full`}>
              Add lead
            </button>
          </div>
        </ActionForm>
      </section>

      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="bz-display text-[1.15rem] font-semibold text-[var(--bz-ink)]">{people ? "All leads" : "My leads"}</h2>
          <div className="flex flex-wrap gap-2">
            {people ? (
              <select value={who} onChange={(e) => setWho(e.target.value)} aria-label="Owner" className={`${field} h-9 w-auto`}>
                <option value="all">Everyone</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            ) : null}
            <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Stage" className={`${field} h-9 w-auto`}>
              <option value="open">Open</option>
              <option value="all">All</option>
              {STAGES.map((s) => (
                <option key={s} value={s}>
                  {s} ({count(s)})
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="mt-3 flex flex-col gap-3">
          {shown.length ? shown.map((l) => <LeadCard key={l.id} lead={l} area={area} people={people} today={today} />) : <Empty>No leads here yet. Add one above.</Empty>}
        </div>
      </section>
    </div>
  );
}

function LeadCard({ lead: l, area, people, today }: { lead: LeadRow; area: Area; people?: { id: number; name: string }[]; today: string }) {
  const [open, setOpen] = useState(false);
  const [busy, start] = useTransition();
  return (
    <div className="rounded-[20px] border border-[#ece6f2] p-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[0.88rem] font-extrabold text-[var(--bz-ink)]">{l.company}</p>
          <p className="text-[0.7rem] font-semibold text-[var(--bz-muted)]">
            {l.industry !== "Not set" ? `${l.industry} · ` : ""}
            {l.value ? pkr(l.value) : "value not set"}
            {people ? ` · ${l.agent.name}` : ""} · updated {short(l.updated_at)}
          </p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-[0.68rem] font-extrabold capitalize ${stageTone[l.stage]}`}>{l.stage}</span>
        <button type="button" onClick={() => setOpen((o) => !o)} className={ghost} aria-expanded={open}>
          {open ? "Close" : "Edit"}
        </button>
      </div>

      {l.meetings.length ? (
        <ul className="mt-2 flex flex-col gap-1.5">
          {l.meetings.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-[#f7f4fa] px-3 py-1.5 text-[0.72rem] font-bold text-[var(--bz-ink)]">
              <Icon name="calendar" className="h-3.5 w-3.5 text-[var(--bz-violet)]" />
              <span className="flex-1">
                Meeting {short(m.scheduled_for)} <span className="font-semibold text-[var(--bz-muted)]">· booked {short(m.booked_at)}</span>
              </span>
              {m.outcome ? (
                <span className="text-[var(--bz-muted)]">{outcomeLabel[m.outcome]}</span>
              ) : m.scheduled_for <= today ? (
                (["held", "no_show", "rescheduled"] as const).map((o) => (
                  <button key={o} type="button" disabled={busy} onClick={() => start(async () => void (await meetingOutcomeAction(area, m.id, o)))} className="rounded-full bg-white px-2.5 py-1 text-[0.68rem] font-extrabold hover:bg-[#efe7f6] disabled:opacity-50">
                    {outcomeLabel[o]}
                  </button>
                ))
              ) : (
                <span className="text-[#6b3f98]">upcoming</span>
              )}
            </li>
          ))}
        </ul>
      ) : null}

      {open ? (
        <div className="mt-3 grid gap-3 border-t border-[#ece6f2] pt-3 lg:grid-cols-[1fr_auto]">
          <ActionForm key={`${l.company}|${l.industry}|${l.value}|${l.stage}|${l.agent.id}`} action={updateLeadAction.bind(null, area)} className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[1.6fr_1fr_1fr_1fr_auto]">
            <input type="hidden" name="id" value={l.id} />
            <label>
              <span className={label}>Company</span>
              <input name="company" defaultValue={l.company} required minLength={2} maxLength={80} className={field} />
            </label>
            <label>
              <span className={label}>Industry</span>
              <input name="industry" defaultValue={l.industry === "Not set" ? "" : l.industry} maxLength={40} className={field} />
            </label>
            <label>
              <span className={label}>Value (PKR)</span>
              <input name="value" defaultValue={l.value || ""} inputMode="numeric" className={field} />
            </label>
            <label>
              <span className={label}>Stage</span>
              <select name="stage" defaultValue={l.stage} className={field}>
                {STAGES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            {people ? (
              <label>
                <span className={label}>Owner</span>
                <select name="agent_id" defaultValue={l.agent.id} className={field}>
                  {people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <div className="flex items-end">
              <button type="submit" className={`${btn} w-full`}>
                Save
              </button>
            </div>
          </ActionForm>
          <ActionForm action={bookMeetingAction.bind(null, area)} className="grid grid-cols-[1fr_auto] gap-2 lg:w-64">
            <input type="hidden" name="lead_id" value={l.id} />
            <label>
              <span className={label}>Book a meeting</span>
              <input type="date" name="date" required defaultValue={today} className={field} />
            </label>
            <div className="flex items-end">
              <button type="submit" className={ghost}>
                Book
              </button>
            </div>
          </ActionForm>
        </div>
      ) : null}
    </div>
  );
}

/* Projects -------------------------------------------------------------- */

const statusTone: Record<string, string> = { active: "bg-[#e7f3f5] text-[#25788c]", on_hold: "bg-[#fbf1d6] text-[#8a6a0c]", completed: "bg-[#dff3e4] text-[#2f7a46]" };

export function ProjectsBoard({
  projects,
  area,
  owners,
  clients,
  today,
}: {
  projects: ProjectRow[];
  area: Area;
  owners: { id: number; name: string; department: string }[];
  clients: { id: number; name: string }[];
  today: string;
}) {
  return (
    <div className="flex flex-col gap-5">
      <section className={card}>
        <h2 className="bz-display text-[1.15rem] font-semibold text-[var(--bz-ink)]">New project</h2>
        <p className="text-[0.72rem] font-semibold text-[var(--bz-muted)]">The project belongs to the owner&apos;s department; HR can then assign tasks under it.</p>
        <ActionForm action={addProjectAction.bind(null, area)} reset className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="sm:col-span-2 lg:col-span-1">
            <span className={label}>Project name</span>
            <input name="name" required minLength={3} maxLength={100} placeholder="e.g. Saffron Retail website" className={field} />
          </label>
          <label>
            <span className={label}>Owner</span>
            <select name="owner_id" required className={field}>
              {owners.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name} · {o.department}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className={label}>Client (optional)</span>
            <input name="client" list="project-clients" maxLength={80} placeholder={area === "coo" ? "Existing or new client" : "Existing client"} className={field} />
            <datalist id="project-clients">
              {clients.map((c) => (
                <option key={c.id} value={c.name} />
              ))}
            </datalist>
          </label>
          <label>
            <span className={label}>Start</span>
            <input type="date" name="start_date" required defaultValue={today} className={field} />
          </label>
          <label>
            <span className={label}>Due</span>
            <input type="date" name="due_date" required min={today} className={field} />
          </label>
          <label>
            <span className={label}>Budget (PKR, optional)</span>
            <input name="budget" inputMode="numeric" className={field} />
          </label>
          <div className="flex items-end sm:col-span-2 lg:col-span-3">
            <button type="submit" className={btn}>
              Create project
            </button>
          </div>
        </ActionForm>
      </section>

      <section className={card}>
        <h2 className="bz-display text-[1.15rem] font-semibold text-[var(--bz-ink)]">Projects</h2>
        <div className="mt-3 flex flex-col gap-3">
          {projects.length ? (
            projects.map((p) => (
              <div key={p.id} className="rounded-[20px] border border-[#ece6f2] p-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[0.88rem] font-extrabold text-[var(--bz-ink)]">{p.name}</p>
                    <p className="text-[0.7rem] font-semibold text-[var(--bz-muted)]">
                      {p.department} · {p.owner}
                      {p.client ? ` · ${p.client}` : ""} · {short(p.start_date)} to {short(p.due_date)}
                      {p.status === "active" && p.due_date < today ? <b className="text-[#b5483a]"> · late</b> : null} · {p.open_tasks} open task{p.open_tasks === 1 ? "" : "s"}
                      {p.budget ? ` · ${pkr(p.budget)}` : ""}
                    </p>
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-[0.68rem] font-extrabold ${statusTone[p.status] ?? ""}`}>{p.status.replace("_", " ")}</span>
                </div>
                <ActionForm key={`${p.progress}|${p.status}|${p.due_date}`} action={updateProjectAction.bind(null, area)} className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
                  <input type="hidden" name="id" value={p.id} />
                  <label>
                    <span className={label}>Progress %</span>
                    <input type="number" name="progress" min={0} max={100} defaultValue={p.progress} className={field} />
                  </label>
                  <label>
                    <span className={label}>Status</span>
                    <select name="status" defaultValue={p.status} className={field}>
                      <option value="active">active</option>
                      <option value="on_hold">on hold</option>
                      <option value="completed">completed</option>
                    </select>
                  </label>
                  <label>
                    <span className={label}>Due</span>
                    <input type="date" name="due_date" defaultValue={p.due_date} className={field} />
                  </label>
                  <div className="flex items-end">
                    <button type="submit" className={ghost}>
                      Save
                    </button>
                  </div>
                </ActionForm>
              </div>
            ))
          ) : (
            <Empty>No projects yet. Create the first one above.</Empty>
          )}
        </div>
      </section>
    </div>
  );
}

/* Clients ------------------------------------------------------------------ */

export function ClientsBoard({ clients }: { clients: Client[] }) {
  return (
    <div className="flex flex-col gap-5">
      <section className={card}>
        <h2 className="bz-display text-[1.15rem] font-semibold text-[var(--bz-ink)]">Add a client</h2>
        <ActionForm action={addClientAction} reset className="mt-3 grid gap-3 sm:grid-cols-[2fr_1fr_auto]">
          <label>
            <span className={label}>Company</span>
            <input name="name" required minLength={2} maxLength={80} className={field} />
          </label>
          <label>
            <span className={label}>Industry</span>
            <input name="industry" maxLength={40} className={field} />
          </label>
          <div className="flex items-end">
            <button type="submit" className={btn}>
              Add
            </button>
          </div>
        </ActionForm>
      </section>
      <section className={card}>
        <h2 className="bz-display text-[1.15rem] font-semibold text-[var(--bz-ink)]">Clients ({clients.length})</h2>
        <div className="mt-3 flex flex-col gap-2">
          {clients.length ? (
            clients.map((c) => (
              <ActionForm key={`${c.id}|${c.name}|${c.industry}`} action={updateClientAction} className="grid items-end gap-2 rounded-[18px] border border-[#ece6f2] p-3 sm:grid-cols-[2fr_1fr_1.6fr_auto]">
                <input type="hidden" name="id" value={c.id} />
                <label>
                  <span className={label}>Company</span>
                  <input name="name" defaultValue={c.name} required minLength={2} maxLength={80} className={field} />
                </label>
                <label>
                  <span className={label}>Industry</span>
                  <input name="industry" defaultValue={c.industry === "Not set" ? "" : c.industry} maxLength={40} className={field} />
                </label>
                <p className="pb-2 text-[0.7rem] font-semibold text-[var(--bz-muted)]">
                  {c.leads} lead{c.leads === 1 ? "" : "s"} · {c.projects} project{c.projects === 1 ? "" : "s"} · invoiced {pkr(c.invoiced)}
                  {c.outstanding ? <b className="text-[#b5483a]"> · {pkr(c.outstanding)} due</b> : null}
                </p>
                <button type="submit" className={ghost}>
                  Save
                </button>
              </ActionForm>
            ))
          ) : (
            <Empty>No clients yet.</Empty>
          )}
        </div>
      </section>
    </div>
  );
}

/* Invoices --------------------------------------------------------------- */

export function InvoicesBoard({ invoices, clients, projects, today }: { invoices: InvoiceRow[]; clients: { id: number; name: string }[]; projects: { id: number; name: string }[]; today: string }) {
  const due = invoices.filter((i) => i.status !== "paid");
  const outstanding = due.reduce((a, i) => a + i.amount - i.paid_amount, 0);
  const overdue = due.filter((i) => i.days_overdue > 0);
  const in30 = new Date(`${today}T00:00:00`);
  in30.setDate(in30.getDate() + 30);
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {[
          { k: "Outstanding", v: pkr(outstanding) },
          { k: "Overdue", v: `${overdue.length} · ${pkr(overdue.reduce((a, i) => a + i.amount - i.paid_amount, 0))}` },
          { k: "Collected (all time)", v: pkr(invoices.reduce((a, i) => a + i.paid_amount, 0)) },
        ].map((s) => (
          <div key={s.k} className="rounded-[20px] bg-white px-4 py-3">
            <p className="text-[0.68rem] font-extrabold text-[var(--bz-muted)]">{s.k}</p>
            <p className="bz-display text-[1.2rem] font-semibold text-[var(--bz-ink)]">{s.v}</p>
          </div>
        ))}
      </div>
      <section className={card}>
        <h2 className="bz-display text-[1.15rem] font-semibold text-[var(--bz-ink)]">Issue an invoice</h2>
        <ActionForm action={addInvoiceAction} reset className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label>
            <span className={label}>Client</span>
            <input name="client" list="invoice-clients" required minLength={2} maxLength={80} placeholder="Existing or new client" className={field} />
            <datalist id="invoice-clients">
              {clients.map((c) => (
                <option key={c.id} value={c.name} />
              ))}
            </datalist>
          </label>
          <label>
            <span className={label}>Project (optional)</span>
            <select name="project_id" defaultValue="" className={field}>
              <option value="">None</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className={label}>Amount (PKR)</span>
            <input name="amount" required inputMode="numeric" className={field} />
          </label>
          <label>
            <span className={label}>Issued</span>
            <input type="date" name="issued_date" required defaultValue={today} className={field} />
          </label>
          <label>
            <span className={label}>Due</span>
            <input type="date" name="due_date" required defaultValue={in30.toISOString().slice(0, 10)} className={field} />
          </label>
          <label>
            <span className={label}>Number (optional)</span>
            <input name="number" maxLength={30} placeholder="Auto: INV-…" className={field} />
          </label>
          <div className="sm:col-span-2 lg:col-span-3">
            <button type="submit" className={btn}>
              Issue invoice
            </button>
          </div>
        </ActionForm>
      </section>
      <section className={card}>
        <h2 className="bz-display text-[1.15rem] font-semibold text-[var(--bz-ink)]">Invoices</h2>
        <div className="mt-3 flex flex-col gap-2">
          {invoices.length ? (
            invoices.map((i) => (
              <div key={i.id} className="flex flex-wrap items-center gap-3 rounded-[18px] border border-[#ece6f2] p-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[0.86rem] font-extrabold text-[var(--bz-ink)]">
                    {i.number} · {i.client}
                  </p>
                  <p className="text-[0.7rem] font-semibold text-[var(--bz-muted)]">
                    {pkr(i.amount)}
                    {i.paid_amount && i.status !== "paid" ? `, ${pkr(i.paid_amount)} received` : ""} · issued {short(i.issued_date)} · due {short(i.due_date)}
                    {i.project ? ` · ${i.project}` : ""}
                    {i.days_overdue ? <b className="text-[#b5483a]"> · {i.days_overdue} days overdue</b> : null}
                    {i.status === "paid" && i.paid_date ? ` · paid ${short(i.paid_date)}` : ""}
                  </p>
                </div>
                {i.status === "paid" ? (
                  <span className="rounded-full bg-[#dff3e4] px-2.5 py-1 text-[0.68rem] font-extrabold text-[#2f7a46]">paid</span>
                ) : (
                  <ActionForm key={i.paid_amount} action={recordPaymentAction} className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="id" value={i.id} />
                    <input name="amount" required inputMode="numeric" defaultValue={i.amount - i.paid_amount} aria-label="Amount received" className={`${field} h-9 w-32`} />
                    <input type="date" name="date" defaultValue={today} aria-label="Date received" className={`${field} h-9 w-36`} />
                    <button type="submit" className={ghost}>
                      Record payment
                    </button>
                  </ActionForm>
                )}
              </div>
            ))
          ) : (
            <Empty>No invoices yet. Revenue and pending-payment figures start from the first invoice.</Empty>
          )}
        </div>
      </section>
    </div>
  );
}

/* Salaries ------------------------------------------------------------------ */

export function SalariesBoard({ rows }: { rows: SalaryRow[] }) {
  const total = rows.reduce((a, r) => a + (r.monthly_salary ?? 0), 0);
  const missing = rows.filter((r) => r.monthly_salary == null).length;
  return (
    <section className={card}>
      <h2 className="bz-display text-[1.15rem] font-semibold text-[var(--bz-ink)]">Monthly salaries</h2>
      <p className="text-[0.72rem] font-semibold text-[var(--bz-muted)]">
        Confidential, COO only. Total {pkr(total)} / month{missing ? ` · ${missing} not set yet` : ""}. This is a record: the app never pays or deducts salaries.
      </p>
      <div className="mt-3 flex flex-col gap-2">
        {rows.map((r) => (
          <ActionForm key={`${r.id}|${r.monthly_salary}`} action={setSalaryAction} className="grid items-end gap-2 rounded-[18px] border border-[#ece6f2] p-3 sm:grid-cols-[1.6fr_1fr_auto]">
            <input type="hidden" name="employee_id" value={r.id} />
            <div>
              <p className="text-[0.84rem] font-extrabold text-[var(--bz-ink)]">{r.name}</p>
              <p className="text-[0.7rem] font-semibold text-[var(--bz-muted)]">
                {r.job_title} · {r.department}
              </p>
            </div>
            <label>
              <span className={label}>PKR / month</span>
              <input name="amount" required inputMode="numeric" defaultValue={r.monthly_salary ?? ""} placeholder="Not set" className={field} />
            </label>
            <button type="submit" className={ghost}>
              Save
            </button>
          </ActionForm>
        ))}
      </div>
    </section>
  );
}

/* Team roster ------------------------------------------------------------------ */

export function RosterBoard({ people, departments, area }: { people: RosterRow[]; departments: { id: number; name: string }[]; area: Area }) {
  return (
    <section className={card}>
      <h2 className="bz-display text-[1.15rem] font-semibold text-[var(--bz-ink)]">Team roster</h2>
      <p className="text-[0.72rem] font-semibold text-[var(--bz-muted)]">
        Designations and departments drive task assignment by domain, leads, reports and the AI. New people join through Access requests.
      </p>
      <div className="mt-3 flex flex-col gap-2">
        {people.map((p) => (
          <ActionForm
            key={`${p.id}|${p.name}|${p.job_title}|${p.department_id}|${p.handles_leads}`}
            action={updateEmployeeAction.bind(null, area)}
            className="grid items-end gap-2 rounded-[18px] border border-[#ece6f2] p-3 sm:grid-cols-2 lg:grid-cols-[1.2fr_1.6fr_1.3fr_auto_auto]"
          >
            <input type="hidden" name="id" value={p.id} />
            <label>
              <span className={label}>
                Name {p.role !== "employee" ? <b className="text-[var(--bz-violet)]">· {p.role.toUpperCase()}</b> : null}
              </span>
              <input name="name" defaultValue={p.name} required minLength={2} maxLength={60} className={field} />
            </label>
            <label>
              <span className={label}>Designation</span>
              <input name="job_title" defaultValue={p.job_title} required minLength={2} maxLength={60} className={field} />
            </label>
            <label>
              <span className={label}>Department</span>
              <select name="department_id" defaultValue={p.department_id} className={field}>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex h-10 items-center gap-2 text-[0.74rem] font-bold text-[var(--bz-ink)]">
              <input type="checkbox" name="handles_leads" defaultChecked={p.handles_leads} className="h-4 w-4 accent-[var(--bz-violet)]" />
              Handles leads
            </label>
            <button type="submit" className={ghost}>
              Save
            </button>
          </ActionForm>
        ))}
      </div>
    </section>
  );
}
