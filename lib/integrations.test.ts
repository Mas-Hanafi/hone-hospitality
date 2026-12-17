import assert from "node:assert/strict";
import { test } from "node:test";
import { compareReferringDomains, exportBacklinksCsv, parseBacklinksCsv } from "./integrations.ts";
import { fetchBingReport, getBingStatus, listBingSites } from "./server/bing.ts";
import { fetchGa4Report, listGa4Properties, normalizeGa4PropertyId } from "./server/ga4.ts";

test("parseBacklinksCsv preserves dataClass provenance, deduplicates, rejects unsafe URLs, and tracks new/lost referring domains", () => {
  const csv1 = [
    "Source URL,Target URL,Anchor,Rel",
    "https://blog-a.id/artikel-1,/pantai-drini,Pantai Drini,dofollow",
    "https://blog-a.id/artikel-1,/pantai-drini,Duplikat,dofollow",
    "https://www.media-b.com/review,/pantai-drini,Wisata Jogja,nofollow",
    "javascript:alert(1),/pantai-drini,Bad,nofollow",
  ].join("\n");

  const snap1 = parseBacklinksCsv(csv1, {
    siteId: "s1",
    provider: "Google Search Console Links",
    dataClass: "observed",
    capturedAt: "2026-12-01T00:00:00Z",
  });
  assert.equal(snap1.snapshot.totalLinks, 2);
  assert.equal(snap1.snapshot.referringDomains, 2);
  assert.equal(snap1.skipped, 2);
  assert.equal(snap1.snapshot.dataClass, "observed");

  const csv2 = [
    "Source URL,Target URL,Anchor",
    "https://blog-a.id/artikel-1,/pantai-drini,Pantai Drini",
    "https://portal-c.id/rekomendasi,/pantai-drini,Drini Park",
  ].join("\n");
  const snap2 = parseBacklinksCsv(csv2, {
    siteId: "s1",
    provider: "Ahrefs Export",
    dataClass: "estimated",
    capturedAt: "2026-12-15T00:00:00Z",
  });
  assert.equal(snap2.snapshot.dataClass, "estimated");

  const diff = compareReferringDomains(snap2.snapshot, snap1.snapshot);
  assert.deepEqual(diff.newDomains, ["portal-c.id"]);
  assert.deepEqual(diff.lostDomains, ["media-b.com"]);
  assert.equal(diff.retainedCount, 1);

  const exported = exportBacklinksCsv(snap2.snapshot, "uji.id");
  assert.match(exported.filename, /^backlinks-uji\.id-2026-12-15\.csv$/);
  assert.match(exported.csv, /"estimated","Ahrefs Export","portal-c\.id"/);
});

test("GA4 adapter normalizes property ID, parses observed metrics, and handles quota/scope errors", async () => {
  assert.equal(normalizeGa4PropertyId("123456"), "properties/123456");
  assert.equal(normalizeGa4PropertyId("properties/987"), "properties/987");
  assert.equal(normalizeGa4PropertyId("bad-id"), null);

  const tokenFn = async () => "fake-token";
  const mockFetch: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes("accountSummaries")) {
      return new Response(JSON.stringify({
        accountSummaries: [{ displayName: "Akun Utama", propertySummaries: [{ property: "properties/12345", displayName: "Blog Uji" }] }],
      }), { status: 200 });
    }
    return new Response(JSON.stringify({
      totals: [{ metricValues: [{ value: "150" }, { value: "105" }, { value: "0.7" }, { value: "12" }] }],
      rows: [{ dimensionValues: [{ value: "/pantai-drini" }], metricValues: [{ value: "90" }, { value: "65" }, { value: "0.72" }, { value: "8" }] }],
    }), { status: 200 });
  };

  const props = await listGa4Properties({ tokenFn, fetchFn: mockFetch });
  assert.equal(props.length, 1);
  assert.equal(props[0].propertyId, "properties/12345");

  const report = await fetchGa4Report("12345", 28, new Date("2026-12-17T00:00:00Z"), { tokenFn, fetchFn: mockFetch });
  assert.equal(report.source, "ga4");
  assert.equal(report.dataClass, "observed");
  assert.equal(report.totals.sessions, 150);
  assert.equal(report.landingPages[0].pagePath, "/pantai-drini");

  const quotaFetch: typeof fetch = async () => new Response("{}", { status: 429 });
  await assert.rejects(() => fetchGa4Report("12345", 28, new Date(), { tokenFn, fetchFn: quotaFetch }), /Kuota/);
});

test("Bing Webmaster adapter parses GetUserSites, GetQueryStats, GetPageStats, and handles missing key", async () => {
  const prevKey = process.env.BING_WEBMASTER_API_KEY;
  delete process.env.BING_WEBMASTER_API_KEY;
  try {
    assert.equal(getBingStatus().configured, false);
    await assert.rejects(() => listBingSites(), /BING_WEBMASTER_API_KEY/);

    process.env.BING_WEBMASTER_API_KEY = "test-bing-key";
    assert.equal(getBingStatus().configured, true);

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("GetUserSites")) return new Response(JSON.stringify({ d: [{ Url: "https://uji.id/" }] }), { status: 200 });
      if (url.includes("GetQueryStats")) {
        return new Response(JSON.stringify({
          d: [{ Query: "pantai drini", Date: "/Date(1796083200000)/", Clicks: 14, Impressions: 200, AvgImpressionPosition: 4.5 }],
        }), { status: 200 });
      }
      return new Response(JSON.stringify({
        d: [{ Url: "https://uji.id/pantai-drini", Date: "/Date(1796083200000)/", Clicks: 14, Impressions: 200, AvgImpressionPosition: 4.5 }],
      }), { status: 200 });
    };

    const sites = await listBingSites(mockFetch);
    assert.deepEqual(sites, ["https://uji.id/"]);

    const report = await fetchBingReport("https://uji.id/", mockFetch);
    assert.equal(report.source, "bing_webmaster");
    assert.equal(report.dataClass, "observed");
    assert.equal(report.totals.clicks, 14);
    assert.equal(report.queries[0].key, "pantai drini");
    assert.equal(report.pages[0].key, "https://uji.id/pantai-drini");
  } finally {
    if (prevKey === undefined) delete process.env.BING_WEBMASTER_API_KEY;
    else process.env.BING_WEBMASTER_API_KEY = prevKey;
  }
});
