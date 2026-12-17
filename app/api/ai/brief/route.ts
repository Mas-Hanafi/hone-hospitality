import { generateAiBrief } from "@/lib/server/ai";
import { GoogleError } from "@/lib/server/google";
import { respond } from "@/lib/server/http";
import { INTENTS, type Keyword } from "@/lib/workspace";

export function POST(request: Request) {
  return respond(request, async () => {
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") throw new GoogleError("invalid", "Permintaan brief tidak valid.");
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const siteDomain = typeof body.siteDomain === "string" ? body.siteDomain.trim() : "";
    if (!title || !siteDomain) throw new GoogleError("invalid", "Judul artikel dan domain website wajib diisi.");
    const intent = INTENTS.includes(body.intent as Keyword["intent"]) ? (body.intent as Keyword["intent"]) : "Informational";
    const keyword = typeof body.keyword === "string" ? body.keyword.trim() : "";
    const cluster = typeof body.cluster === "string" ? body.cluster.trim() : "";
    const secondaryKeywords = Array.isArray(body.secondaryKeywords) ? body.secondaryKeywords.filter((v): v is string => typeof v === "string").slice(0, 15) : [];
    const existingUrls = Array.isArray(body.existingUrls) ? body.existingUrls.filter((v): v is string => typeof v === "string").slice(0, 15) : [];
    return generateAiBrief({ siteDomain, title, keyword, intent, cluster, secondaryKeywords, existingUrls });
  });
}
