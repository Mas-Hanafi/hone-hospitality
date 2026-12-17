import type { ContentBrief, Keyword } from "../workspace.ts";

export const CONTENT_BRIEF_PROMPT_VERSION = "brief-v1";
export const DRAFT_ASSIST_PROMPT_VERSION = "draft-v1";

export type BriefPromptInput = {
  siteDomain: string;
  title: string;
  keyword: string;
  intent: Keyword["intent"];
  cluster: string;
  secondaryKeywords: string[];
  existingUrls: string[];
};

export type DraftPromptInput = {
  siteDomain: string;
  title: string;
  keyword: string;
  brief: ContentBrief;
};

/**
 * Versioned system & user prompt for generating an editable Content Brief.
 * Strict guardrails: no invented SEO metrics, no fabricated sources, human review required.
 */
export function buildBriefPrompt(input: BriefPromptInput): { system: string; user: string; promptVersion: string } {
  const system = [
    "Anda adalah asisten riset konten SEO untuk penulis manusia.",
    "Aturan wajib:",
    "1. JANGAN mengarang volume pencarian, keyword difficulty, peringkat Google, atau statistik yang tidak ada di input.",
    "2. JANGAN mengarang kutipan, harga, jam buka, atau fakta spesifik. Jika butuh data aktual, tulis tanda [PERLU VERIFIKASI].",
    "3. Output Anda adalah DRAF SARAN AI untuk direview dan diedit manusia.",
    "4. Balas HANYA dengan JSON valid tanpa markdown fence, sesuai skema:",
    '{"audience": string, "angle": string, "outline": string[], "secondaryKeywords": string[], "internalLinks": string[], "notes": string}',
  ].join("\n");

  const user = [
    `Website: ${input.siteDomain}`,
    `Judul sementara: ${input.title}`,
    `Keyword utama: ${input.keyword || "(belum diisi)"}`,
    `Maksud pencarian: ${input.intent}`,
    `Topik/Cluster: ${input.cluster || "Tanpa topik"}`,
    `Keyword pendukung di workspace: ${input.secondaryKeywords.length ? input.secondaryKeywords.join(", ") : "(tidak ada)"}`,
    `URL artikel lain di workspace (untuk saran internal link): ${input.existingUrls.length ? input.existingUrls.join(", ") : "(tidak ada)"}`,
    "Buatkan brief konten berbahasa Indonesia yang terstruktur, realistis, dan mudah diverifikasi editor.",
  ].join("\n");

  return { system, user, promptVersion: CONTENT_BRIEF_PROMPT_VERSION };
}

/**
 * Versioned prompt for generating a Markdown first-draft suggestion from a Content Brief.
 */
export function buildDraftPrompt(input: DraftPromptInput): { system: string; user: string; promptVersion: string } {
  const system = [
    "Anda adalah asisten penulisan draf awal artikel berbahasa Indonesia.",
    "Aturan wajib:",
    "1. Tulis draf Markdown yang jelas, ringkas, dan natural untuk diedit manusia.",
    "2. JANGAN mengarang angka, harga, tanggal, statistik, atau sumber. Gunakan penanda [PERLU VERIFIKASI] bila perlu data faktual.",
    "3. Ikuti struktur outline dari brief yang diberikan.",
    "4. Output hanya konten Markdown artikel (tanpa YAML frontmatter dan tanpa pembuka meta).",
  ].join("\n");

  const user = [
    `Website: ${input.siteDomain}`,
    `Judul: ${input.title}`,
    `Keyword utama: ${input.keyword || "(tidak ada)"}`,
    `Target pembaca: ${input.brief.audience}`,
    `Maksud pencarian: ${input.brief.searchIntent}`,
    `Sudut pandang: ${input.brief.angle}`,
    `Outline:\n${input.brief.outline.map((h) => `- ${h}`).join("\n")}`,
    `Keyword pendukung: ${input.brief.secondaryKeywords.join(", ") || "(tidak ada)"}`,
    `Catatan riset: ${input.brief.notes || "(tidak ada)"}`,
  ].join("\n");

  return { system, user, promptVersion: DRAFT_ASSIST_PROMPT_VERSION };
}
