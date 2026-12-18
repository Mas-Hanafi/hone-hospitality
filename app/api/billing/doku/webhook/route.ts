import { HONE_SEO_PLANS, isDokuConfigured, verifyDokuWebhookSignature, type PlanTier } from "@/lib/doku";
import { confirmBookingByInvoice } from "@/lib/server/booking-db";
import { markDokuTransactionPaid } from "@/lib/server/neon";

const WEBHOOK_PATH = "/api/billing/doku/webhook";

type DokuWebhookPayload = {
  order?: { invoice_number?: string; amount?: number };
  transaction?: { status?: string };
};

function inferTierFromInvoice(invoiceNumber: string): PlanTier {
  const upper = invoiceNumber.toUpperCase();
  if (upper.includes("-GROUP-")) return "group";
  if (upper.includes("-PRO-")) return "pro";
  if (upper.includes("-STARTER-")) return "starter";
  return "starter";
}

export async function POST(request: Request) {
  if (!isDokuConfigured()) {
    return Response.json({ error: "DOKU is not configured." }, { status: 503 });
  }

  const rawBody = await request.text();
  const clientId = (request.headers.get("client-id") ?? "").trim();
  const expectedClientId = process.env.DOKU_CLIENT_ID!.trim();
  if (!clientId || clientId !== expectedClientId) {
    return Response.json({ error: "Invalid DOKU Client-Id." }, { status: 401 });
  }
  const requestId = request.headers.get("request-id") ?? "";
  const requestTimestamp = request.headers.get("request-timestamp") ?? "";
  const signatureHeader = request.headers.get("signature") ?? "";

  const valid = verifyDokuWebhookSignature({
    clientId,
    requestId,
    requestTimestamp,
    requestTarget: WEBHOOK_PATH,
    rawBody,
    signatureHeader,
    secretKey: process.env.DOKU_SECRET_KEY!.trim(),
  });

  if (!valid) {
    return Response.json({ error: "Invalid DOKU signature." }, { status: 401 });
  }

  let payload: DokuWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as DokuWebhookPayload;
  } catch {
    return Response.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const invoiceNumber = payload.order?.invoice_number?.trim();
  const status = payload.transaction?.status?.toUpperCase();

  if (!invoiceNumber) {
    return Response.json({ error: "Missing order.invoice_number." }, { status: 400 });
  }

  if (status === "SUCCESS") {
    if (invoiceNumber.toUpperCase().startsWith("HONE-BK-")) {
      const updated = await confirmBookingByInvoice(invoiceNumber);
      return Response.json({ ok: true, invoiceNumber, kind: "direct_booking", status, updated });
    }
    const tier = inferTierFromInvoice(invoiceNumber);
    const result = await markDokuTransactionPaid(invoiceNumber, HONE_SEO_PLANS[tier].limits, payload);
    return Response.json({ ok: true, invoiceNumber, kind: "subscription", status, updated: result.updated });
  }

  return Response.json({ ok: true, invoiceNumber, status: status ?? "UNKNOWN", updated: false });
}
