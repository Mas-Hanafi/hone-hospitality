import assert from "node:assert/strict";
import { test } from "node:test";
import type { AuditRun } from "./audit.ts";
import { parseBacklinksCsv } from "./integrations.ts";
import {
  computeVisibilitySummary,
  detectCitationOnDomain,
  generateWeeklyReview,
  parseCitedUrls,
  type AiPrompt,
  type AiVisibilitySnapshot,
} from "./visibility.ts";
import { createSeed } from "./workspace.ts";

test("parseCitedUrls filters unsafe URLs and detectCitationOnDomain matches owned host including www", () => {
  const urls = parseCitedUrls("https://www.uji.id/panduan\njavascript:alert(1)\nhttps://lain.com/ref\nhttps://www.uji.id/panduan");
  assert.deepEqual(urls, ["https://www.uji.id/panduan", "https://lain.com/ref"]);
  assert.equal(detectCitationOnDomain(urls, "uji.id"), true);
  assert.equal(detectCitationOnDomain(["https://lain.com/ref"], "uji.id"), false);
});

test("computeVisibilitySummary calculates sampled mention and citation rates accurately", () => {
  const prompts: AiPrompt[] = [
    { id: "p1", siteId: "s1", prompt: "wisata pantai gunungkidul", topic: "Pantai", intent: "Informational", createdAt: "2026-12-01T00:00:00Z" },
  ];
  const snapshots: AiVisibilitySnapshot[] = [
    {
      id: "v1", siteId: "s1", promptId: "p1", promptText: prompts[0].prompt,
      provider: "ChatGPT", model: "GPT-4o", testedAt: "2026-12-10T00:00:00Z", location: "Indonesia",
      answerExcerpt: "Pantai Drini di uji.id...", citedUrls: ["https://uji.id/pantai-drini"],
      mentionedBrand: true, citedOwnedDomain: true, captureMode: "manual",
    },
    {
      id: "v2", siteId: "s1", promptId: "p1", promptText: prompts[0].prompt,
      provider: "Perplexity", model: "Sonar", testedAt: "2026-12-11T00:00:00Z", location: "Indonesia",
      answerExcerpt: "Rekomendasi pantai...", citedUrls: ["https://lain.com/pantai"],
      mentionedBrand: false, citedOwnedDomain: false, captureMode: "manual",
    },
  ];
  const summary = computeVisibilitySummary(prompts, snapshots);
  assert.equal(summary.sampleSize, 2);
  assert.equal(summary.mentionRate, 0.5);
  assert.equal(summary.citationRate, 0.5);
  assert.equal(summary.byProvider.length, 2);
});

test("generateWeeklyReview links proposals to real source evidence and keeps all proposals in proposed status", () => {
  const seed = createSeed();
  const site = { ...seed.sites[0], id: "s1", domain: "uji.id" };
  const audit: AuditRun = {
    id: "a1", siteId: "s1", domain: "uji.id", startedAt: "2026-12-15T00:00:00Z", finishedAt: "2026-12-15T00:01:00Z",
    maxPages: 10, delayMs: 500, pagesCrawled: 3, robotsChecked: true, robotsStatus: "HTTP 200",
    sitemapFound: true, sitemapUrl: "https://uji.id/sitemap.xml", sitemapUrlsCount: 3,
    pages: [],
    issues: [{ url: "https://uji.id/x", code: "missing_title", severity: "high", title: "Tag <title> kosong", evidence: "Kosong", recommendation: "Isi title" }],
  };
  const blOld = parseBacklinksCsv("Source URL,Target URL\nhttps://a.id/1,/\nhttps://hilang.id/2,/", { siteId: "s1", provider: "GSC", dataClass: "observed", capturedAt: "2026-12-01T00:00:00Z" }).snapshot;
  const blNew = parseBacklinksCsv("Source URL,Target URL\nhttps://a.id/1,/", { siteId: "s1", provider: "GSC", dataClass: "observed", capturedAt: "2026-12-15T00:00:00Z" }).snapshot;

  const review = generateWeeklyReview({
    site,
    gscReport: {
      syncedAt: "2026-12-15T00:00:00Z", start: "2026-11-18", end: "2026-12-15",
      totals: { clicks: 10, impressions: 1000, position: 8.2 },
      previous: null,
      daily: [],
      queries: [{ key: "pantai drini", clicks: 2, impressions: 400, position: 6.5, previousClicks: null }],
      pages: [],
    },
    latestAudit: audit,
    backlinkSnapshots: [blNew, blOld],
    visibilityPrompts: [],
    visibilitySnapshots: [],
    articles: [{ ...seed.articles[0], siteId: "s1", dueDate: "2026-12-01", status: "Draft" }],
    keywords: [],
    now: new Date("2026-12-17T00:00:00Z"),
  });

  assert.equal(review.sources.length, 5);
  assert.ok(review.proposals.length >= 4);
  assert.ok(review.proposals.every((p) => p.status === "proposed" && p.evidence.length > 0));
  assert.equal(review.proposals.some((p) => p.source === "gsc"), true);
  assert.equal(review.proposals.some((p) => p.source === "audit"), true);
  assert.equal(review.proposals.some((p) => p.source === "content"), true);
  assert.equal(review.proposals.some((p) => p.source === "backlinks"), true);
});
