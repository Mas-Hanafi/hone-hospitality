import { composeConciergeReply } from "@/lib/concierge";
import { DEMO_KB_ITEMS, DEMO_ORG_SLUG, DEMO_PROPERTY_NAME } from "@/lib/demo-hospitality";
import { createConciergeLead, findPublicOrgBySlug, listKbItems } from "@/lib/server/concierge-db";
import { checkRateLimit, getClientIp } from "@/lib/server/rate-limit";

export async function GET(
  _request: Request,
  context: { params: Promise<{ orgSlug: string }> }
) {
  const { orgSlug } = await context.params;
  if (orgSlug === DEMO_ORG_SLUG) {
    return Response.json(
      { name: DEMO_PROPERTY_NAME, slug: DEMO_ORG_SLUG, directBookingUrl: "/book/demo" },
      { headers: { "cache-control": "no-store" } }
    );
  }
  const org = await findPublicOrgBySlug(orgSlug);
  if (!org) {
    return Response.json({ error: "Concierge tidak ditemukan." }, { status: 404 });
  }
  return Response.json(
    {
      name: org.name,
      slug: org.slug,
      directBookingUrl: org.directBookingUrl,
    },
    { headers: { "cache-control": "no-store" } }
  );
}

export async function POST(
  request: Request,
  context: { params: Promise<{ orgSlug: string }> }
) {
  const { orgSlug } = await context.params;
  const rl = checkRateLimit({ key: `concierge:${orgSlug}:${getClientIp(request)}`, limit: 20, windowMs: 60_000 });
  if (!rl.allowed) {
    return Response.json(
      { error: "Terlalu banyak pesan dalam 1 menit. Silakan tunggu sebentar." },
      { status: 429, headers: { "retry-after": String(rl.retryAfterSeconds) } }
    );
  }
  const body = (await request.json().catch(() => null)) as {
    message?: string;
    guestName?: string;
  } | null;

  const message = (body?.message ?? "").trim().slice(0, 1000);
  if (!message) {
    return Response.json({ error: "Pesan tidak boleh kosong." }, { status: 400 });
  }

  if (orgSlug === DEMO_ORG_SLUG) {
    const result = composeConciergeReply({
      message,
      propertyName: DEMO_PROPERTY_NAME,
      directBookingUrl: "/book/demo",
      kbItems: DEMO_KB_ITEMS,
    });
    return Response.json(
      {
        reply: result.reply,
        grounded: result.grounded,
        needsHandoff: result.signals.needsHandoff,
        leadCaptured: Boolean(result.signals.contact),
      },
      { headers: { "cache-control": "no-store" } }
    );
  }

  const org = await findPublicOrgBySlug(orgSlug);
  if (!org) {
    return Response.json({ error: "Concierge tidak ditemukan." }, { status: 404 });
  }

  const kbItems = await listKbItems(org.id);
  const baseUrl = (process.env.APP_BASE_URL || "https://hone-seo-dashboard.vercel.app").replace(/\/$/, "");
  const bookingUrl = org.directBookingUrl || `${baseUrl}/book/${org.slug}`;
  const result = composeConciergeReply({
    message,
    propertyName: org.name,
    directBookingUrl: bookingUrl,
    whatsappNumber: org.whatsappNumber ?? undefined,
    kbItems,
  });

  let leadCaptured = false;
  if (result.signals.contact) {
    await createConciergeLead({
      organizationId: org.id,
      guestName: body?.guestName?.trim() || "Tamu Website",
      guestContact: result.signals.contact,
      checkInDate: result.signals.dateHint,
      guestsCount: result.signals.guestsCount,
      inquirySummary: message,
      channel: "web_widget",
      needsHandoff: result.signals.needsHandoff,
    });
    leadCaptured = true;
  }

  return Response.json(
    {
      reply: result.reply,
      grounded: result.grounded,
      needsHandoff: result.signals.needsHandoff,
      leadCaptured,
    },
    { headers: { "cache-control": "no-store" } }
  );
}
