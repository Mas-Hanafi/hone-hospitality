import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import {
  analyzeAuditRun,
  isAllowedByRobots,
  isSameSiteHost,
  parseHtmlPage,
  parseRobotsTxt,
  parseSitemapUrls,
  type AuditPage,
  type AuditRun,
  type RobotsRules,
} from "../audit.ts";
import { DEMO_DOMAIN, normalizeDomain, normalizeTargetUrl, uid } from "../workspace.ts";
import { GoogleError } from "./google.ts";

const USER_AGENT = "HOneSEODashboard/0.3 (+read-only-owner-audit)";
const MAX_REDIRECTS = 3;
const MAX_HTML_BYTES = 1_000_000;
const REQUEST_TIMEOUT_MS = 10_000;

export type LookupAddress = { address: string; family: number };
export type CrawlerDeps = {
  fetchFn?: typeof fetch;
  lookupFn?: (hostname: string) => Promise<LookupAddress[]>;
  sleepFn?: (ms: number) => Promise<void>;
};

const defaultLookup = (hostname: string) => lookup(hostname, { all: true });
const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true; // 0.0.0.0/8, 10.0.0.0/8, loopback
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a === 169 && b === 254) return true; // link-local & cloud metadata 169.254.0.0/16
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking 198.18.0.0/15
  if (a >= 224) return true; // multicast & reserved 224.0.0.0/4+
  return false;
}

