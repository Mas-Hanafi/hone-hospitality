import assert from "node:assert/strict";
import { test } from "node:test";
import {
  appendArticleVersion,
  buildTemplateBrief,
  buildUrlMap,
  countWords,
  exportArticleMarkdown,
  suggestKeywordClusters,
} from "./content.ts";
import { parseInline, parseMarkdown } from "./markdown.ts";
import { getAiStatus } from "./server/ai.ts";
import {
  createSeed,
  importKeywords,
  isSafeHttpUrl,
  normalizeTargetUrl,
  parseWorkspace,
  slugify,
  type Article,
  type Keyword,
} from "./workspace.ts";

test("normalizeTargetUrl accepts relative paths and http(s) URLs, rejects unsafe ones", () => {
  assert.equal(normalizeTargetUrl(""), "");
  assert.equal(normalizeTargetUrl("/pantai-indrayanti/"), "/pantai-indrayanti");
  assert.equal(normalizeTargetUrl("https://contoh.id/blog/wisata?page=2"), "/blog/wisata?page=2");
  assert.equal(normalizeTargetUrl("//evil.com/phish"), null);
  assert.equal(normalizeTargetUrl("javascript:alert(1)"), null);
  assert.equal(normalizeTargetUrl("/path with space"), null);
});

test("isSafeHttpUrl allows empty or http(s) only, and slugify produces clean slugs", () => {
  assert.equal(isSafeHttpUrl(""), true);
  assert.equal(isSafeHttpUrl("https://bps.go.id/data"), true);
  assert.equal(isSafeHttpUrl("javascript:alert(1)"), false);
  assert.equal(slugify("Panduan Wisata Pantai Gunungkidul 2026!"), "panduan-wisata-pantai-gunungkidul-2026");
});

test("CSV import preserves optional Target URL column", () => {
  const seed = createSeed();
  const csv = "Keyword,Intent,Cluster,Priority,Target URL\npantai drini,Informational,Pantai,High,/wisata/pantai-drini\n";
  const { data, added } = importKeywords(seed, seed.activeSiteId, csv);
  assert.equal(added, 1);
  assert.equal(data.keywords[0].targetUrl, "/wisata/pantai-drini");
});

test("suggestKeywordClusters groups uncategorized terms by existing cluster or shared root token", () => {
  const now = new Date().toISOString();
  const keywords: Keyword[] = [
    { id: "1", siteId: "s1", term: "wisata pantai indrayanti", intent: "Informational", cluster: "Pantai Gunungkidul", priority: "High", createdAt: now },
    { id: "2", siteId: "s1", term: "rute ke pantai drini", intent: "Informational", cluster: "Uncategorized", priority: "Medium", createdAt: now },
    { id: "3", siteId: "s1", term: "penginapan murah wonosari", intent: "Commercial", cluster: "Uncategorized", priority: "Medium", createdAt: now },
    { id: "4", siteId: "s1", term: "villa wonosari keluarga", intent: "Commercial", cluster: "Uncategorized", priority: "Low", createdAt: now },
  ];
  const suggestions = suggestKeywordClusters(keywords);
  assert.equal(suggestions.length, 3);
  assert.equal(suggestions.find((s) => s.keywordId === "2")?.suggestedCluster, "Pantai Gunungkidul");
  assert.equal(suggestions.find((s) => s.keywordId === "3")?.suggestedCluster, "Wonosari");
  assert.equal(suggestions.find((s) => s.keywordId === "4")?.suggestedCluster, "Wonosari");
});

test("buildUrlMap maps keywords/articles and detects cannibalization warnings", () => {
  const now = new Date().toISOString();
  const keywords: Keyword[] = [
    { id: "k1", siteId: "s1", term: "panduan pantai drini", intent: "Informational", cluster: "Pantai", priority: "High", targetUrl: "/pantai-drini", createdAt: now },
    { id: "k2", siteId: "s1", term: "tiket pantai drini", intent: "Transactional", cluster: "Pantai", priority: "High", targetUrl: "/pantai-drini", createdAt: now },
    { id: "k3", siteId: "s1", term: "kuliner wonosari", intent: "Informational", cluster: "Kuliner", priority: "Low", createdAt: now },
  ];
  const articles: Article[] = [
    { id: "a1", siteId: "s1", title: "Panduan Pantai Drini", keyword: "pantai drini", targetUrl: "/pantai-drini", status: "Draft", dueDate: "2026-12-20", updatedAt: now },
    { id: "a2", siteId: "s1", title: "Review Pantai Drini", keyword: "pantai drini", targetUrl: "/pantai-drini", status: "Idea", dueDate: "2026-12-22", updatedAt: now },
  ];
  const map = buildUrlMap(keywords, articles);
  assert.equal(map.entries.length, 1);
  assert.equal(map.unmappedKeywords.length, 1);
  assert.equal(map.warnings.some((w) => w.type === "duplicate_url_articles"), true);
  assert.equal(map.warnings.some((w) => w.type === "duplicate_keyword_articles"), true);
  assert.equal(map.warnings.some((w) => w.type === "mixed_intent_url"), true);
});

