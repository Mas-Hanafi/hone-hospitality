import { composeConciergeReply } from "@/lib/concierge";
import { createConciergeLead, listKbItems } from "@/lib/server/concierge-db";
import { GoogleError } from "@/lib/server/google";
import { respond } from "@/lib/server/http";
import { resolveTenantContext } from "@/lib/server/tenant";

export async function POST(request: Request) {
  return respond(request, async () => {
    const body = (await request.json().catch(() => null)) as {
      message?: string;
      propertyName?: string;
      directBookingUrl?: string;
      autoCaptureLead?: boolean;
      guestName?: string;
    } | null;

    const message = (body?.message ?? "").trim();
    if (!message) {
      throw new GoogleError("invalid", "Pesan tamu tidak boleh kosong.");
    }

    const ctx = await resolveTenantContext(request);
    const kbItems = ctx.neonConnected && ctx.activeOrg ? await listKbItems(ctx.activeOrg.id) : [];
    const propertyName = body?.propertyName?.trim() || ctx.activeOrg?.name || "H One Hospitality";
    const baseUrl = (process.env.APP_BASE_URL || "https://hone-seo-dashboard.vercel.app").replace(/\/$/, "");
    const directBookingUrl = ctx.activeOrg ? `${baseUrl}/book/${ctx.activeOrg.slug}` : body?.directBookingUrl;

    const result = composeConciergeReply({
      message,
      propertyName,
      directBookingUrl,
      kbItems,
    });

    let capturedLead = null;
    if (body?.autoCaptureLead !== false && ctx.neonConnected && ctx.activeOrg && result.signals.contact) {
      capturedLead = await createConciergeLead({
        organizationId: ctx.activeOrg.id,
        guestName: body?.guestName || "Calon Tamu",
        guestContact: result.signals.contact,
        checkInDate: result.signals.dateHint,
        guestsCount: result.signals.guestsCount,
        inquirySummary: message,
        channel: "simulator",
        needsHandoff: result.signals.needsHandoff,
      });
    }

    return { ...result, capturedLead };
  });
}
