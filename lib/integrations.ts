import { isSafeHttpUrl, normalizeTargetUrl, uid } from "./workspace.ts";

export const DATA_CLASSES = ["observed", "estimated", "manual"] as const;
export type DataClass = (typeof DATA_CLASSES)[number];

export type Ga4Property = { propertyId: string; displayName: string; accountName: string };
export type Ga4LandingRow = {
  pagePath: string;
  sessions: number;
  engagedSessions: number;
  engagementRate: number;
  conversions: number;
};
export type Ga4Report = {
  propertyId: string;
  source: "ga4";
  dataClass: "observed";
  start: string;
  end: string;
  syncedAt: string;
  totals: { sessions: number; engagedSessions: number; engagementRate: number | null; conversions: number };
  landingPages: Ga4LandingRow[];
};

export type BingRow = { key: string; clicks: number; impressions: number; ctr: number | null; position: number | null };
export type BingReport = {
  siteUrl: string;
  source: "bing_webmaster";
  dataClass: "observed";
  start: string;
  end: string;
  syncedAt: string;
  totals: { clicks: number; impressions: number; ctr: number | null; position: number | null };
  queries: BingRow[];
  pages: BingRow[];
};

export type BacklinkRecord = {
  sourceUrl: string;
  sourceDomain: string;
  targetUrl: string;
  anchor: string;
  rel: string;
  provider: string;
  dataClass: DataClass;
  firstSeen: string;
  lastSeen: string;
};

export type BacklinkSnapshot = {
  id: string;
  siteId: string;
  capturedAt: string;
  provider: string;
  dataClass: DataClass;
  totalLinks: number;
  referringDomains: number;
  links: BacklinkRecord[];
};

export type ReferringDomainDiff = {
  previousSnapshotId: string;
  previousCapturedAt: string;
  newDomains: string[];
  lostDomains: string[];
  retainedCount: number;
  linksDelta: number;
};

function parseCsvRows(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, "");
  const firstLine = source.split(/\r?\n/, 1)[0] ?? "";
  const delimiter = firstLine.includes("\t") ? "\t" : firstLine.split(";").length > firstLine.split(",").length ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (source[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === delimiter) { row.push(cell.trim()); cell = ""; }
    else if (ch === "\n") { row.push(cell.trim()); rows.push(row); row = []; cell = ""; }
    else if (ch !== "\r") cell += ch;
  }
  row.push(cell.trim());
  rows.push(row);
  return rows.filter((r) => r.some(Boolean));
}

const SOURCE_HEADERS = ["source url", "source_url", "referring page url", "referring page", "source", "from", "linking url", "url sumber"];
const TARGET_HEADERS = ["target url", "target_url", "target", "to", "destination", "url target"];
const ANCHOR_HEADERS = ["anchor", "anchor text", "anchor_text", "teks anchor"];
const REL_HEADERS = ["rel", "type", "link type", "attributes"];
const FIRST_SEEN_HEADERS = ["first seen", "first_seen", "discovered"];
const LAST_SEEN_HEADERS = ["last seen", "last_seen", "updated"];

/**
 * Parses a backlink CSV (GSC Links, Bing, Ahrefs/Semrush/Moz, or manual) into a timestamped snapshot.
 * Preserves whether the data is observed (e.g. GSC/Bing), third-party estimated, or manual.
 */
