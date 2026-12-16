import "server-only";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { seed } from "./seed";

/**
 * The Buzz Crew ERP database (SQLite via node:sqlite).
 *
 * The file lives in ./data/erp.db and is created and seeded on first use.
 * Delete it (or run `npm run db:reset`) to start over with fresh seed data.
 */

export const DB_PATH = process.env.ERP_DB_PATH ?? path.join(process.cwd(), "data", "erp.db");

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS departments (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  head_id INTEGER
);

CREATE TABLE IF NOT EXISTS employees (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  job_title TEXT NOT NULL,
  department_id INTEGER NOT NULL REFERENCES departments(id),
  manager_id INTEGER REFERENCES employees(id),
  hire_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',          -- active | on_leave | left
  is_sales_agent INTEGER NOT NULL DEFAULT 0,
  avatar TEXT NOT NULL                             -- JSON: skin, hair, hairColor, shirt
);

-- Confidential: only the COO role may read this table.
CREATE TABLE IF NOT EXISTS payroll (
  employee_id INTEGER PRIMARY KEY REFERENCES employees(id),
  monthly_salary INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'PKR'
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,                      -- verified by Google / GitHub / Facebook (placeholder until linked)
  password_hash TEXT NOT NULL DEFAULT '',          -- unused: COO/HR passwords live in the environment (lib/auth/password.ts)
  role TEXT NOT NULL,                              -- coo | hr | employee
  employee_id INTEGER NOT NULL REFERENCES employees(id)
);

CREATE TABLE IF NOT EXISTS attendance (
  id INTEGER PRIMARY KEY,
  employee_id INTEGER NOT NULL REFERENCES employees(id),
  date TEXT NOT NULL,                              -- YYYY-MM-DD
  check_in TEXT,                                   -- HH:MM, null when absent
  check_out TEXT,
  status TEXT NOT NULL,                            -- present | late | absent | leave | remote
  UNIQUE (employee_id, date)
);

CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  department_id INTEGER NOT NULL REFERENCES departments(id),
  owner_id INTEGER NOT NULL REFERENCES employees(id),
  client_id INTEGER REFERENCES clients(id),
  start_date TEXT NOT NULL,
  due_date TEXT NOT NULL,
  status TEXT NOT NULL,                            -- active | completed | on_hold
  progress INTEGER NOT NULL DEFAULT 0,             -- 0-100
  budget INTEGER
);

CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  project_id INTEGER REFERENCES projects(id),
  assignee_id INTEGER NOT NULL REFERENCES employees(id),
  status TEXT NOT NULL,                            -- todo | doing | review | done
  priority TEXT NOT NULL,                          -- Low | Normal | High | Urgent
  due_date TEXT NOT NULL,
  created_at TEXT NOT NULL,
  completed_at TEXT,
  progress INTEGER NOT NULL DEFAULT 0,             -- 0-100, set by the assignee
  details TEXT,
  assigned_by INTEGER REFERENCES employees(id)     -- null for seeded / system tasks
);

