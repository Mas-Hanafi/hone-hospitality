import assert from "node:assert/strict";
import { test } from "node:test";
import {
  compareAuditRuns,
  exportAuditCsv,
  isAllowedByRobots,
  parseHtmlPage,
  parseRobotsTxt,
  parseSitemapUrls,
} from "./audit.ts";
import { assertSafeCrawlUrl, crawlOwnedSite, isPrivateOrReservedIp } from "./server/crawler.ts";

test("isPrivateOrReservedIp blocks loopback, private, link-local, metadata, and IPv6 local addresses", () => {
  for (const blocked of [
    "0.0.0.0", "10.0.0.1", "100.64.0.1", "127.0.0.1", "169.254.169.254",
    "172.16.0.1", "172.31.255.254", "192.168.1.10", "224.0.0.1",
    "::1", "::", "fc00::1", "fd12:3456::1", "fe80::1", "::ffff:127.0.0.1", "::ffff:169.254.169.254",
  ]) {
    assert.equal(isPrivateOrReservedIp(blocked), true, blocked);
  }
  for (const allowed of ["1.1.1.1", "8.8.8.8", "93.184.216.34", "2606:2800:220:1:248:1893:25c8:1946"]) {
    assert.equal(isPrivateOrReservedIp(allowed), false, allowed);
  }
});

test("assertSafeCrawlUrl blocks private DNS, external domains, IP literals, and non-http protocols", async () => {
  const publicDns = async () => [{ address: "93.184.216.34", family: 4 }];
  const privateDns = async () => [{ address: "127.0.0.1", family: 4 }];

  await assert.doesNotReject(() => assertSafeCrawlUrl("https://www.uji.id/artikel", "uji.id", publicDns));
  await assert.rejects(() => assertSafeCrawlUrl("https://uji.id/", "uji.id", privateDns), /privat\/lokal/);
  await assert.rejects(() => assertSafeCrawlUrl("https://lain.com/", "uji.id", publicDns), /di luar domain/);
  await assert.rejects(() => assertSafeCrawlUrl("http://127.0.0.1/", "uji.id", publicDns), /alamat IP/);
  await assert.rejects(() => assertSafeCrawlUrl("file:///etc/passwd", "uji.id", publicDns), /HTTP\/HTTPS/);
});

test("parseRobotsTxt and isAllowedByRobots respect Disallow, Allow precedence, Crawl-delay, and Sitemap", () => {
  const rules = parseRobotsTxt(`
User-agent: *
Disallow: /admin/
Disallow: /private
Allow: /private/public-info
Crawl-delay: 2
Sitemap: https://uji.id/sitemap.xml
`);
  assert.equal(rules.crawlDelayMs, 2000);
  assert.deepEqual(rules.sitemaps, ["https://uji.id/sitemap.xml"]);
  assert.equal(isAllowedByRobots("/", rules), true);
  assert.equal(isAllowedByRobots("/admin/settings", rules), false);
  assert.equal(isAllowedByRobots("/private/secret", rules), false);
  assert.equal(isAllowedByRobots("/private/public-info", rules), true);
});

test("parseSitemapUrls filters to owned domain only and parseHtmlPage extracts SEO signals", () => {
  const xml = `<urlset><url><loc>https://uji.id/</loc></url><url><loc>https://uji.id/blog</loc></url><url><loc>https://evil.com/x</loc></url></urlset>`;
  assert.deepEqual(parseSitemapUrls(xml, "uji.id", 10), ["https://uji.id/", "https://uji.id/blog"]);

  const html = `<!doctype html><html><head><title>Beranda Uji</title><meta name="description" content="Ringkasan beranda"><link rel="canonical" href="https://uji.id/"></head><body><h1>Selamat Datang</h1><a href="/blog">Blog</a><a href="https://luar.com">Luar</a><img src="/a.jpg" alt="Foto"><img src="/b.jpg"></body></html>`;
  const { page, discoveredLinks } = parseHtmlPage(html, "https://uji.id/", "https://uji.id/", 200, "", "uji.id");
  assert.equal(page.title, "Beranda Uji");
  assert.equal(page.metaDescription, "Ringkasan beranda");
  assert.deepEqual(page.h1, ["Selamat Datang"]);
  assert.equal(page.internalLinks, 1);
  assert.equal(page.externalLinks, 1);
  assert.equal(page.imagesTotal, 2);
  assert.equal(page.imagesMissingAlt, 1);
  assert.deepEqual(discoveredLinks, ["https://uji.id/blog"]);
});