export function parseBacklinksCsv(
  csv: string,
  options: { siteId: string; provider: string; dataClass: DataClass; capturedAt?: string },
): { snapshot: BacklinkSnapshot; skipped: number } {
  const rows = parseCsvRows(csv);
  const header = (rows[0] ?? []).map((h) => h.toLowerCase());
  const sourceCol = header.findIndex((h) => SOURCE_HEADERS.includes(h));
  const hasHeader = sourceCol >= 0;

  const cols = hasHeader
    ? {
        source: sourceCol,
        target: header.findIndex((h) => TARGET_HEADERS.includes(h)),
        anchor: header.findIndex((h) => ANCHOR_HEADERS.includes(h)),
        rel: header.findIndex((h) => REL_HEADERS.includes(h)),
        firstSeen: header.findIndex((h) => FIRST_SEEN_HEADERS.includes(h)),
        lastSeen: header.findIndex((h) => LAST_SEEN_HEADERS.includes(h)),
      }
    : { source: 0, target: 1, anchor: 2, rel: 3, firstSeen: -1, lastSeen: -1 };

  const body = hasHeader ? rows.slice(1) : rows;
  const capturedAt = options.capturedAt ?? new Date().toISOString();
  const seen = new Set<string>();
  const links: BacklinkRecord[] = [];
  let skipped = 0;

  for (const row of body) {
    const rawSource = (row[cols.source] ?? "").trim();
    if (!rawSource) { skipped++; continue; }
    const sourceUrl = /^https?:\/\//i.test(rawSource) ? rawSource : `https://${rawSource}`;
    if (!isSafeHttpUrl(sourceUrl)) { skipped++; continue; }

    let sourceDomain: string;
    try {
      const parsed = new URL(sourceUrl);
      sourceDomain = parsed.hostname.toLowerCase().replace(/^www\./, "");
      if (!sourceDomain.includes(".")) { skipped++; continue; }
    } catch { skipped++; continue; }

    const rawTarget = cols.target >= 0 ? (row[cols.target] ?? "").trim() : "/";
    const normalizedTarget = rawTarget ? normalizeTargetUrl(rawTarget) : "/";
    const targetUrl = normalizedTarget || "/";

    const dedupeKey = `${sourceUrl.toLowerCase()}|${targetUrl.toLowerCase()}`;
    if (seen.has(dedupeKey)) { skipped++; continue; }
    seen.add(dedupeKey);

    links.push({
      sourceUrl,
      sourceDomain,
      targetUrl,
      anchor: cols.anchor >= 0 ? (row[cols.anchor] ?? "").trim() : "",
      rel: cols.rel >= 0 ? (row[cols.rel] ?? "").trim() : "",
      provider: options.provider.trim() || "CSV Import",
      dataClass: options.dataClass,
      firstSeen: (cols.firstSeen >= 0 && row[cols.firstSeen]?.trim()) || capturedAt.slice(0, 10),
      lastSeen: (cols.lastSeen >= 0 && row[cols.lastSeen]?.trim()) || capturedAt.slice(0, 10),
    });
  }

  const domains = new Set(links.map((l) => l.sourceDomain));
  return {
    snapshot: {
      id: uid("bl"),
      siteId: options.siteId,
      capturedAt,
      provider: options.provider.trim() || "CSV Import",
      dataClass: options.dataClass,
      totalLinks: links.length,
      referringDomains: domains.size,
      links,
    },
    skipped,
  };
}

/** Tracks new and lost referring domains between two backlink snapshots. */
export function compareReferringDomains(current: BacklinkSnapshot, previous: BacklinkSnapshot): ReferringDomainDiff {
  const currDomains = new Set(current.links.map((l) => l.sourceDomain));
  const prevDomains = new Set(previous.links.map((l) => l.sourceDomain));

  const newDomains = [...currDomains].filter((d) => !prevDomains.has(d)).sort();
  const lostDomains = [...prevDomains].filter((d) => !currDomains.has(d)).sort();
  const retainedCount = currDomains.size - newDomains.length;

  return {
    previousSnapshotId: previous.id,
    previousCapturedAt: previous.capturedAt,
    newDomains,
    lostDomains,
    retainedCount,
    linksDelta: current.totalLinks - previous.totalLinks,
  };
}

function csvCell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

export function exportBacklinksCsv(snapshot: BacklinkSnapshot, domain: string): { filename: string; csv: string } {
  const header = ["Data Class", "Provider", "Source Domain", "Source URL", "Target URL", "Anchor", "Rel", "First Seen", "Last Seen"];
  const rows = snapshot.links.map((l) =>
    [l.dataClass, l.provider, l.sourceDomain, l.sourceUrl, l.targetUrl, l.anchor, l.rel, l.firstSeen, l.lastSeen].map(csvCell).join(","),
  );
  return {
    filename: `backlinks-${domain}-${snapshot.capturedAt.slice(0, 10)}.csv`,
    csv: `\uFEFF${[header.join(","), ...rows].join("\n")}\n`,
  };
}
