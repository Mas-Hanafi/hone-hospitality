/**
 * Copies everything in data/seo.db to the empty online database. The local file is only read.
 * Run once: node --env-file=.env.online scripts/copy-to-online.ts
 */
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createClient } from "@libsql/client";
import { SCHEMA } from "../lib/server/store.ts";

const ROWS_PER_STATEMENT = 500;
const target = process.env.TURSO_DATABASE_URL;
if (!target) throw new Error("TURSO_DATABASE_URL belum diisi.");

const local = createClient({ url: pathToFileURL(path.join(process.env.SEO_DATA_DIR || "data", "seo.db")).href });
const online = createClient({ url: target, authToken: process.env.TURSO_AUTH_TOKEN });
await online.batch(SCHEMA, "write");

const tables = ["google_account", "gsc_sync", "gsc_daily", "gsc_breakdown", "workspace"];
const count = async (client: typeof local, table: string) => Number((await client.execute(`SELECT count(*) AS n FROM ${table}`)).rows[0].n);
for (const table of tables) if (await count(online, table)) throw new Error(`Database online sudah berisi data (${table}). Tidak ada yang disalin.`);

const statements = [];
for (const table of tables) {
  const { columns, rows } = await local.execute(`SELECT * FROM ${table}`);
  for (let i = 0; i < rows.length; i += ROWS_PER_STATEMENT) {
    const part = rows.slice(i, i + ROWS_PER_STATEMENT).map((row) => columns.map((c) => row[c]));
    statements.push({ sql: `INSERT INTO ${table} (${columns.join(", ")}) SELECT ${columns.map((_, n) => `value ->> ${n}`).join(", ")} FROM json_each(?)`, args: [JSON.stringify(part)] });
  }
}
await online.batch(statements, "write"); // One transaction: everything arrives, or nothing.

for (const table of tables) {
  const [from, to] = [await count(local, table), await count(online, table)];
  console.log(`${table}: ${to} dari ${from} baris`);
  if (from !== to) process.exitCode = 1;
}
