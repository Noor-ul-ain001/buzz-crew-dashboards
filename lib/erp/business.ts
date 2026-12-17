import "server-only";
import { AccessDenied, assertCan, type Viewer } from "./access";
import { audit } from "./audit";
import { db, tx } from "./db";
import { today } from "./dates";
import { log } from "./work";

/**
 * Business records people enter by hand: clients, projects, invoices and
 * payments, salaries, and the sales pipeline (leads and meetings).
 *
 *  - Clients, invoices, payments and salaries: the COO only (confidential).
 *  - Projects: the COO and HR (HR assigns tasks under them).
 *  - Leads and meetings: each sales agent / lead-generation person manages
 *    their own; the COO sees and edits everyone's.
 */

const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** Copies a database row into a plain object for client components. */
const plain = (r: unknown) => ({ ...(r as object) });
const clean = (s: unknown, max = 120) => String(s ?? "").trim().replace(/\s+/g, " ").slice(0, max);
const money = (x: unknown, what = "Amount") => {
  const n = Math.round(Number(String(x ?? "").replace(/[, ]/g, "")));
  if (!Number.isFinite(n) || n < 0) throw new Error(`${what} must be a number of rupees.`);
  return n;
};
const date = (x: unknown, what: string) => {
  const s = String(x ?? "");
  if (!DATE.test(s)) throw new Error(`Pick a ${what}.`);
  return s;
};

/* Clients ----------------------------------------------------------------- */

export type Client = { id: number; name: string; industry: string; leads: number; projects: number; invoiced: number; outstanding: number };

export async function listClients(v: Viewer): Promise<Client[]> {
  assertCan(v, "sales");
  return (await db()
    .prepare(
      `SELECT c.id, c.name, c.industry,
        (SELECT COUNT(*) FROM leads l WHERE l.client_id = c.id) AS leads,
        (SELECT COUNT(*) FROM projects p WHERE p.client_id = c.id) AS projects,
        COALESCE((SELECT SUM(amount) FROM invoices i WHERE i.client_id = c.id), 0) AS invoiced,
        COALESCE((SELECT SUM(amount - paid_amount) FROM invoices i WHERE i.client_id = c.id AND status != 'paid'), 0) AS outstanding
       FROM clients c ORDER BY lower(c.name)`,
    )
    .all()).map(plain) as Client[];
}

/** Client names for pickers (projects can be linked to one; HR can see names). */
export async function clientNames(v: Viewer): Promise<{ id: number; name: string }[]> {
  assertCan(v, "projects");
  return (await db().prepare("SELECT id, name FROM clients ORDER BY lower(name)").all()).map(plain) as { id: number; name: string }[];
}

/** Finds a client by name (case-insensitive) or creates it. */
async function clientId(name: string, industry = "Not set"): Promise<number> {
  const n = clean(name, 80);
  if (n.length < 2) throw new Error("Write the company name.");
  const found = await db().prepare("SELECT id FROM clients WHERE lower(name) = lower(?)").get(n) as { id: number } | undefined;
  if (found) return found.id;
  return Number((await db().prepare("INSERT INTO clients (name, industry) VALUES (?, ?)").run(n, clean(industry, 40) || "Not set")).lastInsertRowid);
}

export async function addClient(v: Viewer, input: { name?: unknown; industry?: unknown }) {
  if (v.role !== "coo") throw new AccessDenied("sales", v.role);
  const name = clean(input.name, 80);
  if (await db().prepare("SELECT 1 FROM clients WHERE lower(name) = lower(?)").get(name)) throw new Error(`${name} is already a client.`);
  const id = await clientId(name, clean(input.industry, 40));
  await audit({ actor: "user", viewer: v, action: `Added client ${name}`, scopes: ["sales"], outcome: "executed" });
  return id;
}

export async function updateClient(v: Viewer, id: number, input: { name?: unknown; industry?: unknown }) {
  if (v.role !== "coo") throw new AccessDenied("sales", v.role);
  const name = clean(input.name, 80);
  if (name.length < 2) throw new Error("Write the company name.");
  const dup = await db().prepare("SELECT id FROM clients WHERE lower(name) = lower(?) AND id != ?").get(name, id);
  if (dup) throw new Error(`${name} is already a client.`);
  await db().prepare("UPDATE clients SET name = ?, industry = ? WHERE id = ?").run(name, clean(input.industry, 40) || "Not set", id);
  await audit({ actor: "user", viewer: v, action: `Updated client #${id} (${name})`, scopes: ["sales"], outcome: "executed" });
}

