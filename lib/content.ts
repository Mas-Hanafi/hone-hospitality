import {
  isSafeHttpUrl,
  normalizeTargetUrl,
  slugify,
  uid,
  type AiMeta,
  type Article,
  type ArticleVersion,
  type ContentBrief,
  type ContentOrigin,
  type Keyword,
  type Site,
} from "./workspace.ts";

const STOPWORDS = new Set([
  // Indonesian
  "di", "ke", "dari", "yang", "dan", "atau", "untuk", "dengan", "pada", "ini", "itu", "adalah", "terbaik",
  "murah", "dekat", "cara", "tips", "panduan", "rekomendasi", "daftar", "tempat", "harga", "hari", "terbaru",
  // English
  "the", "and", "for", "with", "from", "near", "best", "top", "how", "to", "in", "of", "on", "at", "a", "an", "guide", "tips",
]);

function significantTokens(term: string): string[] {
  return term
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 3 && !STOPWORDS.has(token));
}

function titleCase(text: string): string {
  return text.split(/\s+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
}

export type ClusterSuggestion = { keywordId: string; term: string; currentCluster: string; suggestedCluster: string; matchedToken: string };

/**
 * Deterministic, free-first keyword clustering for user-added terms.
 * Groups terms that share a significant root token (or matches an existing named cluster).
 * Never mutates keywords; returns proposals for human review.
 */
export function suggestKeywordClusters(keywords: Keyword[], includeCategorized = false): ClusterSuggestion[] {
  const existingClusters = new Map<string, string>();
  for (const k of keywords) {
    if (k.cluster && k.cluster !== "Uncategorized") {
      for (const token of significantTokens(k.cluster)) {
        if (!existingClusters.has(token)) existingClusters.set(token, k.cluster);
      }
    }
  }

  const tokenFreq = new Map<string, number>();
  const tokenMap = new Map<string, string[]>();
  for (const k of keywords) {
    const unique = [...new Set(significantTokens(k.term))];
    tokenMap.set(k.id, unique);
    for (const token of unique) tokenFreq.set(token, (tokenFreq.get(token) ?? 0) + 1);
  }

  const suggestions: ClusterSuggestion[] = [];
  for (const k of keywords) {
    if (!includeCategorized && k.cluster && k.cluster !== "Uncategorized") continue;
    const tokens = tokenMap.get(k.id) ?? [];
    if (!tokens.length) continue;

    // 1. Prefer matching an existing named cluster first.
    const matchedExisting = tokens.find((t) => existingClusters.has(t));
    if (matchedExisting) {
      const suggestedCluster = existingClusters.get(matchedExisting)!;
      if (suggestedCluster !== k.cluster) {
        suggestions.push({ keywordId: k.id, term: k.term, currentCluster: k.cluster, suggestedCluster, matchedToken: matchedExisting });
      }
      continue;
    }

    // 2. Otherwise pick the shared token appearing in >= 2 keywords (prefer most specific shared token).
    const shared = tokens
      .filter((t) => (tokenFreq.get(t) ?? 0) >= 2)
      .sort((a, b) => (tokenFreq.get(b) ?? 0) - (tokenFreq.get(a) ?? 0) || b.length - a.length);
    if (shared.length) {
      const suggestedCluster = titleCase(shared[0]);
      if (suggestedCluster !== k.cluster) {
        suggestions.push({ keywordId: k.id, term: k.term, currentCluster: k.cluster, suggestedCluster, matchedToken: shared[0] });
      }
    }
  }
  return suggestions;
}

export type UrlMapEntry = {
  url: string;
  keywords: Keyword[];
  articles: Article[];
  intents: Keyword["intent"][];
};

export type CannibalizationWarning = {
  type: "duplicate_url_articles" | "duplicate_keyword_articles" | "mixed_intent_url";
  target: string;
  message: string;
  items: string[];
};

export type UrlMapReport = {
  entries: UrlMapEntry[];
  unmappedKeywords: Keyword[];
  unmappedArticles: Article[];
  warnings: CannibalizationWarning[];
};

/**
 * Builds a keyword-to-URL map and flags potential cannibalization based on overlapping
 * target URLs, duplicate primary keywords across articles, or mixed intents on one URL.
 */
export function buildUrlMap(keywords: Keyword[], articles: Article[]): UrlMapReport {
  const byUrl = new Map<string, { keywords: Keyword[]; articles: Article[] }>();
  const unmappedKeywords: Keyword[] = [];
  const unmappedArticles: Article[] = [];

  for (const k of keywords) {
    const normalized = k.targetUrl ? normalizeTargetUrl(k.targetUrl) : "";
    if (!normalized) { unmappedKeywords.push(k); continue; }
    const bucket = byUrl.get(normalized) ?? { keywords: [], articles: [] };
    bucket.keywords.push(k);
    byUrl.set(normalized, bucket);
  }

  for (const a of articles) {
    const raw = a.targetUrl || (a.slug ? `/${a.slug.replace(/^\/+/, "")}` : "");
    const normalized = raw ? normalizeTargetUrl(raw) : "";
    if (!normalized) { unmappedArticles.push(a); continue; }
    const bucket = byUrl.get(normalized) ?? { keywords: [], articles: [] };
    bucket.articles.push(a);
    byUrl.set(normalized, bucket);
  }

  const warnings: CannibalizationWarning[] = [];
  const entries: UrlMapEntry[] = [...byUrl.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([url, bucket]) => {
      const intents = [...new Set(bucket.keywords.map((k) => k.intent))];
      if (bucket.articles.length > 1) {
        warnings.push({
          type: "duplicate_url_articles",
          target: url,
          message: `${bucket.articles.length} artikel menargetkan URL yang sama (${url}). Gabungkan atau bedakan URL-nya.`,
          items: bucket.articles.map((a) => a.title),
        });
      }
      if (intents.includes("Informational") && intents.includes("Transactional")) {
        warnings.push({
          type: "mixed_intent_url",
          target: url,
          message: `URL ${url} menggabungkan maksud Informasional dan Transaksional. Pastikan satu halaman memang cocok untuk keduanya.`,
          items: bucket.keywords.map((k) => k.term),
        });
      }
      return { url, keywords: bucket.keywords, articles: bucket.articles, intents };
    });

  // Check duplicate primary keywords across articles
  const byPrimaryKw = new Map<string, Article[]>();
  for (const a of articles) {
    const key = a.keyword.trim().toLowerCase();
    if (!key) continue;
    const list = byPrimaryKw.get(key) ?? [];
    list.push(a);
    byPrimaryKw.set(key, list);
  }
  for (const [, list] of byPrimaryKw) {
    if (list.length > 1) {
      warnings.push({
        type: "duplicate_keyword_articles",
        target: list[0].keyword,
        message: `${list.length} artikel memakai keyword utama yang sama ("${list[0].keyword}"). Risiko kanibalisasi pencarian.`,
        items: list.map((a) => a.title),
      });
    }
  }

  return { entries, unmappedKeywords, unmappedArticles, warnings };
}

/**
 * Deterministic, free-first content brief template. Works with zero AI API keys.
 */
export function buildTemplateBrief(input: {
  title: string;
  keyword: string;
  intent: Keyword["intent"];
  cluster: string;
  siteKeywords: Keyword[];
  siteArticles: Article[];
  currentArticleId?: string;
}): ContentBrief {
  const primary = input.keyword.trim() || input.title.trim();
  const secondaryKeywords = input.siteKeywords
    .filter((k) => k.term.trim().toLowerCase() !== primary.toLowerCase() && (input.cluster && input.cluster !== "Uncategorized" ? k.cluster === input.cluster : false))
    .slice(0, 6)
    .map((k) => k.term);

  const internalLinks = input.siteArticles
    .filter((a) => a.id !== input.currentArticleId && (a.targetUrl || a.slug))
    .slice(0, 5)
    .map((a) => `${a.title} → ${a.targetUrl || `/${a.slug}`}`);

  const outlineByIntent: Record<Keyword["intent"], string[]> = {
    Informational: [
      `H1: ${input.title || `Panduan ${primary}`}`,
      `H2: Ringkasan cepat tentang ${primary}`,
      `H2: Hal penting yang perlu diketahui sebelum mulai`,
      `H2: Langkah praktis & rekomendasi utama`,
      `H2: Pertanyaan yang sering diajukan (FAQ)`,
    ],
    Commercial: [
      `H1: ${input.title || `Perbandingan & Rekomendasi ${primary}`}`,
      `H2: Kriteria memilih ${primary} yang tepat`,
      `H2: Daftar opsi terbaik (kelebihan, kekurangan, cocok untuk siapa)`,
      `H2: Ringkasan perbandingan`,
      `H2: Tips sebelum memutuskan`,
    ],
    Transactional: [
      `H1: ${input.title || `${primary} — Informasi & Cara Pesan`}`,
      `H2: Detail penawaran, harga resmi, dan jadwal`,
      `H2: Cara pemesanan / langkah transaksi`,
      `H2: Syarat, ketentuan, dan catatan penting`,
      `H2: Pertanyaan umum (FAQ)`,
    ],
    Navigational: [
      `H1: ${input.title || `Informasi Resmi ${primary}`}`,
      `H2: Ringkasan layanan / lokasi utama`,
      `H2: Akses, kontak, dan tautan penting`,
      `H2: Informasi tambahan untuk pengunjung`,
    ],
  };

  return {
    audience: `Pembaca yang mencari "${primary}" dengan maksud ${input.intent.toLowerCase()}.`,
    searchIntent: input.intent,
    angle: "Berikan informasi praktis, terverifikasi, dan pengalaman langsung tanpa klaim berlebihan.",
    outline: outlineByIntent[input.intent],
    secondaryKeywords,
    internalLinks,
    notes: "Template lokal (tanpa AI). Lengkapi dengan data aktual, foto/bukti asli, dan sumber resmi sebelum diterbitkan.",
    origin: "template",
  };
}

/**
 * Appends an immutable version snapshot to an article. Previous versions are never modified.
 */
export function appendArticleVersion(
  article: Article,
  input: { title: string; content: string; note: string; status: Article["status"]; origin: ContentOrigin; aiMeta?: AiMeta },
): Article {
  const existing = article.versions ?? [];
  const nextNumber = existing.length ? Math.max(...existing.map((v) => v.versionNumber)) + 1 : 1;
  const now = new Date().toISOString();
  const snapshot: ArticleVersion = {
    id: uid("ver"),
    versionNumber: nextNumber,
    createdAt: now,
    note: input.note.trim() || `Versi ${nextNumber}`,
    status: input.status,
    title: input.title,
    content: input.content,
    origin: input.origin,
    ...(input.aiMeta ? { aiMeta: input.aiMeta } : {}),
  };
  return {
    ...article,
    title: input.title,
    status: input.status,
    content: input.content,
    contentOrigin: input.origin,
    ...(input.aiMeta ? { aiMeta: input.aiMeta } : {}),
    updatedAt: now,
    versions: [snapshot, ...existing],
  };
}

export function countWords(markdown: string): { words: number; minutes: number } {
  const cleaned = markdown.replace(/```[\s\S]*?```/g, " ").replace(/[#*_>`~[\]()-]/g, " ").trim();
  const words = cleaned ? cleaned.split(/\s+/).filter(Boolean).length : 0;
  return { words, minutes: words ? Math.max(1, Math.ceil(words / 200)) : 0 };
}

function yamlEscape(value: string): string {
  return JSON.stringify(value);
}

/**
 * Exports an article with YAML frontmatter, Markdown body, and verified references.
 */
export function exportArticleMarkdown(article: Article, site: Site): { filename: string; markdown: string } {
  const slug = article.slug?.trim() || slugify(article.title);
  const lines = [
    "---",
    `title: ${yamlEscape(article.title)}`,
    `slug: ${yamlEscape(slug)}`,
    `site: ${yamlEscape(site.domain)}`,
    ...(article.targetUrl ? [`target_url: ${yamlEscape(article.targetUrl)}`] : []),
    ...(article.keyword ? [`primary_keyword: ${yamlEscape(article.keyword)}`] : []),
    `status: ${yamlEscape(article.status)}`,
    `due_date: ${yamlEscape(article.dueDate)}`,
    `updated_at: ${yamlEscape(article.updatedAt)}`,
    `content_origin: ${yamlEscape(article.contentOrigin ?? "manual")}`,
    ...(article.aiMeta ? [`ai_provider: ${yamlEscape(article.aiMeta.provider)}`, `ai_model: ${yamlEscape(article.aiMeta.model)}`, `ai_prompt_version: ${yamlEscape(article.aiMeta.promptVersion)}`] : []),
    ...(article.approvedAt ? [`approved_at: ${yamlEscape(article.approvedAt)}`] : []),
    "---",
    "",
  ];

  const body = article.content?.trim()
    ? article.content.trim()
    : article.brief?.outline.length
      ? article.brief.outline.map((item) => (item.startsWith("#") ? item : `## ${item.replace(/^H[1-6]:\s*/i, "")}`)).join("\n\n")
      : `# ${article.title}`;

  lines.push(body);

  const verifiedFacts = (article.factChecks ?? []).filter((f) => f.claim.trim() && (f.verified || f.sourceUrl.trim()));
  if (verifiedFacts.length) {
    lines.push("", "---", "", "## Sumber & Catatan Verifikasi", "");
    for (const item of verifiedFacts) {
      const mark = item.verified ? "[x]" : "[ ]";
      const link = item.sourceUrl && isSafeHttpUrl(item.sourceUrl) ? ` (${item.sourceUrl})` : "";
      const note = item.note.trim() ? ` — ${item.note.trim()}` : "";
      lines.push(`- ${mark} ${item.claim.trim()}${link}${note}`);
    }
  }

  return { filename: `${slug}.md`, markdown: `${lines.join("\n")}\n` };
}
