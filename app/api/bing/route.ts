import { fetchBingReport, getBingStatus } from "@/lib/server/bing";
import { GoogleError } from "@/lib/server/google";
import { respond } from "@/lib/server/http";
import { readBingReport, saveBingReport } from "@/lib/server/store";

export function GET(request: Request) {
  return respond(request, async () => {
    const siteUrl = new URL(request.url).searchParams.get("siteUrl")?.trim() ?? "";
    return {
      configured: getBingStatus().configured,
      report: siteUrl ? await readBingReport(siteUrl) : null,
    };
  });
}

export function POST(request: Request) {
  return respond(request, async () => {
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const siteUrl = typeof body?.siteUrl === "string" ? body.siteUrl.trim() : "";
    if (!siteUrl) throw new GoogleError("invalid", "URL situs Bing wajib diisi.");
    const report = await fetchBingReport(siteUrl);
    await saveBingReport(report);
    return report;
  });
}
