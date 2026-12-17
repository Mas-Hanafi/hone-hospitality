export const INTENTS = ["Informational", "Commercial", "Transactional", "Navigational"] as const;
export const PRIORITIES = ["High", "Medium", "Low"] as const;
export const STATUSES = ["Idea", "Research", "Draft", "Review", "Ready", "Published"] as const;
export const CONTENT_ORIGINS = ["manual", "template", "ai_suggestion"] as const;

export type ContentOrigin = (typeof CONTENT_ORIGINS)[number];
export type AiMeta = { provider: string; model: string; promptVersion: string; generatedAt: string };
export type ContentBrief = {
  audience: string;
  searchIntent: (typeof INTENTS)[number];
  angle: string;
  outline: string[];
  secondaryKeywords: string[];
  internalLinks: string[];
  notes: string;
  origin: ContentOrigin;
  aiMeta?: AiMeta;
  approvedAt?: string;
};
export type FactCheckItem = { id: string; claim: string; sourceUrl: string; verified: boolean; note: string };
export type ArticleVersion = {
  id: string;
  versionNumber: number;
  createdAt: string;
  note: string;
  status: (typeof STATUSES)[number];
  title: string;
  content: string;
  origin: ContentOrigin;
  aiMeta?: AiMeta;
};

export type Site = {
  id: string;
  name: string;
  domain: string;
  createdAt: string;
  /** Search Console property, once chosen. */
  gscProperty?: string;
  /** GA4 property resource id (`properties/123456`), once chosen. */
  ga4PropertyId?: string;
  /** Bing Webmaster verified site URL, once chosen. */
  bingSiteUrl?: string;
};
export type Keyword = {
  id: string;
  siteId: string;
  term: string;
  intent: (typeof INTENTS)[number];
  cluster: string;
  priority: (typeof PRIORITIES)[number];
  targetUrl?: string;
  createdAt: string;
};
export type Article = {
  id: string;
  siteId: string;
  title: string;
  slug?: string;
  targetUrl?: string;
  keyword: string;
  status: (typeof STATUSES)[number];
  dueDate: string;
  updatedAt: string;
  brief?: ContentBrief;
  content?: string;
  contentOrigin?: ContentOrigin;
  aiMeta?: AiMeta;
  approvedAt?: string;
  factChecks?: FactCheckItem[];
  versions?: ArticleVersion[];
};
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
      { id: "kw-1", siteId, term: "coastal travel guide", intent: "Informational", cluster: "Travel Guides", priority: "High", targetUrl: "/coastal-travel-guide", createdAt: now },
      { id: "kw-2", siteId, term: "best family beach hotels", intent: "Commercial", cluster: "Accommodations", priority: "High", targetUrl: "/family-beach-hotels", createdAt: now },
      { id: "kw-3", siteId, term: "weekend road trip itinerary", intent: "Informational", cluster: "Itineraries", priority: "Medium", targetUrl: "/weekend-itinerary", createdAt: now },
      { id: "kw-4", siteId, term: "national park pass tickets", intent: "Transactional", cluster: "Tickets & Passes", priority: "Medium", createdAt: now },
    ],
    articles: [
      { id: "art-1", siteId, title: "Complete Coastal Travel Guide", slug: "coastal-travel-guide", targetUrl: "/coastal-travel-guide", keyword: "coastal travel guide", status: "Review", dueDate: addDays(2), updatedAt: now },
      { id: "art-2", siteId, title: "Best Family-Friendly Beach Hotels", slug: "family-beach-hotels", targetUrl: "/family-beach-hotels", keyword: "best family beach hotels", status: "Draft", dueDate: addDays(5), updatedAt: now },
      { id: "art-3", siteId, title: "2-Day Weekend Road Trip Itinerary", slug: "weekend-itinerary", targetUrl: "/weekend-itinerary", keyword: "weekend road trip itinerary", status: "Research", dueDate: addDays(8), updatedAt: now },
      { id: "art-4", siteId, title: "Top Outdoor Attractions for Families", slug: "outdoor-family-attractions", keyword: "outdoor attractions for families", status: "Idea", dueDate: addDays(12), updatedAt: now },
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
const isStringList = (v: unknown): v is string[] => Array.isArray(v) && v.every((item) => typeof item === "string");
const isAiMeta = (v: unknown): v is AiMeta => isObject(v) && isText(v.provider) && isText(v.model) && isText(v.promptVersion) && isTimestamp(v.generatedAt);
const isBrief = (v: unknown): v is ContentBrief => isObject(v)
  && typeof v.audience === "string"
  && oneOf(INTENTS, v.searchIntent)
  && typeof v.angle === "string"
  && isStringList(v.outline)
  && isStringList(v.secondaryKeywords)
  && isStringList(v.internalLinks)
  && typeof v.notes === "string"
  && oneOf(CONTENT_ORIGINS, v.origin)
  && (v.aiMeta === undefined || isAiMeta(v.aiMeta))
  && (v.approvedAt === undefined || isTimestamp(v.approvedAt));
const isFactCheck = (v: unknown): v is FactCheckItem => isObject(v)
  && isText(v.id)
  && typeof v.claim === "string"
  && typeof v.sourceUrl === "string"
  && typeof v.verified === "boolean"
  && typeof v.note === "string";
const isVersion = (v: unknown): v is ArticleVersion => isObject(v)
  && isText(v.id)
  && typeof v.versionNumber === "number" && Number.isInteger(v.versionNumber) && v.versionNumber >= 1
  && isTimestamp(v.createdAt)
  && typeof v.note === "string"
  && oneOf(STATUSES, v.status)
  && isText(v.title)
  && typeof v.content === "string"
  && oneOf(CONTENT_ORIGINS, v.origin)
  && (v.aiMeta === undefined || isAiMeta(v.aiMeta));

const isSite = (v: unknown) => isObject(v)
  && isText(v.id)
  && isText(v.name)
  && isText(v.domain)
  && isTimestamp(v.createdAt)
  && (v.gscProperty === undefined || isText(v.gscProperty))
  && (v.ga4PropertyId === undefined || isText(v.ga4PropertyId))
  && (v.bingSiteUrl === undefined || isText(v.bingSiteUrl));
const isKeyword = (v: unknown) => isObject(v) && isText(v.id) && isText(v.term) && oneOf(INTENTS, v.intent) && typeof v.cluster === "string" && oneOf(PRIORITIES, v.priority) && isTimestamp(v.createdAt) && (v.targetUrl === undefined || typeof v.targetUrl === "string");
const isArticle = (v: unknown) => isObject(v)
  && isText(v.id)
  && isText(v.title)
  && typeof v.keyword === "string"
  && oneOf(STATUSES, v.status)
  && isCalendarDate(v.dueDate)
  && isTimestamp(v.updatedAt)
  && (v.slug === undefined || typeof v.slug === "string")
  && (v.targetUrl === undefined || typeof v.targetUrl === "string")
  && (v.brief === undefined || isBrief(v.brief))
  && (v.content === undefined || typeof v.content === "string")
  && (v.contentOrigin === undefined || oneOf(CONTENT_ORIGINS, v.contentOrigin))
  && (v.aiMeta === undefined || isAiMeta(v.aiMeta))
  && (v.approvedAt === undefined || isTimestamp(v.approvedAt))
  && (v.factChecks === undefined || (Array.isArray(v.factChecks) && v.factChecks.every(isFactCheck)))
  && (v.versions === undefined || (Array.isArray(v.versions) && v.versions.every(isVersion)));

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

/**
 * Normalizes a target URL for keyword-to-URL mapping. Accepts a relative path (`/panduan-pantai`)
 * or an `http(s)` URL (reduced to its normalized path + query). Rejects protocol-relative or script URLs.
 */
export function normalizeTargetUrl(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("//") || /\s/.test(trimmed)) return null;
  if (trimmed.startsWith("/")) {
    try {
      const parsed = new URL(`https://example.invalid${trimmed}`);
      const clean = `${parsed.pathname}${parsed.search}`.replace(/\/+$/, "") || "/";
      return clean;
    } catch { return null; }
  }
  try {
    const parsed = new URL(trimmed);
    if (!/^https?:$/.test(parsed.protocol)) return null;
    const clean = `${parsed.pathname}${parsed.search}`.replace(/\/+$/, "") || "/";
    return clean;
  } catch { return null; }
}

