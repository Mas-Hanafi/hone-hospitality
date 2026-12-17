import { createConciergeLead, listConciergeLeads, updateConciergeLeadStatus } from "@/lib/server/concierge-db";
import { GoogleError } from "@/lib/server/google";
import { respond } from "@/lib/server/http";
import { resolveTenantContext } from "@/lib/server/tenant";

export async function GET(request: Request) {
  return respond(request, async () => {
    const ctx = await resolveTenantContext(request);
    if (!ctx.neonConnected || !ctx.activeOrg) {
      return { neonConnected: false, leads: [] };
    }
    const leads = await listConciergeLeads(ctx.activeOrg.id);
    return { neonConnected: true, leads };
  });
}

export async function POST(request: Request) {
  return respond(request, async () => {
    const ctx = await resolveTenantContext(request);
    if (!ctx.neonConnected || !ctx.activeOrg) {
      throw new GoogleError("not_configured", "Neon Postgres belum tersambung.");
    }
    const body = (await request.json().catch(() => null)) as {
      guestName?: string;
      guestContact?: string;
      checkInDate?: string;
      guestsCount?: number;
      inquirySummary?: string;
      channel?: string;
      needsHandoff?: boolean;
    } | null;

    if (!body?.guestContact?.trim() || !body?.inquirySummary?.trim()) {
      throw new GoogleError("invalid", "Kontak tamu (WA/email) dan ringkasan pertanyaan wajib diisi.");
    }
    const lead = await createConciergeLead({
      organizationId: ctx.activeOrg.id,
      guestName: body.guestName,
      guestContact: body.guestContact,
      checkInDate: body.checkInDate,
      guestsCount: body.guestsCount,
      inquirySummary: body.inquirySummary,
      channel: body.channel ?? "simulator",
      needsHandoff: body.needsHandoff,
    });
    return { lead };
  });
}

export async function PATCH(request: Request) {
  return respond(request, async () => {
    const ctx = await resolveTenantContext(request);
    if (!ctx.neonConnected || !ctx.activeOrg) {
      throw new GoogleError("not_configured", "Neon Postgres belum tersambung.");
    }
    const body = (await request.json().catch(() => null)) as { id?: string; status?: string } | null;
    if (!body?.id || !body?.status) {
      throw new GoogleError("invalid", "Parameter id dan status wajib diisi.");
    }
    await updateConciergeLeadStatus(ctx.activeOrg.id, body.id, body.status);
    return { updated: true };
  });
}
