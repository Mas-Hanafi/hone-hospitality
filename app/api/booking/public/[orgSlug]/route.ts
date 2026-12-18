import { buildBookingCode, calculateBookingTotals, calculateNights, type BookingPaymentOption } from "@/lib/booking";
import { DEMO_BOOKING_UNITS, DEMO_ORG_SLUG, DEMO_PROPERTY_NAME } from "@/lib/demo-hospitality";
import { createDirectBooking, listBookingUnits } from "@/lib/server/booking-db";
import { findPublicOrgBySlug } from "@/lib/server/concierge-db";
import { checkRateLimit, getClientIp } from "@/lib/server/rate-limit";

export async function GET(
  _request: Request,
  context: { params: Promise<{ orgSlug: string }> }
) {
  const { orgSlug } = await context.params;
  if (orgSlug === DEMO_ORG_SLUG) {
    return Response.json(
      { name: DEMO_PROPERTY_NAME, slug: DEMO_ORG_SLUG, units: DEMO_BOOKING_UNITS },
      { headers: { "cache-control": "no-store" } }
    );
  }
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
  const rl = checkRateLimit({ key: `booking:${orgSlug}:${getClientIp(request)}`, limit: 10, windowMs: 60_000 });
  if (!rl.allowed) {
    return Response.json(
      { error: "Terlalu banyak permintaan booking dalam 1 menit. Silakan coba lagi sebentar." },
      { status: 429, headers: { "retry-after": String(rl.retryAfterSeconds) } }
    );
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

  if (orgSlug === DEMO_ORG_SLUG) {
    const unit = DEMO_BOOKING_UNITS.find((u) => u.id === body.unitId) ?? DEMO_BOOKING_UNITS[0];
    const nights = calculateNights(body.checkInDate, body.checkOutDate);
    const paymentOption: BookingPaymentOption = body.paymentOption === "dp_30" ? "dp_30" : "full";
    const totals = calculateBookingTotals({ unitPriceIdr: unit.priceIdr, nights, paymentOption });
    const bookingCode = buildBookingCode();
    return Response.json(
      {
        booking: {
          id: `demo-bk-${Date.now()}`,
          organizationId: "demo-org",
          unitId: unit.id,
          unitName: unit.name,
          bookingCode,
          guestName: body.guestName.trim(),
          guestEmail: body.guestEmail.trim(),
          guestWhatsapp: body.guestWhatsapp.trim(),
          checkInDate: body.checkInDate,
          checkOutDate: body.checkOutDate,
          nights,
          guestsCount: body.guestsCount ?? 2,
          paymentOption,
          totalAmountIdr: totals.totalAmountIdr,
          payableAmountIdr: totals.payableAmountIdr,
          dokuInvoiceNumber: bookingCode,
          dokuPaymentUrl: null,
          status: "pending",
          notes: body.notes ?? null,
          createdAt: new Date().toISOString(),
        },
      },
      { headers: { "cache-control": "no-store" } }
    );
  }

  const org = await findPublicOrgBySlug(orgSlug);
  if (!org) return Response.json({ error: "Properti tidak ditemukan." }, { status: 404 });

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
