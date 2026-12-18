import {
  createCampaign,
  deleteCampaign,
  listCampaigns,
  listGuests,
  updateCampaignAction,
} from "@/lib/server/crm-campaigns-db";
import { GoogleError } from "@/lib/server/google";
import { respond } from "@/lib/server/http";
import { resolveTenantContext } from "@/lib/server/tenant";

export async function GET(request: Request) {
  return respond(request, async () => {
    const ctx = await resolveTenantContext(request);
    if (!ctx.neonConnected || !ctx.activeOrg) {
      return { neonConnected: false, orgSlug: "demo", campaigns: [], guests: [] };
    }
    const [campaigns, guests] = await Promise.all([
      listCampaigns(ctx.activeOrg.id),
      listGuests(ctx.activeOrg.id),
    ]);
    return { neonConnected: true, orgSlug: ctx.activeOrg.slug, campaigns, guests };
  });
}

export async function POST(request: Request) {
  return respond(request, async () => {
    const ctx = await resolveTenantContext(request);
    if (!ctx.neonConnected || !ctx.activeOrg) {
      throw new GoogleError("not_configured", "Neon Postgres belum tersambung.");
    }
    const body = (await request.json().catch(() => null)) as {
      name?: string;
      templateType?: string;
      channel?: string;
      targetSegment?: string;
      subject?: string;
      messageBody?: string;
      scheduledAt?: string;
    } | null;

    if (!body?.name?.trim() || !body?.messageBody?.trim()) {
      throw new GoogleError("invalid", "Nama kampanye dan isi pesan wajib diisi.");
    }

    const campaign = await createCampaign({
      organizationId: ctx.activeOrg.id,
      name: body.name,
      templateType: body.templateType ?? "low_season_promo",
      channel: body.channel ?? "whatsapp",
      targetSegment: body.targetSegment ?? "all",
      subject: body.subject,
      messageBody: body.messageBody,
      scheduledAt: body.scheduledAt,
    });
    return { campaign };
  });
}

export async function PATCH(request: Request) {
  return respond(request, async () => {
    const ctx = await resolveTenantContext(request);
    if (!ctx.neonConnected || !ctx.activeOrg) {
      throw new GoogleError("not_configured", "Neon Postgres belum tersambung.");
    }
    const body = (await request.json().catch(() => null)) as {
      id?: string;
      action?: "mark_sent" | "add_conversion";
    } | null;
    if (!body?.id || !body?.action) {
      throw new GoogleError("invalid", "Parameter id dan action wajib diisi.");
    }
    await updateCampaignAction(ctx.activeOrg.id, body.id, body.action);
    const campaigns = await listCampaigns(ctx.activeOrg.id);
    return { updated: true, campaigns };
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
    await deleteCampaign(ctx.activeOrg.id, id);
    return { deleted: true };
  });
}
