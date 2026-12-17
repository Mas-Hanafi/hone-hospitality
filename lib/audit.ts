export type AuditSeverity = "high" | "medium" | "low";

export type AuditIssue = {
  url: string;
  code: string;
  severity: AuditSeverity;
  title: string;
  evidence: string;
  recommendation: string;
};

export type AuditPage = {
  url: string;
  finalUrl: string;
  status: number | null;
  title: string;
  metaDescription: string;
  h1: string[];
  h2Count: number;
  canonical: string;
  metaRobots: string;
  xRobotsTag: string;
  internalLinks: number;
  externalLinks: number;
  imagesTotal: number;
  imagesMissingAlt: number;
  fetchError?: string;
};

export type AuditRun = {
  id: string;
  siteId: string;
  domain: string;
  startedAt: string;
  finishedAt: string;
  maxPages: number;
  delayMs: number;
  pagesCrawled: number;
  robotsChecked: boolean;
  robotsStatus: string;
  sitemapFound: boolean;
  sitemapUrl: string | null;
  sitemapUrlsCount: number;
  pages: AuditPage[];
  issues: AuditIssue[];
};

export type AuditComparison = {
  previousRunId: string;
  previousFinishedAt: string;
  newIssues: AuditIssue[];
  resolvedIssues: AuditIssue[];
  persistedCount: number;
  pagesDelta: number;
};

export type RobotsRules = {
  allow: string[];
  disallow: string[];
  crawlDelayMs: number | null;
  sitemaps: string[];
};

/** Parses robots.txt for wildcard `*` or matching bot user-agent. */
export function parseRobotsTxt(text: string, agent = "HOneSEODashboard"): RobotsRules {
  const allow: string[] = [];
  const disallow: string[] = [];
  const sitemaps: string[] = [];
  let crawlDelayMs: number | null = null;
  let active = false;
  let sawRuleInGroup = false;
  const agentLower = agent.toLowerCase();

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();

    if (key === "sitemap") {
      if (value && /^https?:\/\//i.test(value)) sitemaps.push(value);
      continue;
    }
    if (key === "user-agent") {
      if (sawRuleInGroup) { active = false; sawRuleInGroup = false; }
      const ua = value.toLowerCase();
      if (ua === "*" || agentLower.includes(ua)) active = true;
      continue;
    }
    if (!active) continue;
    sawRuleInGroup = true;
    if (key === "disallow" && value) disallow.push(value);
    else if (key === "allow" && value) allow.push(value);
    else if (key === "crawl-delay") {
      const seconds = Number(value);
      if (Number.isFinite(seconds) && seconds > 0) crawlDelayMs = Math.min(Math.round(seconds * 1000), 3000);
    }
  }

  return { allow, disallow, crawlDelayMs, sitemaps: [...new Set(sitemaps)] };
}

function robotsRuleMatches(pathname: string, rule: string): boolean {
  if (!rule) return false;
  const escaped = rule.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  const anchoredEnd = escaped.endsWith("\\$");
  const pattern = anchoredEnd ? `^${escaped.slice(0, -2)}$` : `^${escaped}`;
  try { return new RegExp(pattern).test(pathname); } catch { return pathname.startsWith(rule); }
}

/** Evaluates robots.txt Allow/Disallow using longest-prefix precedence. */
export function isAllowedByRobots(pathname: string, rules: RobotsRules): boolean {
  let bestAllow = -1;
  let bestDisallow = -1;
  for (const rule of rules.allow) {
    if (robotsRuleMatches(pathname, rule)) bestAllow = Math.max(bestAllow, rule.length);
  }
  for (const rule of rules.disallow) {
    if (robotsRuleMatches(pathname, rule)) bestDisallow = Math.max(bestDisallow, rule.length);
  }
  if (bestDisallow < 0) return true;
  return bestAllow >= bestDisallow;
}

export function isSameSiteHost(host: string, ownedDomain: string): boolean {
  const a = host.toLowerCase().replace(/^www\./, "");
  const b = ownedDomain.toLowerCase().replace(/^www\./, "");
  return a === b;
}

/** Extracts `<loc>` URLs belonging to the owned domain from a sitemap XML document. */
export function parseSitemapUrls(xml: string, ownedDomain: string, maxUrls = 50): string[] {
  const urls: string[] = [];
  const seen = new Set<string>();
  const locRegex = /<loc>\s*([^<\s]+)\s*<\/loc>/gi;
  for (const match of xml.matchAll(locRegex)) {
    const raw = decodeEntities(match[1].trim());
    try {
      const parsed = new URL(raw);
      if (!/^https?:$/.test(parsed.protocol)) continue;
      if (!isSameSiteHost(parsed.hostname, ownedDomain)) continue;
      parsed.hash = "";
      const clean = parsed.toString();
      if (!seen.has(clean)) {
        seen.add(clean);
        urls.push(clean);
        if (urls.length >= maxUrls) break;
      }
    } catch { /* skip invalid loc */ }
  }
  return urls;
}

function decodeEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ");
}

function stripTags(html: string): string {
  return decodeEntities(html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
}

function readAttr(tag: string, name: string): string | null {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i");
  const m = tag.match(re);
  if (!m) return null;
  return decodeEntities((m[1] ?? m[2] ?? m[3] ?? "").trim());
}

/**
 * Parses SEO signals and same-site internal links from raw HTML without executing scripts.
 */
export function parseHtmlPage(
  html: string,
  pageUrl: string,
  finalUrl: string,
  status: number,
  xRobotsTag: string,
  ownedDomain: string,
): { page: AuditPage; discoveredLinks: string[] } {
  const withoutScripts = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "").replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "");

  const titleMatch = withoutScripts.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? stripTags(titleMatch[1]) : "";

  let metaDescription = "";
  let metaRobots = "";
  for (const match of withoutScripts.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = match[0];
    const name = readAttr(tag, "name")?.toLowerCase();
    const content = readAttr(tag, "content") ?? "";
    if (name === "description" && !metaDescription) metaDescription = content;
    if (name === "robots" && !metaRobots) metaRobots = content;
  }

  let canonical = "";
  for (const match of withoutScripts.matchAll(/<link\b[^>]*>/gi)) {
    const tag = match[0];
    const rel = readAttr(tag, "rel")?.toLowerCase() ?? "";
    if (rel.split(/\s+/).includes("canonical")) {
      canonical = readAttr(tag, "href") ?? "";
      break;
    }
  }

  const h1: string[] = [];
  for (const match of withoutScripts.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)) {
    const text = stripTags(match[1]);
    if (text) h1.push(text);
  }
  const h2Count = [...withoutScripts.matchAll(/<h2\b[^>]*>/gi)].length;

  let internalLinks = 0;
  let externalLinks = 0;
  const discovered: string[] = [];
  const seenLinks = new Set<string>();

  for (const match of withoutScripts.matchAll(/<a\b[^>]*>/gi)) {
    const href = readAttr(match[0], "href");
    if (!href || href.startsWith("#") || /^(mailto:|tel:|javascript:)/i.test(href)) continue;
    try {
      const resolved = new URL(href, finalUrl);
      if (!/^https?:$/.test(resolved.protocol)) continue;
      resolved.hash = "";
      if (isSameSiteHost(resolved.hostname, ownedDomain)) {
        internalLinks++;
        // Skip binary assets during crawl discovery
        if (!/\.(jpg|jpeg|png|gif|webp|svg|pdf|zip|mp4|mp3|css|js|ico|woff2?)$/i.test(resolved.pathname)) {
          const clean = resolved.toString();
          if (!seenLinks.has(clean)) {
            seenLinks.add(clean);
            discovered.push(clean);
          }
        }
      } else {
        externalLinks++;
      }
    } catch { /* ignore malformed href */ }
  }

  let imagesTotal = 0;
  let imagesMissingAlt = 0;
  for (const match of withoutScripts.matchAll(/<img\b[^>]*>/gi)) {
    imagesTotal++;
    const alt = readAttr(match[0], "alt");
    if (alt === null || alt.trim() === "") imagesMissingAlt++;
  }

  return {
    page: {
      url: pageUrl,
      finalUrl,
      status,
      title,
      metaDescription,
      h1,
      h2Count,
      canonical,
      metaRobots,
      xRobotsTag,
      internalLinks,
      externalLinks,
      imagesTotal,
      imagesMissingAlt,
    },
    discoveredLinks: discovered,
  };
}

function normalizeUrlForCompare(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.hash = "";
    const pathname = parsed.pathname.replace(/\/+$/, "") || "/";
    return `${parsed.origin.toLowerCase()}${pathname}${parsed.search}`;
  } catch {
    return url.trim().toLowerCase();
  }
}

