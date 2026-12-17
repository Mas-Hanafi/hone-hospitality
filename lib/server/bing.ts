import type { BingReport, BingRow } from "../integrations.ts";
import { GoogleError } from "./google.ts";

const BING_API = "https://ssl.bing.com/webmaster/api.svc/json";

export function getBingStatus() {
  return { configured: Boolean(process.env.BING_WEBMASTER_API_KEY?.trim()) };
}

function requireBingKey(): string {
  const key = process.env.BING_WEBMASTER_API_KEY?.trim();
  if (!key) throw new GoogleError("not_configured", "BING_WEBMASTER_API_KEY belum diisi di .env.local.");
  return key;
}

async function callBing<T>(endpoint: string, params: Record<string, string>, fetchFn: typeof fetch = fetch): Promise<T> {
  const key = requireBingKey();
  const url = new URL(`${BING_API}/${endpoint}`);
  url.searchParams.set("apikey", key);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  let response: Response;
  try {
    response = await fetchFn(url.toString(), { method: "GET", cache: "no-store", signal: AbortSignal.timeout(25_000) });
  } catch {
    throw new GoogleError("network", "Bing Webmaster API tidak bisa dihubungi. Periksa koneksi lalu coba lagi.");
  }

  if (response.status === 429) throw new GoogleError("quota", "Kuota Bing Webmaster API sedang penuh. Coba lagi nanti.");
  if (response.status === 401 || response.status === 403) throw new GoogleError("forbidden", "API key Bing Webmaster ditolak atau tidak memiliki akses ke situs tersebut.");
  if (!response.ok) throw new GoogleError("api", `Bing Webmaster mengembalikan error ${response.status}.`);
  const body = await response.json().catch(() => null) as { d?: T } | null;
  if (!body || body.d === undefined) throw new GoogleError("api", "Respons Bing Webmaster tidak valid.");
  return body.d;
}

export async function listBingSites(fetchFn: typeof fetch = fetch): Promise<string[]> {
  const sites = await callBing<{ Url?: string }[]>("GetUserSites", {}, fetchFn);
  return (sites ?? []).map((s) => s.Url).filter((u): u is string => typeof u === "string" && u.trim() !== "");
}

type BingStatItem = {
  Query?: string;
  Url?: string;
  Date?: string;
  Clicks?: number;
  Impressions?: number;
  AvgClickPosition?: number;
  AvgImpressionPosition?: number;
};

function parseBingDate(raw?: string): string | null {
  if (!raw) return null;
  const ms = raw.match(/\/Date\((\d+)/)?.[1];
  if (ms) return new Date(Number(ms)).toISOString().slice(0, 10);
  const parsed = Date.parse(raw);
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString().slice(0, 10);
}

function aggregateBingRows(items: BingStatItem[], keyField: "Query" | "Url"): { rows: BingRow[]; dates: string[] } {
  const byKey = new Map<string, { clicks: number; impressions: number; weightedPos: number }>();
  const dates: string[] = [];

  for (const item of items) {
    const date = parseBingDate(item.Date);
    if (date) dates.push(date);
    const key = item[keyField]?.trim();
    if (!key) continue;
    const clicks = Number(item.Clicks ?? 0);
    const impressions = Number(item.Impressions ?? 0);
    const pos = Number(item.AvgImpressionPosition ?? item.AvgClickPosition ?? 0);
    const prev = byKey.get(key) ?? { clicks: 0, impressions: 0, weightedPos: 0 };
    byKey.set(key, {
      clicks: prev.clicks + clicks,
      impressions: prev.impressions + impressions,
      weightedPos: prev.weightedPos + (pos > 0 ? pos * Math.max(impressions, 1) : 0),
    });
  }

  const rows: BingRow[] = [...byKey.entries()]
    .map(([key, v]) => ({
      key,
      clicks: v.clicks,
      impressions: v.impressions,
      ctr: v.impressions > 0 ? v.clicks / v.impressions : null,
      position: v.weightedPos > 0 ? v.weightedPos / Math.max(v.impressions, 1) : null,
    }))
    .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions)
    .slice(0, 25);

  return { rows, dates };
}

/** Fetches observed query & page stats from Bing Webmaster JSON API. */
export async function fetchBingReport(siteUrl: string, fetchFn: typeof fetch = fetch): Promise<BingReport> {
  const cleanUrl = siteUrl.trim();
  if (!/^https?:\/\//i.test(cleanUrl)) throw new GoogleError("invalid", "URL situs Bing harus diawali http:// atau https://.");

  const [queryStats, pageStats] = await Promise.all([
    callBing<BingStatItem[]>("GetQueryStats", { siteUrl: cleanUrl }, fetchFn),
    callBing<BingStatItem[]>("GetPageStats", { siteUrl: cleanUrl }, fetchFn),
  ]);

  const queriesAgg = aggregateBingRows(queryStats ?? [], "Query");
  const pagesAgg = aggregateBingRows(pageStats ?? [], "Url");
  const allDates = [...queriesAgg.dates, ...pagesAgg.dates].sort();

  const clicks = pagesAgg.rows.reduce((s, r) => s + r.clicks, 0) || queriesAgg.rows.reduce((s, r) => s + r.clicks, 0);
  const impressions = pagesAgg.rows.reduce((s, r) => s + r.impressions, 0) || queriesAgg.rows.reduce((s, r) => s + r.impressions, 0);
  const weightedPos = pagesAgg.rows.reduce((s, r) => s + (r.position ? r.position * r.impressions : 0), 0);

  return {
    siteUrl: cleanUrl,
    source: "bing_webmaster",
    dataClass: "observed",
    start: allDates[0] ?? new Date().toISOString().slice(0, 10),
    end: allDates[allDates.length - 1] ?? new Date().toISOString().slice(0, 10),
    syncedAt: new Date().toISOString(),
    totals: {
      clicks,
      impressions,
      ctr: impressions > 0 ? clicks / impressions : null,
      position: impressions > 0 && weightedPos > 0 ? weightedPos / impressions : null,
    },
    queries: queriesAgg.rows,
    pages: pagesAgg.rows,
  };
}
