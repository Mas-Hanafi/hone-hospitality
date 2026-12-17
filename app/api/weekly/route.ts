import { GoogleError } from "@/lib/server/google";
import { respond } from "@/lib/server/http";
import {
  deleteSeoTask, listAiPrompts, listAiVisibilitySnapshots, listAuditRuns, listBacklinkSnapshots,
  listSeoTasks, readReport, readWorkspace, saveSeoTask
} from "@/lib/server/store";
import { createTaskRecord, generateWeeklyReview, type SeoTaskSource, type SeoTaskStatus } from "@/lib/visibility";
import { DEMO_DOMAIN, parseWorkspace, PRIORITIES, type Keyword } from "@/lib/workspace";

const VALID_STATUSES: SeoTaskStatus[] = ["proposed", "active", "done", "dismissed"];
const VALID_SOURCES: SeoTaskSource[] = ["gsc", "audit", "content", "backlinks", "ai_visibility", "manual"];

export function GET(request: Request) {
  return respond(request, async () => {
    const siteId = new URL(request.url).searchParams.get("siteId")?.trim() ?? "";
    if (!siteId) throw new GoogleError("invalid", "Parameter siteId wajib diisi.");

    const saved = await readWorkspace();
    const workspace = saved ? parseWorkspace(saved.data) : null;
    const site = workspace?.sites.find((s) => s.id === siteId);
    if (!site) throw new GoogleError("invalid", "Website tidak ditemukan di workspace.");

    const [gscReport, auditRuns, backlinkSnapshots, visibilityPrompts, visibilitySnapshots, tasks] = await Promise.all([
      site.gscProperty && site.domain !== DEMO_DOMAIN ? readReport(site.gscProperty, 28) : Promise.resolve(null),
      listAuditRuns(site.id, 1),
      listBacklinkSnapshots(site.id, 2),
      listAiPrompts(site.id),
      listAiVisibilitySnapshots(site.id, 100),
      listSeoTasks(site.id),
    ]);

    const review = generateWeeklyReview({
      site,
      gscReport,
      latestAudit: auditRuns[0] ?? null,
      backlinkSnapshots,
      visibilityPrompts,
      visibilitySnapshots,
      articles: workspace!.articles.filter((a) => a.siteId === site.id),
      keywords: workspace!.keywords.filter((k) => k.siteId === site.id),
    });

    return { review, tasks };
  });
}

export function POST(request: Request) {
  return respond(request, async () => {
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") throw new GoogleError("invalid", "Permintaan tugas tidak valid.");
    const siteId = typeof body.siteId === "string" ? body.siteId.trim() : "";
    const action = typeof body.action === "string" ? body.action : "";
    if (!siteId) throw new GoogleError("invalid", "Parameter siteId wajib diisi.");

    if (action === "approve_proposal" || action === "add_manual_task") {
      const title = typeof body.title === "string" ? body.title.trim() : "";
      if (!title) throw new GoogleError("invalid", "Judul tugas wajib diisi.");
      const detail = typeof body.detail === "string" ? body.detail.trim() : "";
      const priority = PRIORITIES.includes(body.priority as Keyword["priority"]) ? (body.priority as Keyword["priority"]) : "Medium";
      const source = VALID_SOURCES.includes(body.source as SeoTaskSource) ? (body.source as SeoTaskSource) : "manual";
      const evidence = typeof body.evidence === "string" ? body.evidence.trim() : "Ditambahkan manual oleh pemilik.";
      const evidenceRef = typeof body.evidenceRef === "string" ? body.evidenceRef.trim() : undefined;

      const task = createTaskRecord({ siteId, title, detail, priority, status: "active", source, evidence, evidenceRef });
      await saveSeoTask(task);
    } else if (action === "update_status") {
      const id = typeof body.id === "string" ? body.id.trim() : "";
      const status = body.status as SeoTaskStatus;
      if (!id || !VALID_STATUSES.includes(status)) throw new GoogleError("invalid", "Status tugas tidak valid.");
      const existing = (await listSeoTasks(siteId)).find((t) => t.id === id);
      if (!existing) throw new GoogleError("invalid", "Tugas tidak ditemukan.");
      await saveSeoTask({ ...existing, status, updatedAt: new Date().toISOString() });
    } else if (action === "delete_task") {
      const id = typeof body.id === "string" ? body.id.trim() : "";
      if (!id) throw new GoogleError("invalid", "ID tugas tidak valid.");
      await deleteSeoTask(siteId, id);
    } else {
      throw new GoogleError("invalid", "Aksi tugas tidak dikenal.");
    }

    return { tasks: await listSeoTasks(siteId) };
  });
}