/** Generates evidence-backed technical SEO issues from crawled pages and site signals. */
export function analyzeAuditRun(pages: AuditPage[], robotsStatus: string, sitemapFound: boolean, domain: string): AuditIssue[] {
  const issues: AuditIssue[] = [];
  const titleMap = new Map<string, string[]>();

  if (robotsStatus.startsWith("error")) {
    issues.push({
      url: `https://${domain}/robots.txt`,
      code: "robots_unreachable",
      severity: "low",
      title: "robots.txt tidak dapat diakses",
      evidence: robotsStatus,
      recommendation: "Pastikan /robots.txt mengembalikan HTTP 200 (atau 404 bersih jika memang tidak dipakai).",
    });
  }

  if (!sitemapFound) {
    issues.push({
      url: `https://${domain}/sitemap.xml`,
      code: "missing_sitemap",
      severity: "low",
      title: "Sitemap XML tidak ditemukan",
      evidence: "Tidak ada Sitemap di robots.txt maupun /sitemap.xml yang mengembalikan XML valid.",
      recommendation: "Sediakan /sitemap.xml dan cantumkan directive Sitemap: di robots.txt agar perayapan lebih efisien.",
    });
  }

  for (const page of pages) {
    if (page.fetchError || page.status === null) {
      issues.push({
        url: page.url,
        code: "fetch_error",
        severity: "high",
        title: "Halaman gagal diambil",
        evidence: page.fetchError ?? "Tidak ada respons HTTP.",
        recommendation: "Periksa ketersediaan server, sertifikat SSL, atau blokir firewall pada URL ini.",
      });
      continue;
    }

    if (page.status >= 400) {
      issues.push({
        url: page.url,
        code: "http_error",
        severity: "high",
        title: `Status HTTP ${page.status}`,
        evidence: `Server mengembalikan HTTP ${page.status} untuk ${page.url}.`,
        recommendation: page.status >= 500
          ? "Perbaiki error server pada halaman ini."
          : "Perbaiki tautan internal yang mengarah ke halaman ini atau pasang redirect 301 ke halaman relevan.",
      });
      continue;
    }

    if (normalizeUrlForCompare(page.url) !== normalizeUrlForCompare(page.finalUrl)) {
      issues.push({
        url: page.url,
        code: "redirected",
        severity: "low",
        title: "URL dialihkan (redirect)",
        evidence: `${page.url} → ${page.finalUrl}`,
        recommendation: "Perbarui tautan internal agar langsung menunjuk ke URL tujuan akhir.",
      });
    }

    const robotsCombined = `${page.metaRobots} ${page.xRobotsTag}`.toLowerCase();
    if (robotsCombined.includes("noindex")) {
      issues.push({
        url: page.finalUrl,
        code: "noindex_directive",
        severity: "high",
        title: "Halaman memakai directive noindex",
        evidence: `meta robots="${page.metaRobots || "-"}", X-Robots-Tag="${page.xRobotsTag || "-"}"`,
        recommendation: "Hapus noindex jika halaman ini memang ingin muncul di hasil pencarian Google.",
      });
    }

    if (!page.title) {
      issues.push({
        url: page.finalUrl,
        code: "missing_title",
        severity: "high",
        title: "Tag <title> kosong atau tidak ada",
        evidence: "Tidak ditemukan teks di dalam elemen <title>.",
        recommendation: "Tambahkan judul unik dan deskriptif (sekitar 30–60 karakter).",
      });
    } else {
      if (page.title.length > 65) {
        issues.push({
          url: page.finalUrl,
          code: "title_too_long",
          severity: "medium",
          title: "Judul halaman terlalu panjang",
          evidence: `${page.title.length} karakter: "${page.title.slice(0, 80)}"`,
          recommendation: "Ringkas <title> ke sekitar 50–60 karakter agar tidak terpotong di hasil pencarian.",
        });
      } else if (page.title.length < 15) {
        issues.push({
          url: page.finalUrl,
          code: "title_too_short",
          severity: "low",
          title: "Judul halaman terlalu pendek",
          evidence: `${page.title.length} karakter: "${page.title}"`,
          recommendation: "Perjelas <title> agar menggambarkan topik utama halaman.",
        });
      }
      const key = page.title.trim().toLowerCase();
      const list = titleMap.get(key) ?? [];
      list.push(page.finalUrl);
      titleMap.set(key, list);
    }

    if (!page.metaDescription) {
      issues.push({
        url: page.finalUrl,
        code: "missing_meta_description",
        severity: "medium",
        title: "Meta description tidak ada",
        evidence: "Tidak ditemukan <meta name=\"description\">.",
        recommendation: "Tambahkan ringkasan unik 120–155 karakter untuk membantu CTR di hasil pencarian.",
      });
    } else if (page.metaDescription.length > 165) {
      issues.push({
        url: page.finalUrl,
        code: "meta_description_too_long",
        severity: "low",
        title: "Meta description terlalu panjang",
        evidence: `${page.metaDescription.length} karakter.`,
        recommendation: "Ringkas meta description ke 120–155 karakter.",
      });
    }

    if (page.h1.length === 0) {
      issues.push({
        url: page.finalUrl,
        code: "missing_h1",
        severity: "high",
        title: "Heading H1 tidak ditemukan",
        evidence: "0 elemen <h1> berisi teks pada halaman ini.",
        recommendation: "Tambahkan satu heading <h1> utama yang mencerminkan topik halaman.",
      });
    } else if (page.h1.length > 1) {
      issues.push({
        url: page.finalUrl,
        code: "multiple_h1",
        severity: "medium",
        title: "Terdapat lebih dari satu H1",
        evidence: `${page.h1.length} elemen <h1>: ${page.h1.slice(0, 3).join(" | ")}`,
        recommendation: "Gunakan satu <h1> utama dan ubah sub-bagian menjadi <h2>/<h3>.",
      });
    }

    if (!page.canonical) {
      issues.push({
        url: page.finalUrl,
        code: "missing_canonical",
        severity: "low",
        title: "Tag canonical tidak ada",
        evidence: "Tidak ditemukan <link rel=\"canonical\">.",
        recommendation: "Tambahkan self-referencing canonical agar Google tahu URL utama halaman ini.",
      });
    } else {
      try {
        const resolvedCanonical = new URL(page.canonical, page.finalUrl).toString();
        if (normalizeUrlForCompare(resolvedCanonical) !== normalizeUrlForCompare(page.finalUrl)) {
          issues.push({
            url: page.finalUrl,
            code: "canonical_mismatch",
            severity: "medium",
            title: "Canonical menunjuk ke URL berbeda",
            evidence: `Canonical: ${resolvedCanonical} (halaman: ${page.finalUrl})`,
            recommendation: "Pastikan canonical yang berbeda memang disengaja (mis. halaman parameter/duplikat).",
          });
        }
      } catch {
        issues.push({
          url: page.finalUrl,
          code: "invalid_canonical",
          severity: "medium",
          title: "Format URL canonical tidak valid",
          evidence: `href="${page.canonical}"`,
          recommendation: "Gunakan URL absolut https:// yang valid di atribut href canonical.",
        });
      }
    }

    if (page.imagesMissingAlt > 0) {
      issues.push({
        url: page.finalUrl,
        code: "missing_image_alt",
        severity: "medium",
        title: "Gambar tanpa atribut alt",
        evidence: `${page.imagesMissingAlt} dari ${page.imagesTotal} gambar tidak memiliki teks alt.`,
        recommendation: "Isi teks alt yang deskriptif untuk gambar informatif (bantu aksesibilitas dan pencarian gambar).",
      });
    }
  }

  for (const [, urls] of titleMap) {
    if (urls.length > 1) {
      for (const url of urls) {
        issues.push({
          url,
          code: "duplicate_title",
          severity: "medium",
          title: "Judul <title> duplikat dengan halaman lain",
          evidence: `Dipakai bersama oleh ${urls.length} halaman: ${urls.slice(0, 3).join(", ")}`,
          recommendation: "Buat <title> yang unik untuk setiap halaman agar tidak saling bersaing.",
        });
      }
    }
  }

  const order: Record<AuditSeverity, number> = { high: 0, medium: 1, low: 2 };
  return issues.sort((a, b) => order[a.severity] - order[b.severity] || a.url.localeCompare(b.url));
}