/* Projects ---------------------------------------------------------------- */

export type ProjectRow = {
  id: number;
  name: string;
  department: string;
  owner: string;
  owner_id: number;
  client: string | null;
  start_date: string;
  due_date: string;
  status: string;
  progress: number;
  budget: number | null;
  open_tasks: number;
};

export async function listProjects(v: Viewer): Promise<ProjectRow[]> {
  assertCan(v, "projects");
  return (await db()
    .prepare(
      `SELECT p.id, p.name, d.name AS department, e.name AS owner, p.owner_id, c.name AS client, p.start_date, p.due_date, p.status, p.progress, p.budget,
        (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.status != 'done') AS open_tasks
       FROM projects p JOIN departments d ON d.id = p.department_id JOIN employees e ON e.id = p.owner_id LEFT JOIN clients c ON c.id = p.client_id
       ORDER BY p.status = 'completed', p.due_date`,
    )
    .all()).map(plain) as ProjectRow[];
}

const canProjects = (v: Viewer) => {
  if (v.role !== "coo" && v.role !== "hr") throw new AccessDenied("projects", v.role);
};

export async function addProject(v: Viewer, input: Record<string, unknown>) {
  canProjects(v);
  const name = clean(input.name, 100);
  if (name.length < 3) throw new Error("Give the project a name.");
  const owner = await db()
    .prepare("SELECT e.id, e.department_id, e.name FROM employees e WHERE e.id = ? AND e.status != 'left'")
    .get(Number(input.owner_id)) as { id: number; department_id: number; name: string } | undefined;
  if (!owner) throw new Error("Pick who owns the project.");
  const start = date(input.start_date, "start date");
  const due = date(input.due_date, "due date");
  if (due < start) throw new Error("The due date is before the start date.");
  const client = clean(input.client, 80);
  const cid = client ? (v.role === "coo" ? await clientId(client) : (await db().prepare("SELECT id FROM clients WHERE lower(name) = lower(?)").get(client) as { id: number } | undefined)?.id) : null;
  if (client && !cid) throw new Error(`${client} isn't a client yet. Ask the COO to add it.`);
  const budget = String(input.budget ?? "").trim() ? money(input.budget, "Budget") : null;
  const id = Number(
    (await db()
      .prepare("INSERT INTO projects (name, department_id, owner_id, client_id, start_date, due_date, status, progress, budget) VALUES (?, ?, ?, ?, ?, ?, 'active', 0, ?)")
      .run(name, owner.department_id, owner.id, cid ?? null, start, due, budget)).lastInsertRowid,
  );
  await audit({ actor: "user", viewer: v, action: `Created project ${name} (owner ${owner.name}, due ${due})`, scopes: ["projects"], outcome: "executed" });
  return id;
}

export async function updateProject(v: Viewer, id: number, input: { progress?: unknown; status?: unknown; due_date?: unknown }) {
  canProjects(v);
  const p = await db().prepare("SELECT name, progress, status, due_date FROM projects WHERE id = ?").get(id) as { name: string; progress: number; status: string; due_date: string } | undefined;
  if (!p) throw new Error("That project no longer exists.");
  const progress = input.progress == null || input.progress === "" ? p.progress : Math.max(0, Math.min(100, Math.round(Number(input.progress))));
  const status = ["active", "on_hold", "completed"].includes(String(input.status)) ? String(input.status) : p.status;
  const due = input.due_date ? date(input.due_date, "due date") : p.due_date;
  await db()
    .prepare("UPDATE projects SET progress = ?, status = ?, due_date = ? WHERE id = ?")
    .run(status === "completed" ? 100 : progress, status, due, id);
  await audit({ actor: "user", viewer: v, action: `Updated project ${p.name}: ${status}, ${status === "completed" ? 100 : progress}%, due ${due}`, scopes: ["projects"], outcome: "executed" });
}

/* Invoices and payments ----------------------------------------------------- */

