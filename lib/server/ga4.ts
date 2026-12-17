import type { Ga4LandingRow, Ga4Property, Ga4Report } from "../integrations.ts";
import { shiftDate } from "../search-console.ts";
import { GoogleError, getGoogleAccessToken } from "./google.ts";

const ADMIN_API = "https://analyticsadmin.googleapis.com/v1beta";
const DATA_API = "https://analyticsdata.googleapis.com/v1beta";

async function callGa4<T>(
  url: string,
  token: string,
  body?: unknown,
  fetchFn: typeof fetch = fetch,
): Promise<T> {
  let response: Response;
  try {
    response = await fetchFn(url, {
      method: body ? "POST" : "GET",
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
      headers: {
        authorization: `Bearer ${token}`,
        ...(body ? { "content-type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new GoogleError("network", "Google Analytics tidak bisa dihubungi. Periksa koneksi lalu coba lagi.");
  }

  if (response.ok) return await response.json() as T;
  const errBody = await response.json().catch(() => null) as { error?: { status?: string; message?: string } } | null;
  const msg = errBody?.error?.message?.toLowerCase() ?? "";
  if (response.status === 429) throw new GoogleError("quota", "Kuota Google Analytics Data API sedang habis. Coba lagi nanti.");
  if (response.status === 403 && (msg.includes("insufficient") || msg.includes("scope"))) {
    throw new GoogleError("scope", "Izin baca Google Analytics 4 belum diberikan. Klik 'Hubungkan izin GA4' di Pengaturan.");
  }
  if (response.status === 403 && msg.includes("has not been used")) {
    throw new GoogleError("api_disabled", "Google Analytics Admin/Data API belum diaktifkan di project Google Cloud Anda.");
  }
  if (response.status === 401 || response.status === 403) {
    throw new GoogleError("forbidden", "Akun Google ini tidak memiliki izin baca untuk properti GA4 tersebut.");
  }
  throw new GoogleError("api", `Google Analytics mengembalikan error ${response.status}.`);
}

export async function listGa4Properties(deps: { tokenFn?: () => Promise<string>; fetchFn?: typeof fetch } = {}): Promise<Ga4Property[]> {
  const token = await (deps.tokenFn ?? getGoogleAccessToken)();
  const data = await callGa4<{
    accountSummaries?: { displayName?: string; propertySummaries?: { property?: string; displayName?: string }[] }[];
  }>(`${ADMIN_API}/accountSummaries?pageSize=200`, token, undefined, deps.fetchFn);

  const list: Ga4Property[] = [];
  for (const account of data.accountSummaries ?? []) {
    for (const prop of account.propertySummaries ?? []) {
      if (prop.property) {
        list.push({
          propertyId: prop.property,
          displayName: prop.displayName || prop.property,
          accountName: account.displayName || "Akun GA4",
        });
      }
    }
  }
  return list;
}

export function normalizeGa4PropertyId(input: string): string | null {
  const trimmed = input.trim();
  if (/^properties\/\d+$/.test(trimmed)) return trimmed;
  if (/^\d+$/.test(trimmed)) return `properties/${trimmed}`;
  return null;
}

/**
 * Fetches observed GA4 landing-page performance (sessions, engagedSessions, engagementRate, conversions).
 * Kept strictly separate from Search Console clicks/impressions.
 */
export async function fetchGa4Report(
  propertyId: string,
  days = 28,
  now = new Date(),
  deps: { tokenFn?: () => Promise<string>; fetchFn?: typeof fetch } = {},
): Promise<Ga4Report> {
  const normalized = normalizeGa4PropertyId(propertyId);
  if (!normalized) throw new GoogleError("invalid", "ID properti GA4 tidak valid (contoh: properties/123456789).");

  const token = await (deps.tokenFn ?? getGoogleAccessToken)();
  const end = now.toISOString().slice(0, 10);
  const start = shiftDate(end, -(Math.max(1, Math.min(90, days)) - 1));

  const data = await callGa4<{
    rows?: { dimensionValues?: { value?: string }[]; metricValues?: { value?: string }[] }[];
    totals?: { metricValues?: { value?: string }[] }[];
  }>(
    `${DATA_API}/${normalized}:runReport`,
    token,
    {
      dateRanges: [{ startDate: start, endDate: end }],
      dimensions: [{ name: "landingPagePlusQueryString" }],
      metrics: [
        { name: "sessions" },
        { name: "engagedSessions" },
        { name: "engagementRate" },
        { name: "conversions" },
      ],
      metricAggregations: ["TOTAL"],
      orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
      limit: 50,
    },
    deps.fetchFn,
  );

  const landingPages: Ga4LandingRow[] = (data.rows ?? []).map((row) => ({
    pagePath: row.dimensionValues?.[0]?.value || "/",
    sessions: Number(row.metricValues?.[0]?.value ?? 0),
    engagedSessions: Number(row.metricValues?.[1]?.value ?? 0),
    engagementRate: Number(row.metricValues?.[2]?.value ?? 0),
    conversions: Number(row.metricValues?.[3]?.value ?? 0),
  }));

  const totalRow = data.totals?.[0]?.metricValues;
  const sessions = totalRow ? Number(totalRow[0]?.value ?? 0) : landingPages.reduce((s, r) => s + r.sessions, 0);
  const engagedSessions = totalRow ? Number(totalRow[1]?.value ?? 0) : landingPages.reduce((s, r) => s + r.engagedSessions, 0);
  const conversions = totalRow ? Number(totalRow[3]?.value ?? 0) : landingPages.reduce((s, r) => s + r.conversions, 0);
  const engagementRate = totalRow
    ? Number(totalRow[2]?.value ?? 0)
    : sessions > 0 ? engagedSessions / sessions : null;

  return {
    propertyId: normalized,
    source: "ga4",
    dataClass: "observed",
    start,
    end,
    syncedAt: new Date().toISOString(),
    totals: { sessions, engagedSessions, engagementRate, conversions },
    landingPages,
  };
}
