import { mkdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createClient, type Client, type InStatement, type Row } from "@libsql/client";
import { fillDays, periodRange, sumMetrics, type BreakdownRow, type DailyRow, type Metrics, type Period, type Report } from "../search-console.ts";
import type { AuditRun } from "../audit.ts";
import type { BacklinkSnapshot, BingReport, Ga4Report } from "../integrations.ts";
import type { AiPrompt, AiVisibilitySnapshot, SeoTask } from "../visibility.ts";

export type Dimension = "query" | "page";
export type Breakdown = { dimension: Dimension; days: Period; span: "current" | "previous"; rows: (Metrics & { key: string })[] };

export const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS google_account (id INTEGER PRIMARY KEY CHECK (id = 1), refresh_token TEXT NOT NULL, connected_at TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS gsc_sync (property TEXT PRIMARY KEY, synced_at TEXT NOT NULL, end_date TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS gsc_daily (property TEXT NOT NULL, date TEXT NOT NULL, clicks REAL NOT NULL, impressions REAL NOT NULL, position REAL, PRIMARY KEY (property, date))",
  "CREATE TABLE IF NOT EXISTS gsc_breakdown (property TEXT NOT NULL, dimension TEXT NOT NULL, days INTEGER NOT NULL, span TEXT NOT NULL, key TEXT NOT NULL, clicks REAL NOT NULL, impressions REAL NOT NULL, position REAL, PRIMARY KEY (property, dimension, days, span, key))",
  "CREATE TABLE IF NOT EXISTS workspace (id INTEGER PRIMARY KEY CHECK (id = 1), data TEXT NOT NULL, version INTEGER NOT NULL, updated_at TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS seo_audits (id TEXT PRIMARY KEY, site_id TEXT NOT NULL, domain TEXT NOT NULL, started_at TEXT NOT NULL, finished_at TEXT NOT NULL, pages_crawled INTEGER NOT NULL, issues_count INTEGER NOT NULL, payload TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS ga4_reports (property_id TEXT PRIMARY KEY, synced_at TEXT NOT NULL, payload TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS bing_reports (site_url TEXT PRIMARY KEY, synced_at TEXT NOT NULL, payload TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS backlink_snapshots (id TEXT PRIMARY KEY, site_id TEXT NOT NULL, captured_at TEXT NOT NULL, provider TEXT NOT NULL, data_class TEXT NOT NULL, payload TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS ai_prompts (id TEXT PRIMARY KEY, site_id TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS ai_visibility_tests (id TEXT PRIMARY KEY, site_id TEXT NOT NULL, tested_at TEXT NOT NULL, payload TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS seo_tasks (id TEXT PRIMARY KEY, site_id TEXT NOT NULL, status TEXT NOT NULL, updated_at TEXT NOT NULL, payload TEXT NOT NULL)",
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

/** Saves an audit run and retains the 20 most recent runs per site. */
export async function saveAuditRun(run: AuditRun) {
  const statements: InStatement[] = [
    {
      sql: "INSERT OR REPLACE INTO seo_audits (id, site_id, domain, started_at, finished_at, pages_crawled, issues_count, payload) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      args: [run.id, run.siteId, run.domain, run.startedAt, run.finishedAt, run.pagesCrawled, run.issues.length, JSON.stringify(run)],
    },
    {
      sql: "DELETE FROM seo_audits WHERE site_id = ? AND id NOT IN (SELECT id FROM seo_audits WHERE site_id = ? ORDER BY finished_at DESC LIMIT 20)",
      args: [run.siteId, run.siteId],
    },
  ];
  await (await db()).batch(statements, "write");
}

/** Returns recent audit runs for a site, newest first. */
export async function listAuditRuns(siteId: string, limit = 10): Promise<AuditRun[]> {
  const rows = await query("SELECT payload FROM seo_audits WHERE site_id = ? ORDER BY finished_at DESC LIMIT ?", [siteId, limit]);
  return rows.map((row) => JSON.parse(row.payload as string) as AuditRun);
}

export async function saveGa4Report(report: Ga4Report) {
  await query("INSERT OR REPLACE INTO ga4_reports (property_id, synced_at, payload) VALUES (?, ?, ?)", [report.propertyId, report.syncedAt, JSON.stringify(report)]);
}
export async function readGa4Report(propertyId: string): Promise<Ga4Report | null> {
  const [row] = await query("SELECT payload FROM ga4_reports WHERE property_id = ?", [propertyId]);
  return row ? (JSON.parse(row.payload as string) as Ga4Report) : null;
}

export async function saveBingReport(report: BingReport) {
  await query("INSERT OR REPLACE INTO bing_reports (site_url, synced_at, payload) VALUES (?, ?, ?)", [report.siteUrl, report.syncedAt, JSON.stringify(report)]);
}
export async function readBingReport(siteUrl: string): Promise<BingReport | null> {
  const [row] = await query("SELECT payload FROM bing_reports WHERE site_url = ?", [siteUrl]);
  return row ? (JSON.parse(row.payload as string) as BingReport) : null;
}

export async function saveBacklinkSnapshot(snapshot: BacklinkSnapshot) {
  const statements: InStatement[] = [
    {
      sql: "INSERT OR REPLACE INTO backlink_snapshots (id, site_id, captured_at, provider, data_class, payload) VALUES (?, ?, ?, ?, ?, ?)",
      args: [snapshot.id, snapshot.siteId, snapshot.capturedAt, snapshot.provider, snapshot.dataClass, JSON.stringify(snapshot)],
    },
    {
      sql: "DELETE FROM backlink_snapshots WHERE site_id = ? AND id NOT IN (SELECT id FROM backlink_snapshots WHERE site_id = ? ORDER BY captured_at DESC LIMIT 20)",
      args: [snapshot.siteId, snapshot.siteId],
    },
  ];
  await (await db()).batch(statements, "write");
}

export async function listBacklinkSnapshots(siteId: string, limit = 10): Promise<BacklinkSnapshot[]> {
  const rows = await query("SELECT payload FROM backlink_snapshots WHERE site_id = ? ORDER BY captured_at DESC LIMIT ?", [siteId, limit]);
  return rows.map((row) => JSON.parse(row.payload as string) as BacklinkSnapshot);
}

export async function listAiPrompts(siteId: string): Promise<AiPrompt[]> {
  const rows = await query("SELECT payload FROM ai_prompts WHERE site_id = ? ORDER BY created_at DESC", [siteId]);
  return rows.map((row) => JSON.parse(row.payload as string) as AiPrompt);
}
export async function saveAiPrompt(prompt: AiPrompt) {
  await query("INSERT OR REPLACE INTO ai_prompts (id, site_id, created_at, payload) VALUES (?, ?, ?, ?)", [prompt.id, prompt.siteId, prompt.createdAt, JSON.stringify(prompt)]);
}
export async function deleteAiPrompt(siteId: string, id: string) {
  await query("DELETE FROM ai_prompts WHERE site_id = ? AND id = ?", [siteId, id]);
}

export async function listAiVisibilitySnapshots(siteId: string, limit = 100): Promise<AiVisibilitySnapshot[]> {
  const rows = await query("SELECT payload FROM ai_visibility_tests WHERE site_id = ? ORDER BY tested_at DESC LIMIT ?", [siteId, limit]);
  return rows.map((row) => JSON.parse(row.payload as string) as AiVisibilitySnapshot);
}
export async function saveAiVisibilitySnapshot(snapshot: AiVisibilitySnapshot) {
  await query("INSERT OR REPLACE INTO ai_visibility_tests (id, site_id, tested_at, payload) VALUES (?, ?, ?, ?)", [snapshot.id, snapshot.siteId, snapshot.testedAt, JSON.stringify(snapshot)]);
}
export async function deleteAiVisibilitySnapshot(siteId: string, id: string) {
  await query("DELETE FROM ai_visibility_tests WHERE site_id = ? AND id = ?", [siteId, id]);
}

export async function listSeoTasks(siteId: string): Promise<SeoTask[]> {
  const rows = await query("SELECT payload FROM seo_tasks WHERE site_id = ? ORDER BY updated_at DESC", [siteId]);
  return rows.map((row) => JSON.parse(row.payload as string) as SeoTask);
}
export async function saveSeoTask(task: SeoTask) {
  await query("INSERT OR REPLACE INTO seo_tasks (id, site_id, status, updated_at, payload) VALUES (?, ?, ?, ?, ?)", [task.id, task.siteId, task.status, task.updatedAt, JSON.stringify(task)]);
}
export async function deleteSeoTask(siteId: string, id: string) {
  await query("DELETE FROM seo_tasks WHERE site_id = ? AND id = ?", [siteId, id]);
}
