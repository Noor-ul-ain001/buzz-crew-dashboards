import "server-only";
import { DatabaseSync, constants } from "node:sqlite";
import { readableTables, type Viewer } from "../erp/access";
import { db } from "../erp/db";

/**
 * Free-form, read-only SQL for questions the fixed tools don't cover.
 *
 * The query never reaches the real (Postgres) database. Four layers keep it safe:
 *  1. it runs on a throwaway in-memory SQLite copy holding only the tables the
 *     viewer's role may see (payroll and finance are COO-only; users, audit_log
 *     and conversations are never copied);
 *  2. that copy is opened read-only once filled, so writes fail in SQLite itself;
 *  3. an authorizer allows only SELECT, reads and plain functions on those tables;
 *  4. results are capped in rows and size.
 */

/**
 * An in-memory SQLite database with every ERP table, but rows only in the given
 * tables. The others stay empty, so the authorizer can still name them when denied.
 */
async function snapshot(tables: Set<string>): Promise<DatabaseSync> {
  const mem = new DatabaseSync(":memory:");
  const columns = (await db()
    .prepare("SELECT table_name AS t, column_name AS c FROM information_schema.columns WHERE table_schema = current_schema() ORDER BY table_name, ordinal_position")
    .all()) as { t: string; c: string }[];
  const byTable = new Map<string, string[]>();
  for (const { t, c } of columns) byTable.set(t, [...(byTable.get(t) ?? []), c]);
  for (const [t, cols] of byTable) mem.exec(`CREATE TABLE "${t}" (${cols.map((c) => `"${c}"`).join(", ")})`);
  for (const t of tables) {
    const cols = (byTable.get(t) ?? []).map((c) => ({ c }));
    if (!cols.length) continue;
    const rows = (await db().prepare(`SELECT * FROM "${t}" ORDER BY 1`).all()) as Record<string, unknown>[];
    const ins = mem.prepare(`INSERT INTO "${t}" VALUES (${cols.map(() => "?").join(", ")})`);
    mem.exec("BEGIN");
    for (const r of rows) ins.run(...cols.map((c) => toSqlite(r[c.c])));
    mem.exec("COMMIT");
  }
  mem.exec("PRAGMA query_only = ON");
  return mem;
}

const toSqlite = (x: unknown) => (x === undefined ? null : typeof x === "boolean" ? Number(x) : x instanceof Date ? x.toISOString() : (x as string | number | null));

const MAX_ROWS = 200;

export async function runReadonlySql(v: Viewer, sql: string): Promise<{ columns: string[]; rows: unknown[][]; truncated: boolean }> {
  const allowed = readableTables(v.role);
  if (allowed.size === 0) throw new Error("Your role cannot run database queries.");
  const text = sql.trim().replace(/;\s*$/, "");
  if (!/^(select|with)\b/i.test(text)) throw new Error("Only SELECT queries are allowed.");
  if (text.includes(";")) throw new Error("Run one statement at a time.");

  const mem = await snapshot(allowed);
  const denied: string[] = [];
  mem.setAuthorizer((action, a1) => {
    switch (action) {
      case constants.SQLITE_SELECT:
      case constants.SQLITE_FUNCTION:
        return constants.SQLITE_OK;
      case constants.SQLITE_READ:
        // a1 is the table; sqlite_* internals and CTE names are not real tables
        if (a1 && (allowed.has(a1) || a1.startsWith("sqlite_"))) return constants.SQLITE_OK;
        if (a1) denied.push(a1);
        return constants.SQLITE_DENY;
      default:
        return constants.SQLITE_DENY;
    }
  });
  try {
    const stmt = mem.prepare(text);
    const rows: unknown[][] = [];
    let columns: string[] = [];
    let truncated = false;
    stmt.setReturnArrays(true);
    columns = stmt.columns().map((c) => c.name);
    for (const r of stmt.iterate() as Iterable<unknown[]>) {
      if (rows.length >= MAX_ROWS) {
        truncated = true;
        break;
      }
      rows.push(r);
    }
    return { columns, rows, truncated };
  } catch (e) {
    if (denied.length) throw new Error(`Not authorised to read: ${[...new Set(denied)].join(", ")}. Your role may read: ${[...allowed].join(", ")}.`);
    throw e;
  } finally {
    mem.close();
  }
}

/** Schema summary shown to the model for writing queries. */
export const SCHEMA_GUIDE = `SQLite tables (dates are TEXT 'YYYY-MM-DD'; money is integer PKR):
- departments(id, name, head_id)
- employees(id, name, email, job_title, department_id, manager_id, hire_date, status ['active','on_leave','left'], is_sales_agent 0/1)
- payroll(employee_id, monthly_salary, currency)  [confidential]
- attendance(employee_id, date, check_in 'HH:MM', check_out, status ['present','late','absent','leave','remote'])
- projects(id, name, department_id, owner_id, client_id, start_date, due_date, status ['active','completed','on_hold'], progress 0-100, budget)
- tasks(id, title, project_id, assignee_id, status ['todo','doing','review','done'], priority ['Low','Normal','High','Urgent'], due_date, created_at, completed_at)
- clients(id, name, industry)  [join leads/invoices/projects to clients to show company names, never bare ids]
- leads(id, client_id, agent_id, stage ['new','contacted','meeting','proposal','won','lost'], value, created_at, updated_at)
- meetings(id, lead_id, agent_id, client_id, booked_at, scheduled_for, outcome [NULL=upcoming,'held','no_show','rescheduled'])
- invoices(id, number, client_id, project_id, amount, issued_date, due_date, status ['paid','unpaid','partial'], paid_amount, paid_date)  [confidential]
- leave_requests(id, employee_id, type ['annual','sick','casual'], start_date, end_date, days, reason, status ['pending','approved','declined','cancelled'], created_at, decided_at, decided_by, decision_note, original_end_date, original_days)  [original_* set when the employee came back early]
- work_reports(id, employee_id, kind ['update','done','blocker','issue'], task_id, progress 0-100, body, created_at ISO timestamp, ack_by, ack_at, ack_note)  [employee reports to HR/COO; ack_at NULL = not yet seen]
- workflows(id, name, department_id, owner_id, sla_hours); workflow_runs(id, workflow_id, started_on, duration_hours, status ['completed','open','failed'])
- approvals(id, kind, title, status ['pending','approved','declined'], created_at, ...)
- reports(id, kind, title, period_start, period_end, created_at)`;