CREATE TABLE IF NOT EXISTS clients (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  industry TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY,
  client_id INTEGER NOT NULL REFERENCES clients(id),
  agent_id INTEGER NOT NULL REFERENCES employees(id),
  stage TEXT NOT NULL,                             -- new | contacted | meeting | proposal | won | lost
  value INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS meetings (
  id INTEGER PRIMARY KEY,
  lead_id INTEGER REFERENCES leads(id),
  agent_id INTEGER NOT NULL REFERENCES employees(id),
  client_id INTEGER NOT NULL REFERENCES clients(id),
  booked_at TEXT NOT NULL,                         -- date the meeting was booked
  scheduled_for TEXT NOT NULL,                     -- date the meeting happens
  outcome TEXT                                     -- null (upcoming) | held | no_show | rescheduled
);

CREATE TABLE IF NOT EXISTS invoices (
  id INTEGER PRIMARY KEY,
  number TEXT NOT NULL UNIQUE,
  client_id INTEGER NOT NULL REFERENCES clients(id),
  project_id INTEGER REFERENCES projects(id),
  amount INTEGER NOT NULL,
  issued_date TEXT NOT NULL,
  due_date TEXT NOT NULL,
  status TEXT NOT NULL,                            -- paid | unpaid | partial
  paid_amount INTEGER NOT NULL DEFAULT 0,
  paid_date TEXT
);

CREATE TABLE IF NOT EXISTS workflows (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  department_id INTEGER NOT NULL REFERENCES departments(id),
  owner_id INTEGER NOT NULL REFERENCES employees(id),
  sla_hours INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS workflow_runs (
  id INTEGER PRIMARY KEY,
  workflow_id INTEGER NOT NULL REFERENCES workflows(id),
  started_on TEXT NOT NULL,
  duration_hours REAL,                             -- null while still open
  status TEXT NOT NULL                             -- completed | open | failed
);

-- AI governance ---------------------------------------------------------

CREATE TABLE IF NOT EXISTS approvals (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  rationale TEXT NOT NULL,
  payload TEXT NOT NULL DEFAULT '{}',              -- JSON
  department TEXT,
  subject_employee_id INTEGER REFERENCES employees(id),
  target_employee_id INTEGER REFERENCES employees(id),
  sensitive INTEGER NOT NULL DEFAULT 0,            -- 1 = can never be executed by the system
  source TEXT NOT NULL,                            -- ai | rules
  fingerprint TEXT UNIQUE,                         -- stops the same suggestion being filed twice
  status TEXT NOT NULL DEFAULT 'pending',          -- pending | approved | declined
  created_at TEXT NOT NULL,
  decided_at TEXT,
  decided_by INTEGER REFERENCES users(id),
  decision_note TEXT,
  execution_result TEXT
);

CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY,
  at TEXT NOT NULL,                                -- ISO timestamp
  actor_type TEXT NOT NULL,                        -- ai | user | system
  actor_name TEXT NOT NULL,
  user_id INTEGER REFERENCES users(id),            -- the person on whose behalf it ran
  action TEXT NOT NULL,
  data_scopes TEXT NOT NULL DEFAULT '',            -- comma separated
  outcome TEXT NOT NULL,                           -- read | proposed | approved | declined | denied | executed | error
  detail TEXT                                      -- JSON
);

CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL,                              -- daily | weekly | monthly
  title TEXT NOT NULL,
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  created_at TEXT NOT NULL,
  created_by TEXT NOT NULL,
  content TEXT NOT NULL,                           -- JSON
  narrative TEXT
);

