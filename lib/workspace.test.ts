import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays, createSeed, hasKeyword, importKeywords, isCalendarDate, normalizeDomain, parseWorkspace, removeSite, type AppData } from "./workspace.ts";

const twoSites = (): AppData => {
  const seed = createSeed();
  return { ...seed, sites: [...seed.sites, { id: "s2", name: "Dua", domain: "dua.id", createdAt: seed.sites[0].createdAt }], activeSiteId: "s2" };
};

test("exported backup restores to identical data", () => {
  const data = twoSites();
  assert.deepEqual(parseWorkspace(JSON.stringify(data)), data);
});

test("malformed workspaces are rejected instead of crashing the app", () => {
  const seed = createSeed();
  for (const raw of ["", "not json", "{}", "null", "[]", JSON.stringify({ ...seed, sites: [] }), JSON.stringify({ ...seed, keywords: [null] })]) {
    assert.equal(parseWorkspace(raw), null, raw.slice(0, 40));
  }
  const articles = [{ ...seed.articles[0], dueDate: "2026-02-31" }];
  assert.equal(parseWorkspace(JSON.stringify({ ...seed, articles })), null);
  assert.equal(parseWorkspace(JSON.stringify({ ...seed, articles: [{ ...seed.articles[0], status: "Live" }] })), null);
});

test("v0.1.0 records without siteId move to the active site", () => {
  const data = twoSites();
  const old = JSON.stringify(data, (key, value) => key === "siteId" ? undefined : value);
  const parsed = parseWorkspace(old);
  assert.ok(parsed);
  assert.ok([...parsed.keywords, ...parsed.articles].every((item) => item.siteId === "s2"));
});

test("unknown active site falls back to the first site", () => {
  assert.equal(parseWorkspace(JSON.stringify({ ...createSeed(), activeSiteId: "gone" }))?.activeSiteId, "site-demo");
});

test("removing a site removes only its own records, and never the last site", () => {
  const { data } = importKeywords(twoSites(), "s2", "pantai sepanjang");
  const left = removeSite(data, "site-demo");
  assert.deepEqual(left.keywords.map((k) => k.term), ["pantai sepanjang"]);
  assert.equal(left.articles.length, 0);
  assert.equal(removeSite(data, "s2").activeSiteId, "site-demo");
  assert.equal(removeSite(left, "s2"), left);
});

test("keyword duplicates are checked per site", () => {
  const data = twoSites();
  assert.equal(hasKeyword(data, "site-demo", " WISATA pantai gunungkidul "), true);
  assert.equal(hasKeyword(data, "site-demo", "wisata pantai Gunungkidul", "kw-1"), false);
  assert.equal(hasKeyword(data, "s2", "wisata pantai Gunungkidul"), false);
});

test("CSV import maps headers, quotes and semicolons, and skips duplicates", () => {
  const csv = '﻿Priority;Keyword;Cluster\r\nhigh;"pantai; indrayanti ""baru""";Pantai\r\nlow;Pantai; \r\n;pantai;\r\n;;x\r\n';
  const { data, added, skipped } = importKeywords(twoSites(), "s2", csv);
  assert.deepEqual([added, skipped], [2, 2]);
  const [first, second] = data.keywords;
  assert.deepEqual([first.term, first.cluster, first.priority, first.siteId], ['pantai; indrayanti "baru"', "Pantai", "High", "s2"]);
  assert.deepEqual([second.term, second.cluster, second.priority], ["Pantai", "Uncategorized", "Low"]);
});

test("CSV import reads a Search Console export without treating clicks as intent", () => {
  const { data, added } = importKeywords(twoSites(), "s2", "Top queries,Clicks,Impressions,CTR,Position\npantai indrayanti,12,300,4%,8.1\n");
  assert.equal(added, 1);
  assert.deepEqual([data.keywords[0].term, data.keywords[0].cluster], ["pantai indrayanti", "Uncategorized"]);
});

test("domains are reduced to a hostname", () => {
  assert.equal(normalizeDomain(" https://Infocontoh.id/blog/?a=1 "), "infocontoh.id");
  assert.equal(normalizeDomain("www.contoh.co.id"), "www.contoh.co.id");
  for (const bad of ["", "localhost", "127.0.0.1", "dua kata", "javascript://contoh.id", "a..b"]) assert.equal(normalizeDomain(bad), null, bad);
});

test("dates use the local calendar day", () => {
  assert.equal(addDays(0, new Date(2026, 11, 12, 1, 30)), "2026-12-12");
  assert.equal(addDays(20, new Date(2026, 11, 12, 23, 59)), "2027-01-01");
  assert.equal(isCalendarDate("2026-02-29"), false);
  assert.equal(isCalendarDate("2028-02-29"), true);
});

test("the chosen Search Console property survives a backup, and a malformed one is refused", () => {
  const seed = createSeed();
  const linked = { ...seed, sites: [{ ...seed.sites[0], gscProperty: "sc-domain:uji.id" }] };
  assert.equal(parseWorkspace(JSON.stringify(linked))?.sites[0].gscProperty, "sc-domain:uji.id");
  assert.equal(parseWorkspace(JSON.stringify({ ...seed, sites: [{ ...seed.sites[0], gscProperty: 5 }] })), null);
});
