import { crawlOwnedSite } from "@/lib/server/crawler";
import { GoogleError } from "@/lib/server/google";
import { respond } from "@/lib/server/http";
import { listAuditRuns, readWorkspace, saveAuditRun } from "@/lib/server/store";
import { DEMO_DOMAIN, parseWorkspace } from "@/lib/workspace";

export function GET(request: Request) {
  return respond(request, async () => {
    const siteId = new URL(request.url).searchParams.get("siteId")?.trim() ?? "";
    if (!siteId) throw new GoogleError("invalid", "Parameter siteId wajib diisi.");
    return { runs: await listAuditRuns(siteId, 10) };
  });
}

export function POST(request: Request) {
  return respond(request, async () => {
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") throw new GoogleError("invalid", "Permintaan audit tidak valid.");
    const siteId = typeof body.siteId === "string" ? body.siteId.trim() : "";
    if (!siteId) throw new GoogleError("invalid", "Pilih website yang akan diaudit.");

    const saved = await readWorkspace();
    const workspace = saved ? parseWorkspace(saved.data) : null;
    const site = workspace?.sites.find((s) => s.id === siteId);
    if (!site) throw new GoogleError("forbidden", "Website tidak ditemukan di workspace Anda. Tambahkan website dulu di halaman Website.");
    if (site.domain === DEMO_DOMAIN) throw new GoogleError("invalid", "Website contoh (example.com) tidak boleh dirayapi.");

    const maxPages = typeof body.maxPages === "number" ? body.maxPages : 10;
    const startPath = typeof body.startPath === "string" ? body.startPath : "/";

    const run = await crawlOwnedSite({ siteId: site.id, domain: site.domain, maxPages, startPath });
    await saveAuditRun(run);
    const runs = await listAuditRuns(site.id, 10);
    return { run, runs };
  });
}