export type InvoiceRow = {
  id: number;
  number: string;
  client: string;
  project: string | null;
  amount: number;
  paid_amount: number;
  issued_date: string;
  due_date: string;
  paid_date: string | null;
  status: string;
  days_overdue: number;
};

export async function listInvoices(v: Viewer): Promise<InvoiceRow[]> {
  assertCan(v, "finance");
  const t = today();
  return (
    (await db()
      .prepare(
        `SELECT i.id, i.number, c.name AS client, p.name AS project, i.amount, i.paid_amount, i.issued_date, i.due_date, i.paid_date, i.status
         FROM invoices i JOIN clients c ON c.id = i.client_id LEFT JOIN projects p ON p.id = i.project_id
         ORDER BY i.status = 'paid', i.due_date DESC`,
      )
      .all()).map(plain) as Omit<InvoiceRow, "days_overdue">[]
  ).map((i) => ({ ...i, days_overdue: i.status !== "paid" && i.due_date < t ? Math.round((Date.parse(t) - Date.parse(i.due_date)) / 86_400_000) : 0 }));
}

export async function addInvoice(v: Viewer, input: Record<string, unknown>) {
  assertCan(v, "finance");
  const cid = await clientId(String(input.client ?? ""));
  const amount = money(input.amount);
  if (!amount) throw new Error("Enter the invoice amount.");
  const issued = date(input.issued_date, "issue date");
  const due = date(input.due_date, "due date");
  if (due < issued) throw new Error("The due date is before the issue date.");
  const pid = Number(input.project_id) || null;
  let number = clean(input.number, 30);
  if (!number) {
    const last = await db().prepare("SELECT number FROM invoices WHERE number LIKE 'INV-%' ORDER BY id DESC LIMIT 1").get() as { number: string } | undefined;
    number = `INV-${(Number(last?.number.slice(4)) || 1000) + 1}`;
  }
  if (await db().prepare("SELECT 1 FROM invoices WHERE number = ?").get(number)) throw new Error(`Invoice ${number} already exists.`);
  await db()
    .prepare("INSERT INTO invoices (number, client_id, project_id, amount, issued_date, due_date, status, paid_amount) VALUES (?, ?, ?, ?, ?, ?, 'unpaid', 0)")
    .run(number, cid, pid, amount, issued, due);
  await audit({ actor: "user", viewer: v, action: `Issued invoice ${number}: PKR ${amount.toLocaleString("en-PK")}, due ${due}`, scopes: ["finance"], outcome: "executed" });
  return number;
}

/** Records money received against an invoice; it becomes partial or paid. */
export async function recordPayment(v: Viewer, id: number, input: { amount: unknown; date?: unknown }) {
  assertCan(v, "finance");
  const inv = await db().prepare("SELECT number, amount, paid_amount FROM invoices WHERE id = ?").get(id) as { number: string; amount: number; paid_amount: number } | undefined;
  if (!inv) throw new Error("That invoice no longer exists.");
  const got = money(input.amount, "Payment");
  if (!got) throw new Error("Enter the amount received.");
  const paid = Math.min(inv.amount, inv.paid_amount + got);
  const on = input.date ? date(input.date, "payment date") : today();
  const status = paid >= inv.amount ? "paid" : "partial";
  await db().prepare("UPDATE invoices SET paid_amount = ?, status = ?, paid_date = ? WHERE id = ?").run(paid, status, on, id);
  await audit({ actor: "user", viewer: v, action: `Recorded PKR ${got.toLocaleString("en-PK")} received on ${inv.number} (${status})`, scopes: ["finance"], outcome: "executed" });
  return status;
}

/* Salaries ------------------------------------------------------------------ */

export type SalaryRow = { id: number; name: string; job_title: string; department: string; monthly_salary: number | null };

export async function salaryList(v: Viewer): Promise<SalaryRow[]> {
  assertCan(v, "payroll");
  return (await db()
    .prepare(
      `SELECT e.id, e.name, e.job_title, d.name AS department, p.monthly_salary
       FROM employees e JOIN departments d ON d.id = e.department_id LEFT JOIN payroll p ON p.employee_id = e.id
       WHERE e.status != 'left' ORDER BY d.id, e.name`,
    )
    .all()).map(plain) as SalaryRow[];
}

