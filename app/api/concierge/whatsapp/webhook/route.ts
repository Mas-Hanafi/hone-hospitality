import { createHmac, timingSafeEqual } from "node:crypto";
import { composeConciergeReply, parseWhatsAppWebhook } from "@/lib/concierge";
import {
  createConciergeLead,
  findFirstPublicOrg,
  findPublicOrgBySlug,
  listKbItems,
} from "@/lib/server/concierge-db";

function verifyMetaSignature(rawBody: string, signatureHeader: string, appSecret: string): boolean {
  if (!signatureHeader.startsWith("sha256=")) return false;
  const expected = `sha256=${createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex")}`;
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signatureHeader.trim(), "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Meta WhatsApp Business Cloud API webhook verification challenge.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");
  const expectedToken = process.env.WHATSAPP_VERIFY_TOKEN?.trim();

  if (mode === "subscribe" && expectedToken && token === expectedToken && challenge) {
    return new Response(challenge, { status: 200, headers: { "content-type": "text/plain" } });
  }
  return Response.json({ error: "Webhook verification failed." }, { status: 403 });
}

/**
 * Receives incoming WhatsApp messages, replies from Neon KB, and records guest leads.
 */
export async function POST(request: Request) {
  const appSecret = process.env.WHATSAPP_APP_SECRET?.trim();
  if (!appSecret) {
    return Response.json({ error: "WhatsApp webhook secret is not configured." }, { status: 503 });
  }

  const rawBody = await request.text();
  const sig = request.headers.get("x-hub-signature-256") ?? "";
  if (!verifyMetaSignature(rawBody, sig, appSecret)) {
    return Response.json({ error: "Invalid Meta webhook signature." }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return Response.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const messages = parseWhatsAppWebhook(payload);
  if (!messages.length) {
    return Response.json({ ok: true, processed: 0 });
  }

  const orgSlug = new URL(request.url).searchParams.get("org")?.trim();
  const org = orgSlug ? await findPublicOrgBySlug(orgSlug) : await findFirstPublicOrg();
  if (!org) {
    return Response.json({ ok: true, processed: 0, note: "No organization configured." });
  }

  const kbItems = await listKbItems(org.id);
  const baseUrl = (process.env.APP_BASE_URL || "https://hone-seo-dashboard.vercel.app").replace(/\/$/, "");
  const bookingUrl = org.directBookingUrl || `${baseUrl}/book/${org.slug}`;
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const defaultPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();

  let processed = 0;
  for (const msg of messages) {
    const result = composeConciergeReply({
      message: msg.text,
      propertyName: org.name,
      directBookingUrl: bookingUrl,
      whatsappNumber: org.whatsappNumber ?? undefined,
      kbItems,
    });

    await createConciergeLead({
      organizationId: org.id,
      guestName: msg.senderName,
      guestContact: msg.from,
      checkInDate: result.signals.dateHint,
      guestsCount: result.signals.guestsCount,
      inquirySummary: msg.text,
      channel: "whatsapp",
      needsHandoff: result.signals.needsHandoff,
    });

    const phoneId = msg.phoneNumberId || defaultPhoneId;
    if (accessToken && phoneId) {
      await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: msg.from,
          type: "text",
          text: { body: result.reply.replace(/\*\*/g, "") },
        }),
      }).catch((err) => console.error("WhatsApp reply failed:", err));
    }
    processed++;
  }

  return Response.json({ ok: true, processed });
}