CREATE TABLE IF NOT EXISTS conversations (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS conversation_messages (
  id INTEGER PRIMARY KEY,
  conversation_id INTEGER NOT NULL REFERENCES conversations(id),
  role TEXT NOT NULL,                              -- user | assistant
  content TEXT NOT NULL,                           -- JSON: API content blocks
  display TEXT,                                    -- JSON: what the UI shows
  created_at TEXT NOT NULL
);

-- What happened on the floor: task assigned, status changed, check in/out.
-- HR and the COO read it as a live feed.
CREATE TABLE IF NOT EXISTS activity (
  id INTEGER PRIMARY KEY,
  at TEXT NOT NULL,                                -- ISO timestamp
  actor_id INTEGER REFERENCES employees(id),       -- who did it
  employee_id INTEGER NOT NULL REFERENCES employees(id), -- whose work / attendance it is
  kind TEXT NOT NULL,                              -- task_assigned | task_status | check_in | check_out
  task_id INTEGER REFERENCES tasks(id),
  text TEXT NOT NULL
);

-- Someone signed in with a verified email that isn't linked to an employee yet.
-- HR or the COO approves (linking them to an employee and a role) or declines.
CREATE TABLE IF NOT EXISTS access_requests (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,                      -- lower-case, verified by the provider
  name TEXT,
  provider TEXT NOT NULL,                          -- google | github | facebook
  status TEXT NOT NULL DEFAULT 'pending',          -- pending | approved | declined
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  decided_at TEXT,
  decided_by INTEGER REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS leave_requests (
  id INTEGER PRIMARY KEY,
  employee_id INTEGER NOT NULL REFERENCES employees(id),
  type TEXT NOT NULL,                              -- annual | sick | casual
  start_date TEXT NOT NULL,                        -- YYYY-MM-DD
  end_date TEXT NOT NULL,
  days INTEGER NOT NULL,                           -- working days (Mon-Fri) in the range
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',          -- pending | approved | declined | cancelled
  created_at TEXT NOT NULL,
  decided_at TEXT,
  decided_by INTEGER REFERENCES employees(id),
  decision_note TEXT,
  original_end_date TEXT,                          -- set when the employee came back early
  original_days INTEGER
);
CREATE INDEX IF NOT EXISTS idx_leave_emp ON leave_requests(employee_id, start_date);

-- Team chat: group threads and direct messages between employees.
CREATE TABLE IF NOT EXISTS chat_threads (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL,                              -- group | dm
  name TEXT,                                       -- groups only
  dm_key TEXT UNIQUE,                              -- dms only: "<lower id>:<higher id>"
  created_by INTEGER REFERENCES employees(id),
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS chat_members (
  thread_id INTEGER NOT NULL REFERENCES chat_threads(id),
  employee_id INTEGER NOT NULL REFERENCES employees(id),
  last_read_id INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (thread_id, employee_id)
);
CREATE TABLE IF NOT EXISTS chat_messages (
  id INTEGER PRIMARY KEY,
  thread_id INTEGER NOT NULL REFERENCES chat_threads(id),
  sender_id INTEGER NOT NULL REFERENCES employees(id),
  body TEXT NOT NULL,
  at TEXT NOT NULL,                                -- ISO timestamp
  reply_to INTEGER REFERENCES chat_messages(id)    -- the message this one answers, if any
);
CREATE INDEX IF NOT EXISTS idx_chat_msg ON chat_messages(thread_id, id);

-- Work reports employees send in; HR and the COO see them as they arrive.
CREATE TABLE IF NOT EXISTS work_reports (
  id INTEGER PRIMARY KEY,
  employee_id INTEGER NOT NULL REFERENCES employees(id),
  kind TEXT NOT NULL,                              -- update | done | blocker | issue
  task_id INTEGER REFERENCES tasks(id) ON DELETE SET NULL,
  progress INTEGER,                                -- task progress reported with it, 0-100
  body TEXT NOT NULL,
  created_at TEXT NOT NULL,                        -- ISO timestamp
  ack_by INTEGER REFERENCES employees(id),         -- HR or the COO, once they've seen it
  ack_at TEXT,
  ack_note TEXT
);
CREATE INDEX IF NOT EXISTS idx_reports_emp ON work_reports(employee_id, id);

-- In-app notifications (the bell, and live pop-ups).
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY,
  recipient_id INTEGER NOT NULL REFERENCES employees(id),
  actor_id INTEGER REFERENCES employees(id),
  kind TEXT NOT NULL,                              -- report | report_ack
  title TEXT NOT NULL,
  body TEXT,
  href TEXT NOT NULL,
  created_at TEXT NOT NULL,
  read_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_notif_to ON notifications(recipient_id, id);

CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE INDEX IF NOT EXISTS idx_tasks_assignee ON tasks(assignee_id, status);
CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance(date);
CREATE INDEX IF NOT EXISTS idx_audit_at ON audit_log(at);
CREATE INDEX IF NOT EXISTS idx_activity_at ON activity(at);

-- Passwords are gone (social sign-in only): clear any left in older databases.
UPDATE users SET password_hash = '' WHERE password_hash != '';
`;

/**
 * Bump when the schema or the seeded company changes. A database seeded with an
 * older version is wiped and re-seeded on the next request.
 */
export const SEED_VERSION = "3";

type Globals = { __erpDb?: DatabaseSync; __erpReadonlyDb?: DatabaseSync; __erpVersion?: string; __erpSchema?: string };
const g = globalThis as Globals;

function open(): DatabaseSync {
  mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;");
  ensureSeeded(db);
  return db;
}

/**
 * Columns added after a table first shipped. CREATE TABLE IF NOT EXISTS leaves an
 * existing table alone, so they are added here without wiping anyone's data.
 */
const ADDED_COLUMNS: { table: string; column: string; ddl: string }[] = [
  { table: "chat_messages", column: "reply_to", ddl: "reply_to INTEGER REFERENCES chat_messages(id)" },
  { table: "leave_requests", column: "original_end_date", ddl: "original_end_date TEXT" },
  { table: "leave_requests", column: "original_days", ddl: "original_days INTEGER" },
];

/**
 * One-off data fixes, each run once per database (remembered in `meta`).
 * They keep everything people created in the app.
 */
const DATA_FIXES: { key: string; run: (db: DatabaseSync) => void }[] = [
  {
    // Seed data used to include made-up tasks. Keep only real ones: tasks assigned
    // in the app (HR, the COO, or an employee adding their own) log a 'task_assigned' activity.
    key: "fix_drop_seeded_tasks",
    run: (db) => {
      const seeded = "SELECT id FROM tasks WHERE id NOT IN (SELECT task_id FROM activity WHERE kind = 'task_assigned' AND task_id IS NOT NULL)";
      db.exec(`UPDATE activity SET task_id = NULL WHERE task_id IN (${seeded})`);
      db.exec(`DELETE FROM tasks WHERE id IN (${seeded})`);
    },
  },
];

function applySchema(db: DatabaseSync) {
  db.exec(SCHEMA);
  for (const c of ADDED_COLUMNS) {
    const cols = db.prepare(`PRAGMA table_info("${c.table}")`).all() as { name: string }[];
    if (!cols.some((x) => x.name === c.column)) db.exec(`ALTER TABLE "${c.table}" ADD COLUMN ${c.ddl}`);
  }
  for (const f of DATA_FIXES) {
    if (db.prepare("SELECT 1 FROM meta WHERE key = ?").get(f.key)) continue;
    db.exec("BEGIN");
    try {
      f.run(db);
      db.prepare("INSERT INTO meta (key, value) VALUES (?, ?)").run(f.key, new Date().toISOString());
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
}

/** Changes when the schema, added columns or data fixes change, so a live dev connection re-applies them. */
const SCHEMA_SIG = SCHEMA + JSON.stringify(ADDED_COLUMNS) + DATA_FIXES.map((f) => f.key).join(",");

/** Creates the schema and seeds it; re-seeds from scratch when the seed version changed. */
function ensureSeeded(db: DatabaseSync) {
  applySchema(db);
  const seeded = db.prepare("SELECT value FROM meta WHERE key = 'seeded_on'").get();
  const version = db.prepare("SELECT value FROM meta WHERE key = 'seed_version'").get() as { value: string } | undefined;
  if (seeded && version?.value === SEED_VERSION) return;
  if (seeded) {
    // Older demo data: drop every table and start over (files may be locked on Windows, so no delete).
    db.exec("PRAGMA foreign_keys = OFF");
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all() as { name: string }[];
    for (const t of tables) db.exec(`DROP TABLE IF EXISTS "${t.name}"`);
    db.exec("PRAGMA foreign_keys = ON");
    applySchema(db);
  }
  seed(db);
  db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('seed_version', ?)").run(SEED_VERSION);
}

/** Read-write connection used by the app's own data layer. */
export function db(): DatabaseSync {
  if (!g.__erpDb) g.__erpDb = open();
  else if (g.__erpVersion !== SEED_VERSION) ensureSeeded(g.__erpDb); // dev: code changed under a live connection
  else if (g.__erpSchema !== SCHEMA_SIG) applySchema(g.__erpDb); // dev: new tables (all CREATE ... IF NOT EXISTS) and columns
  g.__erpVersion = SEED_VERSION;
  g.__erpSchema = SCHEMA_SIG;
  return g.__erpDb;
}

/**
 * A separate read-only connection for the AI's free-form SQL tool.
 * Writes are impossible on it; table access is narrowed further per role
 * with an authorizer (see lib/ai/sql.ts).
 */
export function readonlyDb(): DatabaseSync {
  db(); // make sure the file exists and is seeded
  g.__erpReadonlyDb ??= new DatabaseSync(DB_PATH, { readOnly: true });
  return g.__erpReadonlyDb;
}

/** Runs fn inside a transaction on the main connection. */
export function tx<T>(fn: () => T): T {
  const d = db();
  d.exec("BEGIN");
  try {
    const out = fn();
    d.exec("COMMIT");
    return out;
  } catch (e) {
    d.exec("ROLLBACK");
    throw e;
  }
}