function issueKey(issue: AuditIssue): string {
  return `${normalizeUrlForCompare(issue.url)}|${issue.code}`;
}

/** Compares the current audit run against a previous run to show new and resolved issues. */
export function compareAuditRuns(current: AuditRun, previous: AuditRun): AuditComparison {
  const prevKeys = new Map(previous.issues.map((i) => [issueKey(i), i]));
  const currKeys = new Map(current.issues.map((i) => [issueKey(i), i]));

  const newIssues = current.issues.filter((i) => !prevKeys.has(issueKey(i)));
  const resolvedIssues = previous.issues.filter((i) => !currKeys.has(issueKey(i)));
  const persistedCount = current.issues.length - newIssues.length;

  return {
    previousRunId: previous.id,
    previousFinishedAt: previous.finishedAt,
    newIssues,
    resolvedIssues,
    persistedCount,
    pagesDelta: current.pagesCrawled - previous.pagesCrawled,
  };
}

function csvCell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

/** Exports audit issues as a UTF-8 CSV file. */
export function exportAuditCsv(run: AuditRun): { filename: string; csv: string } {
  const header = ["Severity", "Code", "URL", "Title", "Evidence", "Recommendation"];
  const rows = run.issues.map((i) => [i.severity, i.code, i.url, i.title, i.evidence, i.recommendation].map(csvCell).join(","));
  return {
    filename: `seo-audit-${run.domain}-${run.finishedAt.slice(0, 10)}.csv`,
    csv: `\uFEFF${[header.join(","), ...rows].join("\n")}\n`,
  };
}
