import { createKbItem, deleteKbItem, listKbItems } from "@/lib/server/concierge-db";
import { GoogleError } from "@/lib/server/google";
import { respond } from "@/lib/server/http";
import { resolveTenantContext } from "@/lib/server/tenant";

export async function GET(request: Request) {
  return respond(request, async () => {
    const ctx = await resolveTenantContext(request);
    if (!ctx.neonConnected || !ctx.activeOrg) {
      return { neonConnected: false, orgSlug: "demo", items: [] };
    }
    const items = await listKbItems(ctx.activeOrg.id);
    return { neonConnected: true, orgSlug: ctx.activeOrg.slug, items };
  });
}

export async function POST(request: Request) {
  return respond(request, async () => {
    const ctx = await resolveTenantContext(request);
    if (!ctx.neonConnected || !ctx.activeOrg) {
      throw new GoogleError("not_configured", "Neon Postgres belum tersambung.");
    }
    const body = (await request.json().catch(() => null)) as {
      category?: string;
      title?: string;
      content?: string;
    } | null;

    if (!body?.title?.trim() || !body?.content?.trim()) {
      throw new GoogleError("invalid", "Judul dan isi Knowledge Base wajib diisi.");
    }
    const item = await createKbItem({
      organizationId: ctx.activeOrg.id,
      category: body.category ?? "faq",
      title: body.title,
      content: body.content,
    });
    return { item };
  });
}

export async function DELETE(request: Request) {
  return respond(request, async () => {
    const ctx = await resolveTenantContext(request);
    if (!ctx.neonConnected || !ctx.activeOrg) {
      throw new GoogleError("not_configured", "Neon Postgres belum tersambung.");
    }
    const id = new URL(request.url).searchParams.get("id")?.trim();
    if (!id) throw new GoogleError("invalid", "Parameter id wajib diisi.");
    await deleteKbItem(ctx.activeOrg.id, id);
    return { deleted: true };
  });
}
