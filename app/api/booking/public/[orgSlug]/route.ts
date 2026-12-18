import { createDirectBooking, listBookingUnits } from "@/lib/server/booking-db";
import { findPublicOrgBySlug } from "@/lib/server/concierge-db";

export async function GET(
  _request: Request,
  context: { params: Promise<{ orgSlug: string }> }
) {
  const { orgSlug } = await context.params;
  const org = await findPublicOrgBySlug(orgSlug);
  if (!org) return Response.json({ error: "Properti tidak ditemukan." }, { status: 404 });

  const units = await listBookingUnits(org.id, true);
  return Response.json(
    { name: org.name, slug: org.slug, units },
    { headers: { "cache-control": "no-store" } }
  );
}

export async function POST(
  request: Request,
  context: { params: Promise<{ orgSlug: string }> }
) {
  const { orgSlug } = await context.params;
  const org = await findPublicOrgBySlug(orgSlug);
  if (!org) return Response.json({ error: "Properti tidak ditemukan." }, { status: 404 });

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

  if (
    !body?.unitId ||
    !body?.guestName?.trim() ||
    !body?.guestEmail?.includes("@") ||
    !body?.guestWhatsapp?.trim() ||
    !body?.checkInDate ||
    !body?.checkOutDate
  ) {
    return Response.json({ error: "Lengkapi seluruh data tamu dan tanggal menginap." }, { status: 400 });
  }

  const baseUrl = (process.env.APP_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
  const result = await createDirectBooking({
    organizationId: org.id,
    unitId: body.unitId,
    guestName: body.guestName,
    guestEmail: body.guestEmail,
    guestWhatsapp: body.guestWhatsapp,
    checkInDate: body.checkInDate,
    checkOutDate: body.checkOutDate,
    guestsCount: body.guestsCount,
    paymentOption: body.paymentOption,
    notes: body.notes,
    callbackUrl: `${baseUrl}/book/${org.slug}`,
  });

  if (result.error || !result.booking) {
    return Response.json({ error: result.error || "Gagal memproses booking." }, { status: 400 });
  }
  return Response.json({ booking: result.booking }, { headers: { "cache-control": "no-store" } });
}