/** Sets a monthly salary record. This only records the figure; it never pays or deducts anything. */
export async function setSalary(v: Viewer, employeeId: number, amount: unknown) {
  assertCan(v, "payroll");
  const n = money(amount, "Salary");
  const e = await db().prepare("SELECT name FROM employees WHERE id = ?").get(employeeId) as { name: string } | undefined;
  if (!e) throw new Error("That person isn't on the team.");
  await db().prepare("INSERT INTO payroll (employee_id, monthly_salary) VALUES (?, ?) ON CONFLICT(employee_id) DO UPDATE SET monthly_salary = excluded.monthly_salary").run(employeeId, n);
  await audit({ actor: "user", viewer: v, action: `Set ${e.name}'s monthly salary record`, scopes: ["payroll"], outcome: "executed" });
}

/* Leads and meetings ---------------------------------------------------------- */

export const STAGES = ["new", "contacted", "meeting", "proposal", "won", "lost"] as const;
export type Stage = (typeof STAGES)[number];

export type MeetingRow = { id: number; booked_at: string; scheduled_for: string; outcome: string | null };
export type LeadRow = {
  id: number;
  client_id: number;
  company: string;
  industry: string;
  stage: Stage;
  value: number;
  created_at: string;
  updated_at: string;
  agent: { id: number; name: string; department: string };
  meetings: MeetingRow[];
};

/** Is this person someone who owns leads (client acquisition or lead generation)? */
export async function isSalesPerson(employeeId: number): Promise<boolean> {
  return !!(await db().prepare("SELECT is_sales_agent FROM employees WHERE id = ?").get(employeeId) as { is_sales_agent: number } | undefined)?.is_sales_agent;
}

/** COO: everyone's leads. Sales people: their own. Anyone else: none. */
async function leadScope(v: Viewer): Promise<number | null> {
  if (v.role === "coo") return null;
  if (v.role === "employee" && await isSalesPerson(v.employeeId)) return v.employeeId;
  throw new AccessDenied("sales", v.role);
}

export async function listLeads(v: Viewer): Promise<LeadRow[]> {
  const own = await leadScope(v);
  const rows = (await db()
    .prepare(
      `SELECT l.id, l.client_id, c.name AS company, c.industry, l.stage, l.value, l.created_at, l.updated_at, e.id AS eid, e.name AS ename, d.name AS dept
       FROM leads l JOIN clients c ON c.id = l.client_id JOIN employees e ON e.id = l.agent_id JOIN departments d ON d.id = e.department_id
       WHERE (?::text IS NULL OR l.agent_id = ?)
       ORDER BY CASE l.stage WHEN 'meeting' THEN 0 WHEN 'proposal' THEN 1 WHEN 'contacted' THEN 2 WHEN 'new' THEN 3 WHEN 'won' THEN 4 ELSE 5 END, l.updated_at DESC, l.id`,
    )
    .all(own, own)).map(plain) as Record<string, unknown>[];
  const meet = db().prepare("SELECT id, booked_at, scheduled_for, outcome FROM meetings WHERE lead_id = ? ORDER BY scheduled_for DESC");
  return Promise.all(rows.map(async (r) => ({
    id: r.id as number,
    client_id: r.client_id as number,
    company: r.company as string,
    industry: r.industry as string,
    stage: r.stage as Stage,
    value: r.value as number,
    created_at: r.created_at as string,
    updated_at: r.updated_at as string,
    agent: { id: r.eid as number, name: r.ename as string, department: r.dept as string },
    meetings: (await meet.all(r.id as number)).map(plain) as MeetingRow[],
  })));
}

/** People who can own leads (for the COO's "assign to" picker). */
export async function salesPeople(v: Viewer): Promise<{ id: number; name: string; department: string }[]> {
  assertCan(v, "sales");
  return (await db()
    .prepare("SELECT e.id, e.name, d.name AS department FROM employees e JOIN departments d ON d.id = e.department_id WHERE e.is_sales_agent = 1 AND e.status != 'left' ORDER BY d.id, e.name")
    .all()).map(plain) as { id: number; name: string; department: string }[];
}