test("crawlOwnedSite respects robots.txt, enforces maxPages, refuses example.com, and diffs runs", async () => {
  await assert.rejects(() => crawlOwnedSite({ siteId: "s-demo", domain: "example.com" }), /example\.com/);

  const responses: Record<string, { status: number; headers?: Record<string, string>; body: string }> = {
    "https://uji.id/robots.txt": {
      status: 200,
      headers: { "content-type": "text/plain" },
      body: "User-agent: *\nDisallow: /rahasia\nSitemap: https://uji.id/sitemap.xml\n",
    },
    "https://uji.id/sitemap.xml": {
      status: 200,
      headers: { "content-type": "application/xml" },
      body: "<urlset><url><loc>https://uji.id/halaman-2</loc></url><url><loc>https://uji.id/rahasia</loc></url><url><loc>https://uji.id/halaman-3</loc></url></urlset>",
    },
    "https://uji.id/": {
      status: 200,
      headers: { "content-type": "text/html" },
      body: `<html><head><title>Beranda Uji Website Resmi</title><meta name="description" content="Deskripsi singkat beranda."><link rel="canonical" href="https://uji.id/"></head><body><h1>Beranda</h1><a href="/rahasia">Rahasia</a><a href="/halaman-2">Halaman 2</a></body></html>`,
    },
    "https://uji.id/halaman-2": {
      status: 200,
      headers: { "content-type": "text/html" },
      body: `<html><head><title></title></head><body><img src="/x.png"></body></html>`,
    },
    "https://uji.id/halaman-3": {
      status: 200,
      headers: { "content-type": "text/html" },
      body: `<html><head><title>Halaman Tiga Website Resmi</title></head><body><h1>Tiga</h1></body></html>`,
    },
    "https://uji.id/rahasia": {
      status: 200,
      headers: { "content-type": "text/html" },
      body: `<html><head><title>Rahasia</title></head><body><h1>Jangan dirayapi</h1></body></html>`,
    },
  };

  const mockFetch: typeof fetch = async (input) => {
    const url = typeof input === "string" ? input : input.toString();
    const hit = responses[url];
    if (!hit) return new Response("Not Found", { status: 404, headers: { "content-type": "text/html" } });
    return new Response(hit.body, { status: hit.status, headers: hit.headers });
  };
  const publicDns = async () => [{ address: "93.184.216.34", family: 4 }];
  const noSleep = async () => undefined;

  const run1 = await crawlOwnedSite(
    { siteId: "s1", domain: "uji.id", maxPages: 2, delayMs: 0 },
    { fetchFn: mockFetch, lookupFn: publicDns, sleepFn: noSleep },
  );

  assert.equal(run1.pagesCrawled, 2); // stopped at maxPages=2
  assert.equal(run1.pages.some((p) => p.url.includes("/rahasia")), false); // respected robots.txt
  assert.equal(run1.sitemapFound, true);
  assert.equal(run1.issues.some((i) => i.code === "missing_title" && i.url.endsWith("/halaman-2")), true);
  assert.equal(run1.issues.some((i) => i.code === "missing_h1" && i.url.endsWith("/halaman-2")), true);
  assert.equal(run1.issues.some((i) => i.code === "missing_image_alt" && i.url.endsWith("/halaman-2")), true);

  // Fix halaman-2 and run again to verify run comparison + CSV export
  responses["https://uji.id/halaman-2"] = {
    status: 200,
    headers: { "content-type": "text/html" },
    body: `<html><head><title>Halaman Dua Sudah Diperbaiki</title><meta name="description" content="Deskripsi halaman dua."><link rel="canonical" href="https://uji.id/halaman-2"></head><body><h1>Halaman Dua</h1><img src="/x.png" alt="Ilustrasi"></body></html>`,
  };
  const run2 = await crawlOwnedSite(
    { siteId: "s1", domain: "uji.id", maxPages: 2, delayMs: 0 },
    { fetchFn: mockFetch, lookupFn: publicDns, sleepFn: noSleep },
  );

  const diff = compareAuditRuns(run2, run1);
  assert.equal(diff.newIssues.length, 0);
  assert.ok(diff.resolvedIssues.length >= 3);

  const csv = exportAuditCsv(run1);
  assert.match(csv.filename, /^seo-audit-uji\.id-/);
  assert.match(csv.csv, /missing_title/);
});
