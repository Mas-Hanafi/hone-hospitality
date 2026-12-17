import { isSameSiteHost, type AuditRun } from "./audit.ts";
import { compareReferringDomains, type BacklinkSnapshot } from "./integrations.ts";
import { ctr, type Report } from "./search-console.ts";
import { isSafeHttpUrl, localDate, uid, type Article, type Keyword, type Site } from "./workspace.ts";

export type AiPrompt = {
  id: string;
  siteId: string;
  prompt: string;
  topic: string;
  intent: Keyword["intent"];
  createdAt: string;
};

export type AiVisibilitySnapshot = {
  id: string;
  siteId: string;
  promptId: string;
  promptText: string;
  provider: string;
  model: string;
  testedAt: string;
  location: string;
  answerExcerpt: string;
  citedUrls: string[];
  mentionedBrand: boolean;
  citedOwnedDomain: boolean;
  captureMode: "manual" | "api_sample";
};

export type SeoTaskStatus = "proposed" | "active" | "done" | "dismissed";
export type SeoTaskSource = "gsc" | "audit" | "content" | "backlinks" | "ai_visibility" | "manual";

export type SeoTask = {
  id: string;
  siteId: string;
  title: string;
  detail: string;
  priority: Keyword["priority"];
  status: SeoTaskStatus;
  source: SeoTaskSource;
  evidence: string;
  evidenceRef?: string;
  createdAt: string;
  updatedAt: string;
};

export type VisibilitySummary = {
  sampleSize: number;
  promptCount: number;
  mentionCount: number;
  citationCount: number;
  mentionRate: number | null;
  citationRate: number | null;
  byProvider: { provider: string; tests: number; mentions: number; citations: number }[];
};

export type WeeklySourceSummary = {
  source: SeoTaskSource;
  label: string;
  period: string;
  headline: string;
  detail: string;
  available: boolean;
};

export type WeeklyReview = {
  generatedAt: string;
  siteDomain: string;
  sources: WeeklySourceSummary[];
  proposals: Omit<SeoTask, "id" | "createdAt" | "updatedAt">[];
};

/** Checks whether any cited URL belongs to the owned domain. */
export function detectCitationOnDomain(citedUrls: string[], ownedDomain: string): boolean {
  return citedUrls.some((raw) => {
    if (!isSafeHttpUrl(raw)) return false;
    try { return isSameSiteHost(new URL(raw).hostname, ownedDomain); }
    catch { return false; }
  });
}

/** Parses newline-separated cited URLs, keeping only valid http(s) URLs. */
export function parseCitedUrls(raw: string): string[] {
  const seen = new Set<string>();
  const urls: string[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || !isSafeHttpUrl(trimmed)) continue;
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      urls.push(trimmed);
    }
  }
  return urls;
}

/**
 * Computes mention & citation rates strictly over the user's fixed prompt sample.
 * Always presented as sampled test results, never universal share of voice.
 */
export function computeVisibilitySummary(prompts: AiPrompt[], snapshots: AiVisibilitySnapshot[]): VisibilitySummary {
  const sampleSize = snapshots.length;
  const mentionCount = snapshots.filter((s) => s.mentionedBrand).length;
  const citationCount = snapshots.filter((s) => s.citedOwnedDomain).length;

  const byProviderMap = new Map<string, { tests: number; mentions: number; citations: number }>();
  for (const s of snapshots) {
    const key = s.provider.trim() || "Lainnya";
    const row = byProviderMap.get(key) ?? { tests: 0, mentions: 0, citations: 0 };
    row.tests++;
    if (s.mentionedBrand) row.mentions++;
    if (s.citedOwnedDomain) row.citations++;
    byProviderMap.set(key, row);
  }

  return {
    sampleSize,
    promptCount: prompts.length,
    mentionCount,
    citationCount,
    mentionRate: sampleSize > 0 ? mentionCount / sampleSize : null,
    citationRate: sampleSize > 0 ? citationCount / sampleSize : null,
    byProvider: [...byProviderMap.entries()]
      .map(([provider, v]) => ({ provider, ...v }))
      .sort((a, b) => b.tests - a.tests || a.provider.localeCompare(b.provider)),
  };
}

/**
 * Generates an evidence-grounded weekly review summary and task proposals (`status: "proposed"`).
 * Proposals always require human review before becoming active tasks.
 */
