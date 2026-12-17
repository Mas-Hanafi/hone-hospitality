import { generateAiDraft } from "@/lib/server/ai";
import { GoogleError } from "@/lib/server/google";
import { respond } from "@/lib/server/http";
import { INTENTS, type ContentBrief, type Keyword } from "@/lib/workspace";

export function POST(request: Request) {
  return respond(request, async () => {
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") throw new GoogleError("invalid", "Permintaan draf tidak valid.");
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const siteDomain = typeof body.siteDomain === "string" ? body.siteDomain.trim() : "";
    const rawBrief = body.brief as Record<string, unknown> | undefined;
    if (!title || !siteDomain || !rawBrief || typeof rawBrief !== "object") throw new GoogleError("invalid", "Brief konten wajib ada sebelum membuat draf AI.");

    const brief: ContentBrief = {
      audience: typeof rawBrief.audience === "string" ? rawBrief.audience : "",
      searchIntent: INTENTS.includes(rawBrief.searchIntent as Keyword["intent"]) ? (rawBrief.searchIntent as Keyword["intent"]) : "Informational",
      angle: typeof rawBrief.angle === "string" ? rawBrief.angle : "",
      outline: Array.isArray(rawBrief.outline) ? rawBrief.outline.filter((v): v is string => typeof v === "string").slice(0, 20) : [],
      secondaryKeywords: Array.isArray(rawBrief.secondaryKeywords) ? rawBrief.secondaryKeywords.filter((v): v is string => typeof v === "string").slice(0, 15) : [],
      internalLinks: Array.isArray(rawBrief.internalLinks) ? rawBrief.internalLinks.filter((v): v is string => typeof v === "string").slice(0, 15) : [],
      notes: typeof rawBrief.notes === "string" ? rawBrief.notes : "",
      origin: "manual",
    };

    const keyword = typeof body.keyword === "string" ? body.keyword.trim() : "";
    return generateAiDraft({ siteDomain, title, keyword, brief });
  });
}