async function ownLead(v: Viewer, id: number) {
  const own = await leadScope(v);
  const l = await db().prepare("SELECT l.id, l.agent_id, l.client_id, l.stage, c.name AS company FROM leads l JOIN clients c ON c.id = l.client_id WHERE l.id = ?").get(id) as
    | { id: number; agent_id: number; client_id: number; stage: Stage; company: string }
    | undefined;
  if (!l || (own != null && l.agent_id !== own)) throw new Error("That lead isn't yours.");
  return l;
}

export async function addLead(v: Viewer, input: Record<string, unknown>) {
  const own = await leadScope(v);
  const agent = own ?? Number(input.agent_id);
  const who = await db().prepare("SELECT name, is_sales_agent FROM employees WHERE id = ?").get(agent) as { name: string; is_sales_agent: number } | undefined;
  if (!who?.is_sales_agent) throw new Error("Pick who owns this lead.");
  const stage = STAGES.includes(input.stage as Stage) ? (input.stage as Stage) : "new";
  const value = String(input.value ?? "").trim() ? money(input.value, "Deal value") : 0;
  const t = today();
  const id = await tx(async () => {
    const cid = await clientId(String(input.company ?? ""), String(input.industry ?? ""));
    return Number((await db().prepare("INSERT INTO leads (client_id, agent_id, stage, value, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)").run(cid, agent, stage, value, t, t)).lastInsertRowid);
  });
  const company = clean(input.company, 80);
  await log(v.employeeId, agent, "lead", `${v.name} added lead ${company}${agent !== v.employeeId ? ` for ${who.name}` : ""}`);
  await audit({ actor: "user", viewer: v, action: `Added lead ${company} (${stage}) for ${who.name}`, scopes: ["sales"], outcome: "executed" });
  return id;
}

export async function updateLead(v: Viewer, id: number, input: { stage?: unknown; value?: unknown; company?: unknown; industry?: unknown; agent_id?: unknown }) {
  const l = await ownLead(v, id);
  const stage = STAGES.includes(input.stage as Stage) ? (input.stage as Stage) : l.stage;
  const t = today();
  await tx(async () => {
    const company = clean(input.company, 80);
    if (company && company.toLowerCase() !== l.company.toLowerCase()) {
      // Rename the company if only this lead uses it; otherwise move the lead to the named company.
      const shared = (await db().prepare("SELECT COUNT(*) AS n FROM leads WHERE client_id = ?").get(l.client_id) as { n: number }).n > 1;
      const exists = await db().prepare("SELECT id FROM clients WHERE lower(name) = lower(?)").get(company) as { id: number } | undefined;
      if (exists) await db().prepare("UPDATE leads SET client_id = ? WHERE id = ?").run(exists.id, id);
      else if (shared) await db().prepare("UPDATE leads SET client_id = ? WHERE id = ?").run(await clientId(company), id);
      else await db().prepare("UPDATE clients SET name = ? WHERE id = ?").run(company, l.client_id);
    }
    if (input.industry !== undefined && clean(input.industry, 40)) {
      await db().prepare("UPDATE clients SET industry = ? WHERE id = (SELECT client_id FROM leads WHERE id = ?)").run(clean(input.industry, 40), id);
    }
    const value = input.value === undefined || String(input.value).trim() === "" ? null : money(input.value, "Deal value");
    const agent = v.role === "coo" && Number(input.agent_id) ? Number(input.agent_id) : null;
    if (agent && !await isSalesPerson(agent)) throw new Error("That person doesn't handle leads.");
    await db()
      .prepare("UPDATE leads SET stage = ?, value = COALESCE(?, value), agent_id = COALESCE(?, agent_id), updated_at = ? WHERE id = ?")
      .run(stage, value, agent, t, id);
  });
  if (stage !== l.stage) await log(v.employeeId, l.agent_id, "lead", `${v.name} moved ${clean(input.company, 80) || l.company} to ${stage}`);
  await audit({ actor: "user", viewer: v, action: `Updated lead #${id} (${stage})`, scopes: ["sales"], outcome: "executed" });
}

