import type { NextRequest } from "next/server";
import { PERIODS } from "@/lib/search-console";
import { GoogleError, syncProperty } from "@/lib/server/google";
import { respond } from "@/lib/server/http";
import { readReport } from "@/lib/server/store";

function checkProperty(value: unknown) {
  if (typeof value !== "string" || value.length > 2048 || !/^(sc-domain:|https?:\/\/)\S+$/.test(value)) throw new GoogleError("invalid", "Properti Search Console tidak valid.");
  return value;
}

export function GET(request: NextRequest) {
  return respond(request, () => {
    const params = request.nextUrl.searchParams;
    const days = PERIODS.find((p) => String(p) === params.get("days"));
    if (!days) throw new GoogleError("invalid", "Periode tidak valid.");
    return readReport(checkProperty(params.get("property")), days);
  });
}

export function POST(request: Request) {
  return respond(request, async () => {
    const body = await request.json().catch(() => null) as { property?: unknown } | null;
    await syncProperty(checkProperty(body?.property));
    return { ok: true };
  });
}
