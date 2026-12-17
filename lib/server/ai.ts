import { buildBriefPrompt, buildDraftPrompt, type BriefPromptInput, type DraftPromptInput } from "../ai/prompts.ts";
import { INTENTS, type AiMeta, type ContentBrief } from "../workspace.ts";
import { GoogleError } from "./google.ts";

export type AiProviderName = "gemini" | "openai";
export type AiStatus = { configured: boolean; provider: AiProviderName | null; model: string | null };

export interface AIProvider {
  name: AiProviderName;
  model: string;
  complete(system: string, user: string, jsonMode?: boolean): Promise<string>;
}

export function getAiStatus(): AiStatus {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey) return { configured: true, provider: "gemini", model: process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash" };
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  if (openaiKey) return { configured: true, provider: "openai", model: process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini" };
  return { configured: false, provider: null, model: null };
}

function resolveProvider(): AIProvider {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey) {
    const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
    return {
      name: "gemini",
      model,
      async complete(system, user, jsonMode = false) {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
        const response = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": geminiKey },
          signal: AbortSignal.timeout(25_000),
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: "user", parts: [{ text: user }] }],
            generationConfig: { temperature: 0.4, ...(jsonMode ? { responseMimeType: "application/json" } : {}) },
          }),
        });
        if (response.status === 429) throw new GoogleError("quota", "Kuota Gemini API sedang penuh. Coba lagi beberapa saat lagi.");
        if (!response.ok) throw new GoogleError("upstream", `Gemini API gagal (${response.status}). Periksa GEMINI_API_KEY atau kuota Anda.`);
        const body = await response.json() as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
        const text = body.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim();
        if (!text) throw new GoogleError("upstream", "Gemini tidak mengembalikan teks.");
        return text;
      },
    };
  }

  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  if (openaiKey) {
    const model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";
    return {
      name: "openai",
      model,
      async complete(system, user, jsonMode = false) {
        const response = await fetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${openaiKey}` },
          signal: AbortSignal.timeout(25_000),
          body: JSON.stringify({
            model,
            temperature: 0.4,
            ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
            messages: [{ role: "system", content: system }, { role: "user", content: user }],
          }),
        });
        if (response.status === 429) throw new GoogleError("quota", "Kuota OpenAI API sedang penuh. Coba lagi nanti.");
        if (!response.ok) throw new GoogleError("upstream", `OpenAI API gagal (${response.status}). Periksa OPENAI_API_KEY Anda.`);
        const body = await response.json() as { choices?: { message?: { content?: string } }[] };
        const text = body.choices?.[0]?.message?.content?.trim();
        if (!text) throw new GoogleError("upstream", "OpenAI tidak mengembalikan teks.");
        return text;
      },
    };
  }

  throw new GoogleError("not_configured", "Penyedia AI belum diatur. Isi GEMINI_API_KEY atau OPENAI_API_KEY di .env.local, atau gunakan template brief lokal.");
}

function cleanJsonFence(raw: string): string {
  return raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
}

function asStringList(value: unknown, max = 12): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim() !== "").map((s) => s.trim()).slice(0, max);
}

/** Generates a human-editable ContentBrief labelled as `ai_suggestion` with full provenance. */
export async function generateAiBrief(input: BriefPromptInput): Promise<ContentBrief> {
  const provider = resolveProvider();
  const prompt = buildBriefPrompt(input);
  const raw = await provider.complete(prompt.system, prompt.user, true);

  let parsed: Record<string, unknown>;
  try { parsed = JSON.parse(cleanJsonFence(raw)) as Record<string, unknown>; }
  catch { throw new GoogleError("upstream", "Respons AI tidak berformat JSON yang valid. Coba ulangi atau gunakan template lokal."); }

  const aiMeta: AiMeta = {
    provider: provider.name,
    model: provider.model,
    promptVersion: prompt.promptVersion,
    generatedAt: new Date().toISOString(),
  };

  return {
    audience: typeof parsed.audience === "string" && parsed.audience.trim() ? parsed.audience.trim() : `Pembaca yang mencari "${input.keyword || input.title}".`,
    searchIntent: INTENTS.includes(input.intent) ? input.intent : "Informational",
    angle: typeof parsed.angle === "string" ? parsed.angle.trim() : "",
    outline: asStringList(parsed.outline, 15),
    secondaryKeywords: asStringList(parsed.secondaryKeywords, 12),
    internalLinks: asStringList(parsed.internalLinks, 10),
    notes: typeof parsed.notes === "string" ? parsed.notes.trim() : "Saran AI — verifikasi fakta dan sesuaikan dengan pengalaman langsung.",
    origin: "ai_suggestion",
    aiMeta,
  };
}

/** Generates a Markdown first-draft suggestion labelled as `ai_suggestion`. Never auto-approves or publishes. */
export async function generateAiDraft(input: DraftPromptInput): Promise<{ content: string; aiMeta: AiMeta }> {
  const provider = resolveProvider();
  const prompt = buildDraftPrompt(input);
  const content = await provider.complete(prompt.system, prompt.user, false);
  return {
    content: content.trim(),
    aiMeta: {
      provider: provider.name,
      model: provider.model,
      promptVersion: prompt.promptVersion,
      generatedAt: new Date().toISOString(),
    },
  };
}
