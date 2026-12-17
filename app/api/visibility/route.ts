import { GoogleError } from "@/lib/server/google";
import { respond } from "@/lib/server/http";
import {
  deleteAiPrompt, deleteAiVisibilitySnapshot, listAiPrompts, listAiVisibilitySnapshots,
  readWorkspace, saveAiPrompt, saveAiVisibilitySnapshot
} from "@/lib/server/store";
import { detectCitationOnDomain, parseCitedUrls, type AiPrompt, type AiVisibilitySnapshot } from "@/lib/visibility";
import { INTENTS, parseWorkspace, uid, type Keyword } from "@/lib/workspace";

export function GET(request: Request) {
  return respond(request, async () => {
    const siteId = new URL(request.url).searchParams.get("siteId")?.trim() ?? "";
    if (!siteId) throw new GoogleError("invalid", "Parameter siteId wajib diisi.");
    const [prompts, snapshots] = await Promise.all([listAiPrompts(siteId), listAiVisibilitySnapshots(siteId)]);
    return { prompts, snapshots };
  });
}

export function POST(request: Request) {
  return respond(request, async () => {
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") throw new GoogleError("invalid", "Permintaan AI Visibility tidak valid.");
    const siteId = typeof body.siteId === "string" ? body.siteId.trim() : "";
    const action = typeof body.action === "string" ? body.action : "";
    if (!siteId) throw new GoogleError("invalid", "Parameter siteId wajib diisi.");

    if (action === "add_prompt") {
      const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
      if (!prompt) throw new GoogleError("invalid", "Teks prompt wajib diisi.");
      const topic = typeof body.topic === "string" ? body.topic.trim() || "Umum" : "Umum";
      const intent = INTENTS.includes(body.intent as Keyword["intent"]) ? (body.intent as Keyword["intent"]) : "Informational";
      const record: AiPrompt = { id: uid("prompt"), siteId, prompt, topic, intent, createdAt: new Date().toISOString() };
      await saveAiPrompt(record);
    } else if (action === "delete_prompt") {
      const id = typeof body.id === "string" ? body.id.trim() : "";
      if (!id) throw new GoogleError("invalid", "ID prompt tidak valid.");
      await deleteAiPrompt(siteId, id);
    } else if (action === "record_snapshot") {
      const promptText = typeof body.promptText === "string" ? body.promptText.trim() : "";
      const provider = typeof body.provider === "string" ? body.provider.trim() : "";
      const model = typeof body.model === "string" ? body.model.trim() : "";
      if (!promptText || !provider) throw new GoogleError("invalid", "Prompt dan penyedia AI wajib diisi.");

      const saved = await readWorkspace();
      const site = saved ? parseWorkspace(saved.data)?.sites.find((s) => s.id === siteId) : null;
      const citedUrls = parseCitedUrls(typeof body.citedUrlsText === "string" ? body.citedUrlsText : "");
      const citedOwnedDomain = site ? detectCitationOnDomain(citedUrls, site.domain) : Boolean(body.citedOwnedDomain);
      const testedAt = typeof body.testedAt === "string" && !Number.isNaN(Date.parse(body.testedAt))
        ? new Date(body.testedAt).toISOString()
        : new Date().toISOString();

      const snapshot: AiVisibilitySnapshot = {
        id: uid("vis"),
        siteId,
        promptId: typeof body.promptId === "string" ? body.promptId.trim() : "",
        promptText,
        provider,
        model: model || "tidak dicatat",
        testedAt,
        location: typeof body.location === "string" ? body.location.trim() || "Indonesia" : "Indonesia",
        answerExcerpt: typeof body.answerExcerpt === "string" ? body.answerExcerpt.trim().slice(0, 2000) : "",
        citedUrls,
        mentionedBrand: Boolean(body.mentionedBrand),
        citedOwnedDomain,
        captureMode: "manual",
      };
      await saveAiVisibilitySnapshot(snapshot);
    } else if (action === "delete_snapshot") {
      const id = typeof body.id === "string" ? body.id.trim() : "";
      if (!id) throw new GoogleError("invalid", "ID snapshot tidak valid.");
      await deleteAiVisibilitySnapshot(siteId, id);
    } else {
      throw new GoogleError("invalid", "Aksi tidak dikenal.");
    }

    const [prompts, snapshots] = await Promise.all([listAiPrompts(siteId), listAiVisibilitySnapshots(siteId)]);
    return { prompts, snapshots };
  });
}