export function generateWeeklyReview(input: {
  site: Site;
  gscReport: Report | null;
  latestAudit: AuditRun | null;
  backlinkSnapshots: BacklinkSnapshot[];
  visibilityPrompts: AiPrompt[];
  visibilitySnapshots: AiVisibilitySnapshot[];
  articles: Article[];
  keywords: Keyword[];
  now?: Date;
}): WeeklyReview {
  const now = input.now ?? new Date();
  const today = localDate(now);
  const sources: WeeklySourceSummary[] = [];
  const proposals: Omit<SeoTask, "id" | "createdAt" | "updatedAt">[] = [];

  // 1. Google Search Console (observed)
  if (input.gscReport) {
    const r = input.gscReport;
    const rate = ctr(r.totals);
    sources.push({
      source: "gsc",
      label: "Google Search Console (Observed)",
      period: `${r.start} – ${r.end}`,
      headline: `${r.totals.clicks.toLocaleString("id-ID")} klik · ${r.totals.impressions.toLocaleString("id-ID")} tayangan`,
      detail: `CTR rata-rata ${rate !== null ? `${(rate * 100).toFixed(2)}%` : "–"} · disinkronkan ${r.syncedAt.slice(0, 10)}`,
      available: true,
    });

    // Propose CTR improvement for top impression query with low CTR (< 2%) and >= 100 impressions
    const lowCtrQuery = r.queries.find((q) => q.impressions >= 100 && (ctr(q) ?? 0) < 0.02);
    if (lowCtrQuery) {
      proposals.push({
        siteId: input.site.id,
        title: `Perbaiki title/meta untuk kueri "${lowCtrQuery.key}"`,
        detail: "Kueri ini mendapat banyak tayangan tetapi CTR masih di bawah 2%. Evaluasi judul dan meta description halaman terkait.",
        priority: "High",
        status: "proposed",
        source: "gsc",
        evidence: `GSC (${r.start}–${r.end}): ${lowCtrQuery.clicks} klik dari ${lowCtrQuery.impressions} tayangan (CTR ${((ctr(lowCtrQuery) ?? 0) * 100).toFixed(2)}%, posisi ${lowCtrQuery.position?.toFixed(1) ?? "–"}).`,
        evidenceRef: "#overview",
      });
    }
  } else {
    sources.push({
      source: "gsc",
      label: "Google Search Console",
      period: "Belum disinkronkan",
      headline: "Belum ada data",
      detail: "Hubungkan properti di Pengaturan untuk memasukkan metrik GSC ke ringkasan mingguan.",
      available: false,
    });
  }

  // 2. Technical SEO Audit
  if (input.latestAudit) {
    const a = input.latestAudit;
    const high = a.issues.filter((i) => i.severity === "high");
    sources.push({
      source: "audit",
      label: "Audit Teknis (Read-only)",
      period: a.finishedAt.slice(0, 10),
      headline: `${a.pagesCrawled} halaman · ${high.length} prioritas tinggi`,
      detail: `Total ${a.issues.length} temuan · robots.txt: ${a.robotsStatus}`,
      available: true,
    });
    if (high.length > 0) {
      const sample = high[0];
      proposals.push({
        siteId: input.site.id,
        title: `Perbaiki ${high.length} masalah teknis prioritas tinggi`,
        detail: `Mulai dari "${sample.title}" pada ${sample.url}. ${sample.recommendation}`,
        priority: "High",
        status: "proposed",
        source: "audit",
        evidence: `Audit ${a.finishedAt.slice(0, 10)}: ${sample.evidence}`,
        evidenceRef: "#audit",
      });
    }
  } else {
    sources.push({
      source: "audit",
      label: "Audit Teknis",
      period: "Belum dijalankan",
      headline: "Belum ada audit",
      detail: "Jalankan crawler read-only di halaman Audit untuk melihat temuan teknis.",
      available: false,
    });
  }

  // 3. Content & Editorial workflow
  const late = input.articles.filter((a) => a.status !== "Published" && a.dueDate < today);
  const inReview = input.articles.filter((a) => a.status === "Review");
  const unapprovedAi = input.articles.filter((a) => (a.contentOrigin === "ai_suggestion" || a.brief?.origin === "ai_suggestion") && !a.approvedAt);
  sources.push({
    source: "content",
    label: "Editorial & Konten",
    period: today,
    headline: `${input.articles.length} artikel · ${late.length} terlambat · ${inReview.length} review`,
    detail: `${input.keywords.length} keyword terdaftar${unapprovedAi.length ? ` · ${unapprovedAi.length} draf AI belum disetujui` : ""}`,
    available: true,
  });
  if (late.length > 0) {
    proposals.push({
      siteId: input.site.id,
      title: `Tinjau ${late.length} artikel yang lewat tenggat`,
      detail: `Artikel terlambat termasuk "${late[0].title}" (target ${late[0].dueDate}). Selesaikan draf atau jadwalkan ulang.`,
      priority: "High",
      status: "proposed",
      source: "content",
      evidence: `Kalender editorial per ${today}: ${late.map((a) => `${a.title} (${a.dueDate})`).slice(0, 3).join(", ")}.`,
      evidenceRef: "#calendar",
    });
  }
  if (unapprovedAi.length > 0) {
    proposals.push({
      siteId: input.site.id,
      title: `Review & setujui ${unapprovedAi.length} konten berbantuan AI`,
      detail: "Konten dengan saran AI harus diperiksa faktanya dan disetujui editor sebelum diterbitkan.",
      priority: "Medium",
      status: "proposed",
      source: "content",
      evidence: `Content Studio: ${unapprovedAi.map((a) => a.title).slice(0, 3).join(", ")}.`,
      evidenceRef: "#content",
    });
  }

  // 4. Backlinks
  const latestBl = input.backlinkSnapshots[0] ?? null;
  const prevBl = input.backlinkSnapshots[1] ?? null;
  if (latestBl) {
    const diff = prevBl ? compareReferringDomains(latestBl, prevBl) : null;
    sources.push({
      source: "backlinks",
      label: `Backlink (${latestBl.dataClass})`,
      period: latestBl.capturedAt.slice(0, 10),
      headline: `${latestBl.referringDomains} domain perujuk · ${latestBl.totalLinks} tautan`,
      detail: diff ? `Perubahan: +${diff.newDomains.length} baru, -${diff.lostDomains.length} hilang (${latestBl.provider})` : `Sumber: ${latestBl.provider}`,
      available: true,
    });
    if (diff && diff.lostDomains.length > 0) {
      proposals.push({
        siteId: input.site.id,
        title: `Periksa ${diff.lostDomains.length} domain perujuk yang hilang`,
        detail: "Cek apakah halaman target di website Anda berubah URL/404 sehingga tautan eksternal terputus.",
        priority: "Medium",
        status: "proposed",
        source: "backlinks",
        evidence: `Snapshot ${latestBl.capturedAt.slice(0, 10)} (${latestBl.provider}, ${latestBl.dataClass}): hilang dari ${diff.lostDomains.slice(0, 5).join(", ")}.`,
        evidenceRef: "#integrations",
      });
    }
  } else {
    sources.push({
      source: "backlinks",
      label: "Backlink",
      period: "Belum ada snapshot",
      headline: "Belum diimpor",
      detail: "Impor CSV backlink di Data & Link untuk melacak domain perujuk baru/hilang.",
      available: false,
    });
  }

  // 5. AI Visibility (sampled tests only)
  const vis = computeVisibilitySummary(input.visibilityPrompts, input.visibilitySnapshots);
  if (vis.sampleSize > 0) {
    sources.push({
      source: "ai_visibility",
      label: "AI Visibility (Uji Sampel)",
      period: `${vis.sampleSize} sampel uji`,
      headline: `Sebutan ${Math.round((vis.mentionRate ?? 0) * 100)}% · Sitasi ${Math.round((vis.citationRate ?? 0) * 100)}%`,
      detail: `Berdasarkan ${vis.sampleSize} uji sampel dari ${vis.promptCount} prompt tetap (bukan share of voice universal).`,
      available: true,
    });
    const uncited = input.visibilitySnapshots.filter((s) => !s.citedOwnedDomain);
    if (uncited.length > 0 && (vis.citationRate ?? 0) < 0.5) {
      proposals.push({
        siteId: input.site.id,
        title: `Perkuat konten rujukan untuk prompt "${uncited[0].promptText.slice(0, 60)}"`,
        detail: "Dalam uji sampel terbaru, domain Anda belum disitasi. Tambahkan data asli, struktur ringkas, dan bukti konkret pada halaman terkait.",
        priority: "Low",
        status: "proposed",
        source: "ai_visibility",
        evidence: `Uji sampel AI (${uncited[0].provider}/${uncited[0].model}, ${uncited[0].testedAt.slice(0, 10)}, lokasi ${uncited[0].location}): ${vis.citationCount}/${vis.sampleSize} sampel mensitasi domain Anda.`,
        evidenceRef: "#weekly",
      });
    }
  } else {
    sources.push({
      source: "ai_visibility",
      label: "AI Visibility (Uji Sampel)",
      period: "Belum ada uji",
      headline: `${vis.promptCount} prompt tersimpan`,
      detail: "Catat hasil uji sampel manual untuk melacak penyebutan merek & sitasi URL.",
      available: false,
    });
  }

  return {
    generatedAt: now.toISOString(),
    siteDomain: input.site.domain,
    sources,
    proposals,
  };
}

export function createTaskRecord(
  input: Omit<SeoTask, "id" | "createdAt" | "updatedAt">,
  now = new Date().toISOString(),
): SeoTask {
  return { ...input, id: uid("task"), createdAt: now, updatedAt: now };
}
