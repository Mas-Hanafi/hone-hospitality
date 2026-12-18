import { createDirectBooking, listBookings, updateBookingStatus } from "@/lib/server/booking-db";
import { GoogleError } from "@/lib/server/google";
import { respond } from "@/lib/server/http";
import { resolveTenantContext } from "@/lib/server/tenant";

export async function GET(request: Request) {
  return respond(request, async () => {
    const ctx = await resolveTenantContext(request);
    if (!ctx.neonConnected || !ctx.activeOrg) {
      return { neonConnected: false, bookings: [] };
    }
    const bookings = await listBookings(ctx.activeOrg.id);
    return { neonConnected: true, bookings };
  });
}

export async function POST(request: Request) {
  return respond(request, async () => {
    const ctx = await resolveTenantContext(request);
    if (!ctx.neonConnected || !ctx.activeOrg) {
      throw new GoogleError("not_configured", "Neon Postgres belum tersambung.");
    }
    const body = (await request.json().catch(() => null)) as {
      unitId?: string;
      guestName?: string;
      guestEmail?: string;
      guestWhatsapp?: string;
      checkInDate?: string;
      checkOutDate?: string;
      guestsCount?: number;
      paymentOption?: string;
      notes?: string;
    } | null;

    if (!body?.unitId || !body?.guestName?.trim() || !body?.guestEmail?.includes("@") || !body?.guestWhatsapp?.trim() || !body?.checkInDate || !body?.checkOutDate) {
      throw new GoogleError("invalid", "Lengkapi unit, nama, email, WhatsApp, dan tanggal check-in/check-out.");
    }

    const baseUrl = (process.env.APP_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
    const result = await createDirectBooking({
      organizationId: ctx.activeOrg.id,
      unitId: body.unitId,
      guestName: body.guestName,
      guestEmail: body.guestEmail,
      guestWhatsapp: body.guestWhatsapp,
      checkInDate: body.checkInDate,
      checkOutDate: body.checkOutDate,
      guestsCount: body.guestsCount,
      paymentOption: body.paymentOption,
      notes: body.notes,
      callbackUrl: `${baseUrl}/book/${ctx.activeOrg.slug}`,
    });

    if (result.error || !result.booking) {
      throw new GoogleError("invalid", result.error || "Gagal membuat reservasi.");
    }
    return { booking: result.booking };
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
    await updateBookingStatus(ctx.activeOrg.id, body.id, body.status);
    return { updated: true };
  });
}