test("buildTemplateBrief works offline without AI and populates related keywords and links", () => {
  const seed = createSeed();
  const siteKeywords: Keyword[] = [
    ...seed.keywords,
    { id: "kw-extra", siteId: seed.activeSiteId, term: "pantai gunungkidul sepi", intent: "Informational", cluster: "Wisata Gunungkidul", priority: "Medium", createdAt: seed.sites[0].createdAt },
  ];
  const siteArticles: Article[] = [
    { ...seed.articles[0], targetUrl: "/panduan-pantai-gunungkidul" },
    { ...seed.articles[1], targetUrl: "/hotel-dekat-indrayanti" },
  ];
  const brief = buildTemplateBrief({
    title: "Panduan Wisata Pantai di Gunungkidul",
    keyword: "wisata pantai Gunungkidul",
    intent: "Informational",
    cluster: "Wisata Gunungkidul",
    siteKeywords,
    siteArticles,
    currentArticleId: seed.articles[0].id,
  });
  assert.equal(brief.origin, "template");
  assert.ok(brief.outline.length >= 4);
  assert.deepEqual(brief.secondaryKeywords, ["pantai gunungkidul sepi"]);
  assert.equal(brief.internalLinks.length, 1);
});

test("appendArticleVersion creates immutable version history and survives parseWorkspace roundtrip", () => {
  const seed = createSeed();
  const v1 = appendArticleVersion(seed.articles[0], {
    title: "Judul v1",
    content: "# Judul v1\n\nParagraf pertama.",
    note: "Draf awal",
    status: "Draft",
    origin: "manual",
  });
  const v2 = appendArticleVersion(v1, {
    title: "Judul v2",
    content: "# Judul v2\n\nParagraf pertama dan kedua.",
    note: "Revisi editor",
    status: "Review",
    origin: "manual",
  });
  assert.equal(v2.versions?.length, 2);
  assert.equal(v2.versions?.[0].versionNumber, 2);
  assert.equal(v2.versions?.[1].versionNumber, 1);
  assert.equal(v2.versions?.[1].content, "# Judul v1\n\nParagraf pertama.");

  const nextWorkspace = { ...seed, articles: [v2, ...seed.articles.slice(1)] };
  const parsed = parseWorkspace(JSON.stringify(nextWorkspace));
  assert.ok(parsed);
  assert.equal(parsed.articles[0].versions?.length, 2);

  // Reject malformed version number
  const broken = { ...seed, articles: [{ ...v2, versions: [{ ...v2.versions![0], versionNumber: 0 }] }] };
  assert.equal(parseWorkspace(JSON.stringify(broken)), null);
});

test("exportArticleMarkdown produces YAML frontmatter, body, and verified references", () => {
  const seed = createSeed();
  const article: Article = {
    ...seed.articles[0],
    slug: "panduan-pantai-gunungkidul",
    targetUrl: "/panduan-pantai-gunungkidul",
    content: "# Panduan Pantai\n\nIsi artikel singkat.",
    contentOrigin: "ai_suggestion",
    aiMeta: { provider: "gemini", model: "gemini-2.5-flash", promptVersion: "brief-v1", generatedAt: seed.sites[0].createdAt },
    approvedAt: seed.sites[0].createdAt,
    factChecks: [{ id: "f1", claim: "Tiket masuk resmi", sourceUrl: "https://gunungkidulkab.go.id", verified: true, note: "Cek Desember 2026" }],
  };
  const { filename, markdown } = exportArticleMarkdown(article, seed.sites[0]);
  assert.equal(filename, "panduan-pantai-gunungkidul.md");
  assert.match(markdown, /^---\n/);
  assert.match(markdown, /content_origin: "ai_suggestion"/);
  assert.match(markdown, /approved_at:/);
  assert.match(markdown, /## Sumber & Catatan Verifikasi/);
  assert.match(markdown, /- \[x\] Tiket masuk resmi \(https:\/\/gunungkidulkab\.go\.id\)/);
  assert.equal(countWords(article.content!).words, 5);
});

test("parseMarkdown and parseInline safely parse markdown without allowing javascript: links", () => {
  const blocks = parseMarkdown("# Judul\n\nParagraf dengan **tebal** dan [aman](https://contoh.id) serta [bahaya](javascript:alert(1)).\n\n- Item satu\n- Item dua");
  assert.equal(blocks[0].type, "heading");
  assert.equal(blocks[1].type, "paragraph");
  assert.equal(blocks[2].type, "ul");
  const inline = parseInline("[klik](javascript:alert(1)) dan [ok](/halaman)");
  assert.equal(inline.some((t) => t.type === "link" && t.href.startsWith("javascript:")), false);
  assert.equal(inline.some((t) => t.type === "link" && t.href === "/halaman"), true);
});

test("getAiStatus reflects unconfigured state cleanly when API keys are absent", () => {
  const prevGemini = process.env.GEMINI_API_KEY;
  const prevOpenAi = process.env.OPENAI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  try {
    assert.deepEqual(getAiStatus(), { configured: false, provider: null, model: null });
  } finally {
    if (prevGemini !== undefined) process.env.GEMINI_API_KEY = prevGemini;
    if (prevOpenAi !== undefined) process.env.OPENAI_API_KEY = prevOpenAi;
  }
});