/** Books a meeting on a lead; the lead moves to the meeting stage if it was earlier in the pipeline. */
export async function bookMeeting(v: Viewer, leadId: number, when: unknown) {
  const l = await ownLead(v, leadId);
  const on = date(when, "meeting date");
  const t = today();
  await tx(async () => {
    await db().prepare("INSERT INTO meetings (lead_id, agent_id, client_id, booked_at, scheduled_for, outcome) VALUES (?, ?, ?, ?, ?, NULL)").run(leadId, l.agent_id, l.client_id, t, on);
    if (["new", "contacted"].includes(l.stage)) await db().prepare("UPDATE leads SET stage = 'meeting', updated_at = ? WHERE id = ?").run(t, leadId);
  });
  await log(v.employeeId, l.agent_id, "meeting", `${v.name} booked a meeting with ${l.company} for ${on}`);
  await audit({ actor: "user", viewer: v, action: `Booked a meeting with ${l.company} on ${on}`, scopes: ["sales"], outcome: "executed" });
}

export async function setMeetingOutcome(v: Viewer, meetingId: number, outcome: unknown) {
  const m = await db().prepare("SELECT lead_id FROM meetings WHERE id = ?").get(meetingId) as { lead_id: number } | undefined;
  if (!m) throw new Error("That meeting no longer exists.");
  const l = await ownLead(v, m.lead_id);
  const o = ["held", "no_show", "rescheduled"].includes(String(outcome)) ? String(outcome) : null;
  await db().prepare("UPDATE meetings SET outcome = ? WHERE id = ?").run(o, meetingId);
  await audit({ actor: "user", viewer: v, action: `Meeting with ${l.company}: ${o ?? "upcoming"}`, scopes: ["sales"], outcome: "executed" });
}

/* Team roster (HR and the COO) ------------------------------------------------ */

export type RosterRow = { id: number; name: string; job_title: string; department_id: number; department: string; handles_leads: boolean; role: string };

export async function roster(v: Viewer): Promise<{ people: RosterRow[]; departments: { id: number; name: string }[] }> {
  if (v.role !== "hr" && v.role !== "coo") throw new AccessDenied("people", v.role);
  const people = (
    await db()
      .prepare(
        `SELECT e.id, e.name, e.job_title, e.department_id, d.name AS department, e.is_sales_agent,
          COALESCE((SELECT role FROM users u WHERE u.employee_id = e.id ORDER BY CASE role WHEN 'coo' THEN 0 WHEN 'hr' THEN 1 ELSE 2 END LIMIT 1), 'employee') AS role
         FROM employees e JOIN departments d ON d.id = e.department_id WHERE e.status != 'left' ORDER BY d.id, e.name`,
      )
      .all() as Record<string, unknown>[]
  ).map((r) => ({
    id: r.id as number,
    name: r.name as string,
    job_title: r.job_title as string,
    department_id: r.department_id as number,
    department: r.department as string,
    handles_leads: !!r.is_sales_agent,
    role: r.role as string,
  }));
  const departments = (await db().prepare("SELECT id, name FROM departments ORDER BY id").all()).map(plain) as { id: number; name: string }[];
  return { people, departments };
}

/** Name, designation, department and whether the person owns leads. */
export async function updateEmployee(v: Viewer, id: number, input: Record<string, unknown>) {
  if (v.role !== "hr" && v.role !== "coo") throw new AccessDenied("people", v.role);
  const e = await db().prepare("SELECT name, job_title, department_id FROM employees WHERE id = ?").get(id) as { name: string; job_title: string; department_id: number } | undefined;
  if (!e) throw new Error("That person isn't on the team.");
  const name = clean(input.name, 60);
  const title = clean(input.job_title, 60);
  if (name.length < 2 || title.length < 2) throw new Error("Write the name and designation.");
  const dept = Number(input.department_id);
  if (!await db().prepare("SELECT 1 FROM departments WHERE id = ?").get(dept)) throw new Error("Pick a department.");
  const leads = input.handles_leads === "on" ? 1 : 0;
  await db().prepare("UPDATE employees SET name = ?, job_title = ?, department_id = ?, is_sales_agent = ? WHERE id = ?").run(name, title, dept, leads, id);
  await audit({ actor: "user", viewer: v, action: `Updated ${name}: ${title}, department #${dept}${leads ? ", handles leads" : ""}`, scopes: ["people"], outcome: "executed" });
}
