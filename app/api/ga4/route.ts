import { fetchGa4Report, normalizeGa4PropertyId } from "@/lib/server/ga4";
import { GoogleError } from "@/lib/server/google";
import { respond } from "@/lib/server/http";
import { readGa4Report, saveGa4Report } from "@/lib/server/store";

export function GET(request: Request) {
  return respond(request, async () => {
    const raw = new URL(request.url).searchParams.get("propertyId") ?? "";
    const propertyId = normalizeGa4PropertyId(raw);
    if (!propertyId) throw new GoogleError("invalid", "ID properti GA4 tidak valid.");
    return readGa4Report(propertyId);
  });
}

export function POST(request: Request) {
  return respond(request, async () => {
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const raw = typeof body?.propertyId === "string" ? body.propertyId : "";
    const propertyId = normalizeGa4PropertyId(raw);
    if (!propertyId) throw new GoogleError("invalid", "ID properti GA4 tidak valid (contoh: properties/123456789).");
    const days = typeof body?.days === "number" ? body.days : 28;
    const report = await fetchGa4Report(propertyId, days);
    await saveGa4Report(report);
    return report;
  });
}
