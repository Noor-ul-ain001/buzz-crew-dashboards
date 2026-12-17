// Copies the local SQLite ERP database (data/erp.db) into Postgres (Neon).
//
//   node --env-file=.env.local scripts/migrate-to-neon.mjs [path/to/erp.db] [--replace]
//
// Uses DATABASE_URL_UNPOOLED when set (better for one long transaction), else DATABASE_URL.
// Refuses to touch a database that already holds people's data unless --replace is given,
// which empties every ERP table first. Everything happens in one transaction.
import { readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import pg from "pg";

const args = process.argv.slice(2);
const replace = args.includes("--replace");
const file = args.find((a) => !a.startsWith("--")) ?? path.join("data", "erp.db");
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) throw new Error("Set DATABASE_URL (the Neon connection string) in .env.local first.");

// The schema lives in lib/erp/db.ts; read it from there so the two never drift apart.
const dbts = readFileSync(new URL("../lib/erp/db.ts", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const schema = dbts.slice(dbts.indexOf("export const SCHEMA = `") + "export const SCHEMA = `".length, dbts.indexOf("`;\n\n/** Columns added"));
// Tables in creation order, so rows referencing another table are copied after it.
const tables = [...schema.matchAll(/CREATE TABLE IF NOT EXISTS (\w+)/g)].map((m) => m[1]);

const src = new DatabaseSync(file, { readOnly: true });
const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query("BEGIN");
  await client.query(schema);
  const existing = Number((await client.query("SELECT COUNT(*) AS n FROM audit_log WHERE action != 'Database created with the team roster'")).rows[0].n);
  const people = Number((await client.query("SELECT COUNT(*) AS n FROM employees")).rows[0].n);
  if ((existing || people) && !replace) {
    throw new Error(`The target database already has data (${people} employees). Re-run with --replace to overwrite it.`);
  }
  await client.query(`TRUNCATE ${tables.map((t) => `"${t}"`).join(", ")} RESTART IDENTITY CASCADE`);

  for (const t of tables) {
    const has = src.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(t);
    if (!has) {
      console.log(`${t.padEnd(22)} (not in the SQLite file, left empty)`);
      continue;
    }
    const target = new Set((await client.query("SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1", [t])).rows.map((r) => r.column_name));
    const cols = src.prepare(`PRAGMA table_info("${t}")`).all().map((c) => c.name).filter((c) => target.has(c));
    const hasId = cols.includes("id");
    const rows = src.prepare(`SELECT ${cols.map((c) => `"${c}"`).join(", ")} FROM "${t}"${hasId ? " ORDER BY id" : ""}`).all();
    // Self-references (employees.manager_id, chat_messages.reply_to) point at rows copied earlier: ids ascend.
    for (let i = 0; i < rows.length; i += 500) {
      const chunk = rows.slice(i, i + 500);
      const params = [];
      const values = chunk.map((r) => `(${cols.map((c) => (params.push(r[c] ?? null), `$${params.length}`)).join(", ")})`);
      await client.query(`INSERT INTO "${t}" (${cols.map((c) => `"${c}"`).join(", ")}) OVERRIDING SYSTEM VALUE VALUES ${values.join(", ")}`, params);
    }
    console.log(`${t.padEnd(22)} ${rows.length} rows`);
  }

  // New rows continue after the copied ids.
  const ids = (await client.query("SELECT table_name AS t FROM information_schema.columns WHERE table_schema = current_schema() AND column_name = 'id' AND is_identity = 'YES'")).rows;
  for (const { t } of ids) await client.query(`SELECT setval(pg_get_serial_sequence('"${t}"', 'id'), COALESCE((SELECT MAX(id) FROM "${t}"), 0) + 1, false)`);

  await client.query("COMMIT");
  console.log(`\nCopied ${file} into Postgres.`);
} catch (e) {
  await client.query("ROLLBACK").catch(() => {});
  console.error(`Nothing was changed: ${e.message}`);
  process.exitCode = 1;
} finally {
  await client.end();
  src.close();
}