/** Validates an external citation/source URL (empty is allowed). */
export function isSafeHttpUrl(input: string): boolean {
  const trimmed = input.trim();
  if (!trimmed) return true;
  try { return /^https?:$/.test(new URL(trimmed).protocol); } catch { return false; }
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "artikel";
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
    ? {
        term: termColumn,
        intent: header.findIndex((h) => ["intent", "search intent"].includes(h)),
        cluster: header.findIndex((h) => ["cluster", "topic cluster"].includes(h)),
        priority: header.indexOf("priority"),
        targetUrl: header.findIndex((h) => ["url", "target url", "target_url", "halaman"].includes(h)),
      }
    : { term: 0, intent: 1, cluster: 2, priority: 3, targetUrl: 4 };
  const match = <T extends string>(list: readonly T[], value: string | undefined, fallback: T) => list.find((item) => item.toLowerCase() === value?.toLowerCase()) ?? fallback;

  const seen = new Set(data.keywords.filter((k) => k.siteId === siteId).map((k) => k.term.trim().toLowerCase()));
  const body = hasHeader ? rows.slice(1) : rows;
  const createdAt = new Date().toISOString();
  const added: Keyword[] = [];
  for (const row of body) {
    const term = row[columns.term] ?? "";
    if (!term || seen.has(term.toLowerCase())) continue;
    seen.add(term.toLowerCase());
    const rawUrl = columns.targetUrl >= 0 ? row[columns.targetUrl] ?? "" : "";
    const targetUrl = rawUrl ? normalizeTargetUrl(rawUrl) ?? undefined : undefined;
    added.push({
      id: uid("kw"),
      siteId,
      term,
      intent: match(INTENTS, row[columns.intent], "Informational"),
      cluster: row[columns.cluster] || "Uncategorized",
      priority: match(PRIORITIES, row[columns.priority], "Medium"),
      ...(targetUrl ? { targetUrl } : {}),
      createdAt,
    });
  }
  return { data: { ...data, keywords: [...added, ...data.keywords] }, added: added.length, skipped: body.length - added.length };
}
