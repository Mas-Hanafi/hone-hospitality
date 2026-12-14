import { mkdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createClient, type Client, type InStatement, type Row } from "@libsql/client";
import { fillDays, periodRange, sumMetrics, type BreakdownRow, type DailyRow, type Metrics, type Period, type Report } from "../search-console.ts";

export type Dimension = "query" | "page";
export type Breakdown = { dimension: Dimension; days: Period; span: "current" | "previous"; rows: (Metrics & { key: string })[] };

export const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS google_account (id INTEGER PRIMARY KEY CHECK (id = 1), refresh_token TEXT NOT NULL, connected_at TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS gsc_sync (property TEXT PRIMARY KEY, synced_at TEXT NOT NULL, end_date TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS gsc_daily (property TEXT NOT NULL, date TEXT NOT NULL, clicks REAL NOT NULL, impressions REAL NOT NULL, position REAL, PRIMARY KEY (property, date))",
  "CREATE TABLE IF NOT EXISTS gsc_breakdown (property TEXT NOT NULL, dimension TEXT NOT NULL, days INTEGER NOT NULL, span TEXT NOT NULL, key TEXT NOT NULL, clicks REAL NOT NULL, impressions REAL NOT NULL, position REAL, PRIMARY KEY (property, dimension, days, span, key))",
  "CREATE TABLE IF NOT EXISTS workspace (id INTEGER PRIMARY KEY CHECK (id = 1), data TEXT NOT NULL, version INTEGER NOT NULL, updated_at TEXT NOT NULL)",
];

/** A file on this computer, or Turso when TURSO_DATABASE_URL is set. Both speak the same SQL. */
async function open(): Promise<Client> {
  let url = process.env.TURSO_DATABASE_URL;
  if (!url) {
    // Vercel's disk is thrown away between requests, so falling back to a file there would lose data silently.
    if (process.env.VERCEL) throw new Error("TURSO_DATABASE_URL is not set.");
    const dir = process.env.SEO_DATA_DIR || path.join(process.cwd(), "data");
    mkdirSync(dir, { recursive: true });
    url = pathToFileURL(path.join(dir, "seo.db")).href;
  }
  const client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN, timeout: 5000 });
  await client.batch(SCHEMA, "write");
  return client;
}

// Kept on globalThis so hot reload does not open a new connection on every edit.
const cache = globalThis as { seoClient?: Promise<Client> };
function db() {
  cache.seoClient ??= open().catch((error) => { cache.seoClient = undefined; throw error; });
  return cache.seoClient;
}
async function query(sql: string, args: (string | number)[] = []): Promise<Row[]> { return (await (await db()).execute({ sql, args })).rows; }

export async function readEncryptedToken() {
  return ((await query("SELECT refresh_token AS token FROM google_account WHERE id = 1"))[0]?.token as string | undefined) ?? null;
}
export async function writeEncryptedToken(token: string) {
  await query("INSERT OR REPLACE INTO google_account (id, refresh_token, connected_at) VALUES (1, ?, ?)", [token, new Date().toISOString()]);
}
export async function deleteToken() { await query("DELETE FROM google_account"); }

/** `data` is the JSON text of the whole workspace. Null when nothing has been saved yet. */
export async function readWorkspace() {
  const [row] = await query("SELECT data, version FROM workspace WHERE id = 1");
  return row ? { data: row.data as string, version: row.version as number } : null;
}
/** Returns the new version, or null when another device saved since `version` was read. Version 0 means nothing saved yet. */
export async function writeWorkspace(data: string, version: number): Promise<number | null> {
  const now = new Date().toISOString();
  const { rowsAffected } = await (await db()).execute(version === 0
    ? { sql: "INSERT INTO workspace (id, data, version, updated_at) VALUES (1, ?, 1, ?) ON CONFLICT DO NOTHING", args: [data, now] }
    : { sql: "UPDATE workspace SET data = ?, version = version + 1, updated_at = ? WHERE id = 1 AND version = ?", args: [data, now, version] });
  return rowsAffected ? version + 1 : null;
}

/** All or nothing, so a failed sync never leaves half of the old numbers next to half of the new ones. */
export async function saveSync(property: string, end: string, daily: DailyRow[], breakdowns: Breakdown[]) {
  // Rows travel as one JSON argument per statement: thousands of separate inserts are slow against a remote database.
  const statements: InStatement[] = [
    // Daily rows are only added or updated: Search Console forgets them after 16 months, this database does not.
    { sql: `INSERT OR REPLACE INTO gsc_daily (property, date, clicks, impressions, position)
        SELECT ?, value ->> 'date', value ->> 'clicks', value ->> 'impressions', value ->> 'position' FROM json_each(?)`, args: [property, JSON.stringify(daily)] },
    { sql: "DELETE FROM gsc_breakdown WHERE property = ?", args: [property] },
    ...breakdowns.map((b) => ({ sql: `INSERT OR REPLACE INTO gsc_breakdown (property, dimension, days, span, key, clicks, impressions, position)
        SELECT ?, ?, ?, ?, value ->> 'key', value ->> 'clicks', value ->> 'impressions', value ->> 'position' FROM json_each(?)`, args: [property, b.dimension, b.days, b.span, JSON.stringify(b.rows)] })),
    { sql: "INSERT OR REPLACE INTO gsc_sync (property, synced_at, end_date) VALUES (?, ?, ?)", args: [property, new Date().toISOString(), end] },
  ];
  await (await db()).batch(statements, "write");
}

/** Null when the property has never been synced. */
export async function readReport(property: string, days: Period): Promise<Report | null> {
  const [sync] = await query("SELECT synced_at AS syncedAt, end_date AS endDate FROM gsc_sync WHERE property = ?", [property]);
  if (!sync) return null;
  const { start, end, previousStart, previousEnd } = periodRange(sync.endDate as string, days);
  const daily = async (from: string, to: string) => (await query("SELECT date, clicks, impressions, position FROM gsc_daily WHERE property = ? AND date BETWEEN ? AND ? ORDER BY date", [property, from, to]))
    .map(({ date, clicks, impressions, position }) => ({ date, clicks, impressions, position }) as DailyRow);
  const top = async (dimension: Dimension) => (await query(`
    SELECT c.key, c.clicks, c.impressions, c.position, p.clicks AS previousClicks
    FROM gsc_breakdown c LEFT JOIN gsc_breakdown p ON p.property = c.property AND p.dimension = c.dimension AND p.days = c.days AND p.key = c.key AND p.span = 'previous'
    WHERE c.property = ? AND c.dimension = ? AND c.days = ? AND c.span = 'current'
    ORDER BY c.clicks DESC, c.impressions DESC LIMIT 10`, [property, dimension, days]))
    .map(({ key, clicks, impressions, position, previousClicks }) => ({ key, clicks, impressions, position, previousClicks }) as BreakdownRow);
  const [rows, previous, [oldest], queries, pages] = await Promise.all([
    daily(start, end), daily(previousStart, previousEnd), query("SELECT min(date) AS date FROM gsc_daily WHERE property = ?", [property]), top("query"), top("page"),
  ]);
  const first = oldest.date as string | null;
  return {
    syncedAt: sync.syncedAt as string,
    start,
    end,
    totals: sumMetrics(rows),
    previous: first && first <= previousStart ? sumMetrics(previous) : null,
    daily: first ? fillDays(rows, first > start ? first : start, end) : [],
    queries,
    pages,
  };
}
