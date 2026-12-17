import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";

function loadDotEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const rawVal = trimmed.slice(eq + 1).trim();
    const value = rawVal.replace(/^["']|["']$/g, "");
    if (!process.env[key] && value) {
      process.env[key] = value;
    }
  }
}

/** Splits a PostgreSQL script into individual statements, preserving $$...$$ blocks and string literals. */
function splitSqlStatements(sql) {
  const statements = [];
  let current = "";
  let inSingle = false;
  let inDollar = false;
  let inLineComment = false;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (inLineComment) {
      current += ch;
      if (ch === "\n") inLineComment = false;
      continue;
    }
    if (!inSingle && !inDollar && ch === "-" && next === "-") {
      inLineComment = true;
      current += ch;
      continue;
    }
    if (!inDollar && ch === "'") {
      inSingle = !inSingle;
      current += ch;
      continue;
    }
    if (!inSingle && ch === "$" && next === "$") {
      inDollar = !inDollar;
      current += "$$";
      i++;
      continue;
    }
    if (!inSingle && !inDollar && ch === ";") {
      const trimmed = current.trim();
      if (trimmed) statements.push(trimmed);
      current = "";
      continue;
    }
    current += ch;
  }

  const tail = current.trim();
  if (tail) statements.push(tail);
  return statements;
}

loadDotEnvLocal();

const url = process.env.DATABASE_URL?.trim();
if (!url) {
  console.error("ERROR: DATABASE_URL is not set. Add your Neon Postgres connection string to .env.local.");
  process.exit(1);
}

const migrationsDir = path.join(process.cwd(), "db", "migrations");
const files = readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort();
const sql = neon(url);

for (const file of files) {
  const migrationPath = path.join(migrationsDir, file);
  const sqlText = readFileSync(migrationPath, "utf8");
  const statements = splitSqlStatements(sqlText);
  console.log(`Applying Neon migration (${statements.length} statements): ${file}`);
  for (const stmt of statements) {
    await sql.query(stmt);
  }
}

const tables = await sql`
  SELECT table_name
  FROM information_schema.tables
  WHERE table_schema = 'public'
  ORDER BY table_name
`;
console.log("Migration applied successfully. Public tables:", tables.map((r) => r.table_name).join(", "));
