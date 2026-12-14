export const INTENTS = ["Informational", "Commercial", "Transactional", "Navigational"] as const;
export const PRIORITIES = ["High", "Medium", "Low"] as const;
export const STATUSES = ["Idea", "Research", "Draft", "Review", "Ready", "Published"] as const;

export type Site = { id: string; name: string; domain: string; createdAt: string; /** Search Console property, once chosen. */ gscProperty?: string };
export type Keyword = { id: string; siteId: string; term: string; intent: (typeof INTENTS)[number]; cluster: string; priority: (typeof PRIORITIES)[number]; createdAt: string };
export type Article = { id: string; siteId: string; title: string; keyword: string; status: (typeof STATUSES)[number]; dueDate: string; updatedAt: string };
/** `sites` always holds at least one entry, and every keyword and article belongs to one of them. */
export type AppData = { sites: Site[]; activeSiteId: string; keywords: Keyword[]; articles: Article[] };

// Where v0.3 and older kept the workspace in the browser. Only read once, to move it to the database.
export const STORE_KEY = "personal-ai-seo-studio:v1";
export const DEMO_DOMAIN = "example.com";

export function uid(prefix: string) { return `${prefix}-${crypto.randomUUID()}`; }

/** Calendar date in the user's own timezone. toISOString() would give yesterday before 07:00 WIB. */
export function localDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function addDays(days: number, from = new Date()) {
  return localDate(new Date(from.getFullYear(), from.getMonth(), from.getDate() + days));
}

export function createSeed(): AppData {
  const now = new Date().toISOString();
  const siteId = "site-demo";
  return {
    sites: [{ id: siteId, name: "Demo Website", domain: DEMO_DOMAIN, createdAt: now }],
    activeSiteId: siteId,
    keywords: [
      { id: "kw-1", siteId, term: "wisata pantai Gunungkidul", intent: "Informational", cluster: "Wisata Gunungkidul", priority: "High", createdAt: now },
      { id: "kw-2", siteId, term: "hotel dekat Pantai Indrayanti", intent: "Commercial", cluster: "Akomodasi", priority: "High", createdAt: now },
      { id: "kw-3", siteId, term: "itinerary Gunungkidul 2 hari", intent: "Informational", cluster: "Travel Guide", priority: "Medium", createdAt: now },
      { id: "kw-4", siteId, term: "tiket wisata Gunungkidul", intent: "Transactional", cluster: "Tiket & Aktivitas", priority: "Medium", createdAt: now },
    ],
    articles: [
      { id: "art-1", siteId, title: "Panduan Wisata Pantai di Gunungkidul", keyword: "wisata pantai Gunungkidul", status: "Review", dueDate: addDays(2), updatedAt: now },
      { id: "art-2", siteId, title: "Rekomendasi Hotel Dekat Pantai Indrayanti", keyword: "hotel dekat Pantai Indrayanti", status: "Draft", dueDate: addDays(5), updatedAt: now },
      { id: "art-3", siteId, title: "Itinerary Liburan 2 Hari di Gunungkidul", keyword: "itinerary Gunungkidul 2 hari", status: "Research", dueDate: addDays(8), updatedAt: now },
      { id: "art-4", siteId, title: "Tempat Wisata Keluarga di Yogyakarta", keyword: "wisata keluarga Jogja", status: "Idea", dueDate: addDays(12), updatedAt: now },
    ],
  };
}

type Fields = Record<string, unknown>;
const isObject = (v: unknown): v is Fields => typeof v === "object" && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";
const isTimestamp = (v: unknown) => isText(v) && !Number.isNaN(Date.parse(v));
export function isCalendarDate(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const date = new Date(`${v}T00:00:00`);
  return !Number.isNaN(date.getTime()) && localDate(date) === v;
}
const oneOf = (list: readonly string[], v: unknown) => typeof v === "string" && list.includes(v);

const isSite = (v: unknown) => isObject(v) && isText(v.id) && isText(v.name) && isText(v.domain) && isTimestamp(v.createdAt) && (v.gscProperty === undefined || isText(v.gscProperty));
const isKeyword = (v: unknown) => isObject(v) && isText(v.id) && isText(v.term) && oneOf(INTENTS, v.intent) && typeof v.cluster === "string" && oneOf(PRIORITIES, v.priority) && isTimestamp(v.createdAt);
const isArticle = (v: unknown) => isObject(v) && isText(v.id) && isText(v.title) && typeof v.keyword === "string" && oneOf(STATUSES, v.status) && isCalendarDate(v.dueDate) && isTimestamp(v.updatedAt);

/**
 * Reads a workspace sent by the browser or a backup file. Returns null when anything is malformed, so the caller can
 * refuse it instead of rendering broken data. Records from v0.1.0 have no siteId; they go to the active site.
 */
