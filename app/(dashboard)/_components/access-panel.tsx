"use client";

import { useActionState, useState, useTransition } from "react";
import type { AccessRequest, LinkTarget } from "@/lib/auth/accounts";
import type { Role } from "@/lib/auth/token";
import { approveAccessAction, declineAccessAction, revokeAccessAction, type ActionResult } from "../actions";
import { toPerson } from "../coo/_components/erp-ui";
import { AvatarChip } from "./avatar";
import { Icon } from "./icon";
import { PageMark } from "./low-poly";

const roleLabel: Record<Role, string> = { coo: "COO", hr: "HR", employee: "Employee" };
const field = "h-10 w-full rounded-xl bg-white px-3 text-[0.8rem] font-semibold outline-none ring-1 ring-[#1b1d45]/10 focus:ring-2 focus:ring-[#8c62b3]/60";

type Props = { requests: AccessRequest[]; people: LinkTarget[]; departments: string[]; roles: Role[]; viewerEmail: string };

/** HR / COO: approve people who signed in with a verified email, and see who can sign in. */
export function AccessPanel({ requests, people, departments, roles, viewerEmail }: Props) {
  const pending = requests.filter((r) => r.status === "pending");
  const decided = requests.filter((r) => r.status !== "pending").slice(0, 12);
  const linked = people.filter((p) => p.linked_email);
  const unlinked = people.filter((p) => !p.linked_email);
  const [note, setNote] = useState<ActionResult | null>(null);
  const [busy, startTransition] = useTransition();

  const run = (fn: () => Promise<ActionResult>) => startTransition(async () => setNote(await fn()));

  return (
    <div className="flex flex-col gap-4 fit:h-full fit:min-h-0 fit:overflow-y-auto">
      <header className="bz-lift rounded-[24px] bg-white px-4 py-3.5 sm:px-5">
        <h1 className="bz-display flex items-center gap-3 text-[1.8rem] font-semibold">
          <PageMark seed={17} />
          Access
        </h1>
        <p className="text-[0.75rem] font-semibold text-[var(--bz-muted)]">
          People who sign up wait here with the name, position and department they gave. Link them to an employee (or add them as a new one) and approve; then they sign in the way they signed up.
        </p>
      </header>

      {note ? (
        <p role="status" className={`rounded-2xl px-4 py-2.5 text-[0.78rem] font-extrabold ${note.ok ? "bg-[#3fbf7f]/15 text-[#1f7a4d]" : "bg-[#c0563f]/10 text-[#c0563f]"}`}>
          {note.ok ? note.message : note.error}
        </p>
      ) : null}

      <section className="bz-pane rounded-[24px] p-4 sm:p-5">
        <h2 className="flex items-center gap-2 text-[0.95rem] font-extrabold">
          Waiting for approval
          <span className="rounded-full bg-[#e5bd2e] px-2 text-[0.7rem]">{pending.length}</span>
        </h2>
        {pending.length === 0 ? (
          <p className="mt-2 text-[0.78rem] font-semibold text-[#1b1d45]/50">No one is waiting. New sign-ups show up here.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {pending.map((r) => (
              <RequestCard key={r.id} r={r} unlinked={unlinked} departments={departments} roles={roles} onDone={setNote} onDecline={() => run(() => declineAccessAction(r.id))} busy={busy} />
            ))}
          </ul>
        )}
      </section>

      <section className="bz-lift rounded-[24px] bg-white p-4 sm:p-5">
        <h2 className="text-[0.95rem] font-extrabold">Can sign in ({linked.length})</h2>
        <ul className="mt-2">
          {linked.map((p) => (
            <li key={p.id} className="flex items-center gap-3 border-t border-black/[0.05] py-2.5 first:border-t-0">
              <AvatarChip person={toPerson(p.name, p.avatar)} size="h-8 w-8" ring="ring-0" />
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate text-[0.8rem] font-extrabold">{p.name}</span>
                <span className="block truncate text-[0.68rem] font-semibold text-[#1b1d45]/50">{p.linked_email}</span>
              </span>
              <span className="rounded-full bg-[#1b1d45]/[0.06] px-2.5 py-1 text-[0.64rem] font-extrabold">{p.role ? roleLabel[p.role] : ""}</span>
              {p.linked_email !== viewerEmail && p.role !== "coo" && (p.role !== "hr" || roles.includes("hr")) ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => run(() => revokeAccessAction(p.id))}
                  className="rounded-full px-3 py-1 text-[0.7rem] font-extrabold text-[#c0563f] hover:bg-[#c0563f]/10 disabled:opacity-50"
                >
                  Remove
                </button>
              ) : null}
            </li>
          ))}
        </ul>
        {unlinked.length ? (
          <p className="mt-3 text-[0.72rem] font-semibold text-[#1b1d45]/50">
            Not signed in yet: {unlinked.map((p) => p.name).join(", ")}. They show up under &ldquo;Waiting for approval&rdquo; after their first sign-in.
          </p>
        ) : null}
      </section>

      {decided.length ? (
        <section className="bz-lift rounded-[24px] bg-white p-4 sm:p-5">
          <h2 className="text-[0.95rem] font-extrabold">Recent decisions</h2>
          <ul className="mt-2 space-y-1">
            {decided.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 text-[0.76rem] font-bold">
                <span className="truncate">{r.email}</span>
                <span className={r.status === "approved" ? "text-[#1f7a4d]" : "text-[#c0563f]"}>{r.status === "approved" ? "Approved" : "Declined"}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function RequestCard({
  r,
  unlinked,
  departments,
  roles,
  onDone,
  onDecline,
  busy,
}: {
  r: AccessRequest;
  unlinked: LinkTarget[];
  departments: string[];
  roles: Role[];
  onDone: (n: ActionResult) => void;
  onDecline: () => void;
  busy: boolean;
}) {
  // Guess the employee from the name they gave.
  const guess = r.name ? unlinked.find((p) => p.name.toLowerCase() === r.name!.toLowerCase()) : undefined;
  // Someone new to the roster (no name match) starts as a new employee, using the details they gave.
  const [link, setLink] = useState<string>(guess ? String(guess.id) : r.job_title || !unlinked.length ? "new" : String(unlinked[0].id));
  const [, action, pending] = useActionState<ActionResult, FormData>(async (prev, form) => {
    const res = await approveAccessAction(prev, form);
    onDone(res);
    return res;
  }, { ok: false });

  return (
    <li className="rounded-2xl bg-white p-3.5 ring-1 ring-white/90">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[0.86rem] font-extrabold">{r.name ?? r.email}</p>
          {r.job_title || r.department ? (
            <p className="truncate text-[0.76rem] font-bold text-[var(--bz-violet)]">{[r.job_title, r.department].filter(Boolean).join(" · ")}</p>
          ) : (
            <p className="text-[0.72rem] font-bold text-[#8a6a00]">Hasn&apos;t said who they are yet</p>
          )}
          <p className="truncate text-[0.7rem] font-semibold text-[#1b1d45]/55">
            {r.email} · {r.provider === "password" ? "signed up with a password (email not verified)" : `verified by ${r.provider[0].toUpperCase() + r.provider.slice(1)}`}
          </p>
        </div>
        {r.provider === "password" ? (
          <span className="rounded-full bg-[#e5bd2e]/25 px-2.5 py-1 text-[0.62rem] font-extrabold text-[#8a6a00]">Check it&apos;s really them</span>
        ) : (
          <span className="flex items-center gap-1 rounded-full bg-[#3fbf7f]/15 px-2.5 py-1 text-[0.62rem] font-extrabold text-[#1f7a4d]">
            <Icon name="check" className="h-3 w-3" /> Verified email
          </span>
        )}
      </div>

      {r.about ? <p className="mt-2 rounded-xl bg-[#1b1d45]/[0.04] px-3 py-2 text-[0.76rem] font-semibold italic text-[#1b1d45]/70">&ldquo;{r.about}&rdquo;</p> : null}

      <form action={action} className="mt-3 grid gap-2 sm:grid-cols-[1fr_140px]">
        <input type="hidden" name="id" value={r.id} />
        <select name="link" value={link} onChange={(e) => setLink(e.target.value)} className={field} aria-label="Link to employee">
          {unlinked.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {p.job_title}
            </option>
          ))}
          <option value="new">+ New employee…</option>
        </select>
        <select name="role" defaultValue="employee" className={field} aria-label="Role">
          {roles.map((x) => (
            <option key={x} value={x}>
              {roleLabel[x]}
            </option>
          ))}
        </select>

        {link === "new" ? (
          <>
            <input name="name" defaultValue={r.name ?? ""} placeholder="Full name" className={field} required />
            <select name="department" className={field} aria-label="Department" defaultValue={r.department && departments.includes(r.department) ? r.department : departments[0]}>
              {departments.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
            <input name="title" defaultValue={r.job_title ?? ""} placeholder="Job title, e.g. Graphic Designer" className={`${field} sm:col-span-2`} required />
          </>
        ) : null}

        <div className="flex gap-2 sm:col-span-2">
          <button type="submit" disabled={pending || busy} className="bz-glow-btn flex h-10 flex-1 items-center justify-center gap-2 rounded-full text-[0.78rem] font-extrabold text-white disabled:opacity-60">
            <Icon name="check" className="h-4 w-4" /> {pending ? "Approving…" : "Approve"}
          </button>
          <button
            type="button"
            disabled={pending || busy}
            onClick={onDecline}
            className="h-10 rounded-full px-4 text-[0.78rem] font-extrabold text-[#c0563f] hover:bg-[#c0563f]/10 disabled:opacity-50"
          >
            Decline
          </button>
        </div>
      </form>
    </li>
  );
}
