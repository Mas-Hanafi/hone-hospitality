import { DATA_CLASSES, parseBacklinksCsv, type DataClass } from "@/lib/integrations";
import { GoogleError } from "@/lib/server/google";
import { respond } from "@/lib/server/http";
import { listBacklinkSnapshots, saveBacklinkSnapshot } from "@/lib/server/store";

export function GET(request: Request) {
  return respond(request, async () => {
    const siteId = new URL(request.url).searchParams.get("siteId")?.trim() ?? "";
    if (!siteId) throw new GoogleError("invalid", "Parameter siteId wajib diisi.");
    return { snapshots: await listBacklinkSnapshots(siteId, 10) };
  });
}

export function POST(request: Request) {
  return respond(request, async () => {
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const siteId = typeof body?.siteId === "string" ? body.siteId.trim() : "";
    const csv = typeof body?.csv === "string" ? body.csv : "";
    const provider = typeof body?.provider === "string" ? body.provider.trim() : "CSV Import";
    const dataClass = DATA_CLASSES.includes(body?.dataClass as DataClass) ? (body?.dataClass as DataClass) : "estimated";

    if (!siteId || !csv.trim()) throw new GoogleError("invalid", "siteId dan isi CSV backlink wajib diisi.");
    if (csv.length > 3_500_000) throw new GoogleError("invalid", "File CSV backlink terlalu besar (maks 3,5 MB).");

    const { snapshot, skipped } = parseBacklinksCsv(csv, { siteId, provider, dataClass });
    if (!snapshot.links.length) throw new GoogleError("invalid", "Tidak ada baris backlink valid di file CSV ini.");

    await saveBacklinkSnapshot(snapshot);
    const snapshots = await listBacklinkSnapshots(siteId, 10);
    return { snapshot, skipped, snapshots };
  });
}