export function parseWorkspace(raw: string): AppData | null {
  let value: unknown;
  try { value = JSON.parse(raw); } catch { return null; }
  if (!isObject(value)) return null;
  const { sites, keywords, articles, activeSiteId } = value;
  if (!Array.isArray(sites) || !Array.isArray(keywords) || !Array.isArray(articles)) return null;
  if (!sites.length || !sites.every(isSite) || !keywords.every(isKeyword) || !articles.every(isArticle)) return null;

  const siteIds = new Set((sites as Site[]).map((s) => s.id));
  const active = typeof activeSiteId === "string" && siteIds.has(activeSiteId) ? activeSiteId : (sites as Site[])[0].id;
  const assign = <T extends { siteId: string }>(item: T): T => siteIds.has(item.siteId) ? item : { ...item, siteId: active };
  return { sites: sites as Site[], activeSiteId: active, keywords: (keywords as Keyword[]).map(assign), articles: (articles as Article[]).map(assign) };
}

/** Accepts a domain or any URL on it. Returns the hostname, or null when it is not a public domain name. */
export function normalizeDomain(input: string): string | null {
  try {
    const trimmed = input.trim();
    const { hostname, protocol } = new URL(/^[a-z]+:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    if (!/^https?:$/.test(protocol)) return null;
    return /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/.test(hostname) ? hostname : null;
  } catch { return null; }
}

/** Removes a site with its keywords and articles. The last site cannot be removed. */
export function removeSite(data: AppData, id: string): AppData {
  const sites = data.sites.filter((s) => s.id !== id);
  if (!sites.length) return data;
  return {
    sites,
    activeSiteId: data.activeSiteId === id ? sites[0].id : data.activeSiteId,
    keywords: data.keywords.filter((k) => k.siteId !== id),
    articles: data.articles.filter((a) => a.siteId !== id),
  };
}

const sameTerm = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
export function hasKeyword(data: AppData, siteId: string, term: string, exceptId?: string) {
  return data.keywords.some((k) => k.siteId === siteId && k.id !== exceptId && sameTerm(k.term, term));
}

function parseCsv(text: string): string[][] {
  const source = text.replace(/^﻿/, "");
  const firstLine = source.split(/\r?\n/, 1)[0];
  // Excel with Indonesian regional settings writes semicolons.
  const delimiter = firstLine.includes("\t") ? "\t" : firstLine.split(";").length > firstLine.split(",").length ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (source[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (char === '"' && cell === "") quoted = true;
    else if (char === delimiter) { row.push(cell.trim()); cell = ""; }
    else if (char === "\n") { row.push(cell.trim()); rows.push(row); row = []; cell = ""; }
    else cell += char;
  }
  row.push(cell.trim());
  rows.push(row);
  return rows.filter((cells) => cells.some(Boolean));
}

const TERM_HEADERS = ["keyword", "keywords", "kata kunci", "term", "query", "queries", "top queries", "kueri", "kueri teratas"];

/**
 * Adds keywords from CSV text. With a header row, columns are matched by name (Search Console query exports
 * work); without one the order is keyword, intent, cluster, priority. Blank terms and duplicates are skipped.
 */
export function importKeywords(data: AppData, siteId: string, csv: string): { data: AppData; added: number; skipped: number } {
  const rows = parseCsv(csv);
  const header = (rows[0] ?? []).map((cell) => cell.toLowerCase());
  const termColumn = header.findIndex((cell) => TERM_HEADERS.includes(cell));
  const hasHeader = termColumn >= 0;
  const columns = hasHeader
    ? { term: termColumn, intent: header.findIndex((h) => ["intent", "search intent"].includes(h)), cluster: header.findIndex((h) => ["cluster", "topic cluster"].includes(h)), priority: header.indexOf("priority") }
    : { term: 0, intent: 1, cluster: 2, priority: 3 };
  const match = <T extends string>(list: readonly T[], value: string | undefined, fallback: T) => list.find((item) => item.toLowerCase() === value?.toLowerCase()) ?? fallback;

  const seen = new Set(data.keywords.filter((k) => k.siteId === siteId).map((k) => k.term.trim().toLowerCase()));
  const body = hasHeader ? rows.slice(1) : rows;
  const createdAt = new Date().toISOString();
  const added: Keyword[] = [];
  for (const row of body) {
    const term = row[columns.term] ?? "";
    if (!term || seen.has(term.toLowerCase())) continue;
    seen.add(term.toLowerCase());
    added.push({ id: uid("kw"), siteId, term, intent: match(INTENTS, row[columns.intent], "Informational"), cluster: row[columns.cluster] || "Uncategorized", priority: match(PRIORITIES, row[columns.priority], "Medium"), createdAt });
  }
  return { data: { ...data, keywords: [...added, ...data.keywords] }, added: added.length, skipped: body.length - added.length };
}
