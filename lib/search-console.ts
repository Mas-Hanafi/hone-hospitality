// Shared by the server (sync, storage) and the browser (display). Dates are Search Console dates: Pacific Time.

export const PERIODS = [7, 28, 90] as const;
export type Period = (typeof PERIODS)[number];

/** `position` is null when there were no impressions, because an average does not exist then. */
export type Metrics = { clicks: number; impressions: number; position: number | null };
export type DailyRow = Metrics & { date: string };
export type BreakdownRow = Metrics & { key: string; previousClicks: number | null };
export type Report = {
  syncedAt: string;
  start: string;
  end: string;
  totals: Metrics;
  /** Null when the property has no data reaching back over the whole previous period. */
  previous: Metrics | null;
  daily: DailyRow[];
  queries: BreakdownRow[];
  pages: BreakdownRow[];
};
/** Outcomes of the Google sign-in redirect, which can only carry a code back to the page. */
export const CONNECT_MESSAGES: Record<string, string> = {
  connected: "Google account connected. Select a property and sync.",
  denied: "Google sign-in was cancelled.",
  state: "Google sign-in session expired. Please try connecting again.",
  not_owner: "That Google account is not the owner of this dashboard. Sign in with the owner's account.",
  no_owner: "OWNER_EMAIL is not configured on the server.",
  login: "Your session expired. Please sign in again.",
  scope: "Required Google read-only permission was not granted. Please try connecting again.",
  exchange: "Google rejected the sign-in request. Check Client ID and Client Secret on the server.",
  not_configured: "Google credentials are not configured on the server.",
  origin: "Open the dashboard from its primary address and try again.",
  network: "Could not reach Google. Check your internet connection and try again.",
};

export type Property = { siteUrl: string; permissionLevel: string };

export function shiftDate(date: string, days: number) {
  const shifted = new Date(`${date}T00:00:00Z`);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}
export function pacificToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** The period ending on `end`, and the equally long one right before it. */
export function periodRange(end: string, days: number) {
  const start = shiftDate(end, 1 - days);
  return { start, end, previousStart: shiftDate(start, -days), previousEnd: shiftDate(start, -1) };
}

/** Position is averaged by impressions; a plain mean of daily positions would overweight quiet days. */
export function sumMetrics(rows: Metrics[]): Metrics {
  const clicks = rows.reduce((sum, r) => sum + r.clicks, 0);
  const impressions = rows.reduce((sum, r) => sum + r.impressions, 0);
  const weighted = rows.reduce((sum, r) => sum + (r.position ?? 0) * r.impressions, 0);
  return { clicks, impressions, position: impressions ? weighted / impressions : null };
}
export function ctr({ clicks, impressions }: Metrics) { return impressions ? clicks / impressions : null; }

/** Search Console leaves out days without data, so the gaps inside the range are days with zero impressions. */
export function fillDays(rows: DailyRow[], start: string, end: string): DailyRow[] {
  const byDate = new Map(rows.map((r) => [r.date, r]));
  const filled: DailyRow[] = [];
  for (let date = start; date <= end; date = shiftDate(date, 1)) filled.push(byDate.get(date) ?? { date, clicks: 0, impressions: 0, position: null });
  return filled;
}

/** Whether a Search Console property covers the given domain. `www.` is ignored on both sides. */
export function propertyMatches(siteUrl: string, domain: string) {
  const bare = (host: string) => host.replace(/^www\./, "");
  if (siteUrl.startsWith("sc-domain:")) {
    const root = siteUrl.slice("sc-domain:".length);
    return domain === root || domain.endsWith(`.${root}`);
  }
  try { return bare(new URL(siteUrl).hostname) === bare(domain); } catch { return false; }
}

/** Made-up numbers for the demo website only. Never call this for a real domain. */
export function demoReport(days: Period, today = pacificToday()): Report {
  const { start, end, previousStart, previousEnd } = periodRange(shiftDate(today, -3), days);
  const range = (from: string, to: string, base: number, position: number) => fillDays([], from, to).map(({ date }, i): DailyRow => {
    const impressions = Math.round(base + i * 400 / days + 180 * Math.sin(i * 0.9));
    return { date, clicks: Math.round(impressions * 0.058), impressions, position };
  });
  const daily = range(start, end, 260, 12.6);
  const row = (key: string, clicks: number, impressions: number, position: number): BreakdownRow => ({ key, clicks, impressions, position, previousClicks: null });
  return {
    syncedAt: `${end}T00:00:00Z`, start, end, daily,
    totals: sumMetrics(daily),
    previous: sumMetrics(range(previousStart, previousEnd, 220, 14.4)),
    queries: [row("coastal travel guide", 41, 612, 6.2), row("best family beach hotels", 27, 394, 8.1), row("weekend road trip itinerary", 15, 221, 9.4)],
    pages: [row("https://example.com/coastal-travel-guide", 52, 810, 7.3), row("https://example.com/family-beach-hotels", 30, 442, 8.8), row("https://example.com/weekend-itinerary", 17, 260, 9.9)],
  };
}