/** Returns true if an IPv4 or IPv6 address is private, loopback, link-local, multicast, or reserved. */
export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, "").split("%")[0];
  const version = isIP(ip);
  if (version === 4) return isPrivateIpv4(ip);
  if (version !== 6) return true;

  if (ip === "::" || ip === "::1") return true;
  // IPv4-mapped IPv6 (::ffff:127.0.0.1 or ::ffff:7f00:1)
  if (ip.startsWith("::ffff:")) {
    const rest = ip.slice(7);
    if (isIP(rest) === 4) return isPrivateIpv4(rest);
    const hexParts = rest.split(":");
    if (hexParts.length === 2) {
      const hi = parseInt(hexParts[0], 16);
      const lo = parseInt(hexParts[1], 16);
      if (Number.isFinite(hi) && Number.isFinite(lo)) {
        return isPrivateIpv4(`${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`);
      }
    }
    return true;
  }

  const firstHextet = parseInt(ip.split(":")[0] || "0", 16);
  if (!Number.isFinite(firstHextet)) return true;
  if ((firstHextet & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((firstHextet & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((firstHextet & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  if (firstHextet === 0x0100) return true; // discard-only
  return false;
}

/**
 * Validates that a URL is public http(s), stays on the owned domain, and resolves only to public IPs.
 */
export async function assertSafeCrawlUrl(
  rawUrl: string,
  ownedDomain: string,
  lookupFn: (hostname: string) => Promise<LookupAddress[]> = defaultLookup,
): Promise<URL> {
  let parsed: URL;
  try { parsed = new URL(rawUrl); }
  catch { throw new GoogleError("invalid", `URL tidak valid: ${rawUrl}`); }

  if (!/^https?:$/.test(parsed.protocol)) {
    throw new GoogleError("forbidden", "Crawler hanya mengizinkan protokol HTTP/HTTPS.");
  }
  if (parsed.username || parsed.password) {
    throw new GoogleError("forbidden", "URL dengan kredensial ditolak.");
  }
  if (isIP(parsed.hostname) !== 0) {
    throw new GoogleError("forbidden", "Crawler tidak mengizinkan alamat IP langsung.");
  }
  if (!isSameSiteHost(parsed.hostname, ownedDomain)) {
    throw new GoogleError("forbidden", `URL ${parsed.hostname} di luar domain milik Anda (${ownedDomain}).`);
  }

  let addresses: LookupAddress[];
  try { addresses = await lookupFn(parsed.hostname); }
  catch { throw new GoogleError("upstream", `Domain ${parsed.hostname} tidak dapat di-resolve lewat DNS.`); }

  if (!addresses.length || addresses.some((entry) => isPrivateOrReservedIp(entry.address))) {
    throw new GoogleError("forbidden", `Akses ke alamat IP privat/lokal untuk ${parsed.hostname} diblokir demi keamanan.`);
  }
  return parsed;
}

async function readLimitedText(response: Response, maxBytes: number): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return (await response.text()).slice(0, maxBytes);
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const remaining = maxBytes - total;
      if (remaining <= 0) break;
      chunks.push(value.byteLength > remaining ? value.subarray(0, remaining) : value);
      total += value.byteLength;
      if (total >= maxBytes) break;
    }
  } finally {
    reader.cancel().catch(() => undefined);
  }
  const combined = new Uint8Array(Math.min(total, maxBytes));
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(combined);
}

/** Fetches a URL with manual redirect validation and SSRF checks on every hop. */
async function safeFetch(
  initialUrl: string,
  ownedDomain: string,
  deps: Required<CrawlerDeps>,
): Promise<{ response: Response; finalUrl: string }> {
  let currentUrl = initialUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const validated = await assertSafeCrawlUrl(currentUrl, ownedDomain, deps.lookupFn);
    const response = await deps.fetchFn(validated.toString(), {
      method: "GET",
      redirect: "manual",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: {
        "user-agent": USER_AGENT,
        accept: "text/html,application/xhtml+xml,application/xml,text/plain;q=0.8,*/*;q=0.5",
      },
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) return { response, finalUrl: validated.toString() };
      if (hop === MAX_REDIRECTS) throw new GoogleError("upstream", `Terlalu banyak redirect (> ${MAX_REDIRECTS}) pada ${initialUrl}.`);
      currentUrl = new URL(location, validated).toString();
      continue;
    }
    return { response, finalUrl: validated.toString() };
  }
  throw new GoogleError("upstream", `Redirect gagal diselesaikan untuk ${initialUrl}.`);
}

function normalizeQueueUrl(rawUrl: string): string {
  const parsed = new URL(rawUrl);
  parsed.hash = "";
  const pathname = parsed.pathname.replace(/\/+$/, "") || "/";
  return `${parsed.origin}${pathname}${parsed.search}`;
}

export async function crawlOwnedSite(
  input: { siteId: string; domain: string; maxPages?: number; startPath?: string; delayMs?: number },
  overrides: CrawlerDeps = {},
): Promise<AuditRun> {
  const cleanDomain = normalizeDomain(input.domain);
  if (!cleanDomain || cleanDomain === DEMO_DOMAIN) {
    throw new GoogleError("invalid", "Audit teknis hanya dapat dijalankan pada domain milik Anda (bukan example.com).");
  }

  const maxPages = Math.max(1, Math.min(25, Math.floor(input.maxPages ?? 10)));
  const baseDelay = Math.max(0, Math.min(3000, Math.floor(input.delayMs ?? 500)));
  const cleanPath = input.startPath ? normalizeTargetUrl(input.startPath) : "/";
  if (cleanPath === null) throw new GoogleError("invalid", "Path awal tidak valid. Gunakan path seperti / atau /blog.");

  const deps: Required<CrawlerDeps> = {
    fetchFn: overrides.fetchFn ?? fetch,
    lookupFn: overrides.lookupFn ?? defaultLookup,
    sleepFn: overrides.sleepFn ?? defaultSleep,
  };

  const startedAt = new Date().toISOString();
  const origin = `https://${cleanDomain}`;

  // 1. Check robots.txt first
  let robotsRules: RobotsRules = { allow: [], disallow: [], crawlDelayMs: null, sitemaps: [] };
  let robotsStatus = "tidak ditemukan (404)";
  try {
    const { response } = await safeFetch(`${origin}/robots.txt`, cleanDomain, deps);
    if (response.ok) {
      const text = await readLimitedText(response, 200_000);
      robotsRules = parseRobotsTxt(text, USER_AGENT);
      robotsStatus = `HTTP ${response.status} (${robotsRules.disallow.length} aturan disallow)`;
    } else {
      robotsStatus = `HTTP ${response.status}`;
    }
  } catch (error) {
    if (error instanceof GoogleError && error.code === "forbidden") throw error;
    robotsStatus = `error: ${error instanceof Error ? error.message : String(error)}`;
  }

  const effectiveDelay = Math.max(baseDelay, robotsRules.crawlDelayMs ?? 0);

  // 2. Check sitemap (from robots.txt or default /sitemap.xml)
  const sitemapCandidates = [
    ...robotsRules.sitemaps.filter((url) => {
      try { return isSameSiteHost(new URL(url).hostname, cleanDomain); } catch { return false; }
    }),
    `${origin}/sitemap.xml`,
  ];
  let sitemapFound = false;
  let sitemapUrl: string | null = null;
  let sitemapUrls: string[] = [];

  for (const candidate of [...new Set(sitemapCandidates)]) {
    try {
      const { response, finalUrl } = await safeFetch(candidate, cleanDomain, deps);
      if (response.ok) {
        const xml = await readLimitedText(response, MAX_HTML_BYTES);
        if (/<urlset|<sitemapindex/i.test(xml)) {
          sitemapFound = true;
          sitemapUrl = finalUrl;
          sitemapUrls = parseSitemapUrls(xml, cleanDomain, maxPages * 2);
          break;
        }
      }
    } catch { /* try next candidate */ }
  }

  // 3. Sequential BFS crawl up to maxPages, respecting robots.txt and rate limit
  const startUrl = `${origin}${cleanPath || "/"}`;
  const queue: string[] = [startUrl, ...sitemapUrls];
  const visited = new Set<string>();
  const pages: AuditPage[] = [];

  while (queue.length > 0 && pages.length < maxPages) {
    const nextUrl = queue.shift()!;
    let normalized: string;
    let pathname: string;
    try {
      normalized = normalizeQueueUrl(nextUrl);
      pathname = new URL(normalized).pathname;
    } catch { continue; }

    if (visited.has(normalized)) continue;
    if (!isAllowedByRobots(pathname, robotsRules)) continue;
    visited.add(normalized);

    if (pages.length > 0 && effectiveDelay > 0) {
      await deps.sleepFn(effectiveDelay);
    }

    try {
      const { response, finalUrl } = await safeFetch(normalized, cleanDomain, deps);
      const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
      const xRobotsTag = response.headers.get("x-robots-tag") ?? "";

      if (contentType && !contentType.includes("text/html") && !contentType.includes("application/xhtml+xml")) {
        pages.push({
          url: normalized,
          finalUrl,
          status: response.status,
          title: "",
          metaDescription: "",
          h1: [],
          h2Count: 0,
          canonical: "",
          metaRobots: "",
          xRobotsTag,
          internalLinks: 0,
          externalLinks: 0,
          imagesTotal: 0,
          imagesMissingAlt: 0,
          fetchError: response.ok ? `Bukan halaman HTML (${contentType.split(";")[0]})` : undefined,
        });
        continue;
      }

      const html = await readLimitedText(response, MAX_HTML_BYTES);
      const { page, discoveredLinks } = parseHtmlPage(html, normalized, finalUrl, response.status, xRobotsTag, cleanDomain);
      pages.push(page);

      if (response.ok) {
        for (const link of discoveredLinks) {
          const normLink = normalizeQueueUrl(link);
          if (!visited.has(normLink) && queue.length < maxPages * 4) queue.push(normLink);
        }
      }
    } catch (error) {
      if (error instanceof GoogleError && error.code === "forbidden" && pages.length === 0) throw error;
      pages.push({
        url: normalized,
        finalUrl: normalized,
        status: null,
        title: "",
        metaDescription: "",
        h1: [],
        h2Count: 0,
        canonical: "",
        metaRobots: "",
        xRobotsTag: "",
        internalLinks: 0,
        externalLinks: 0,
        imagesTotal: 0,
        imagesMissingAlt: 0,
        fetchError: error instanceof Error ? error.message : String(error),
      });
    }
  }

  const finishedAt = new Date().toISOString();
  const issues = analyzeAuditRun(pages, robotsStatus, sitemapFound, cleanDomain);

  return {
    id: uid("audit"),
    siteId: input.siteId,
    domain: cleanDomain,
    startedAt,
    finishedAt,
    maxPages,
    delayMs: effectiveDelay,
    pagesCrawled: pages.length,
    robotsChecked: true,
    robotsStatus,
    sitemapFound,
    sitemapUrl,
    sitemapUrlsCount: sitemapUrls.length,
    pages,
    issues,
  };
}
