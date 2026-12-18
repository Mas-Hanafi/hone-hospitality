import crypto from "node:crypto";
import {
  buildDokuCheckoutPayload,
  buildInvoiceNumber,
  computeDokuDigest,
  DOKU_CHECKOUT_PATH,
  generateDokuSignature,
  getDokuBaseUrl,
  HONE_SEO_PLANS,
  isDokuConfigured,
  type PlanTier,
} from "@/lib/doku";
import { GoogleError } from "@/lib/server/google";
import { respond } from "@/lib/server/http";
import { recordPendingDokuTransaction } from "@/lib/server/neon";
import { resolveTenantContext } from "@/lib/server/tenant";

type CheckoutBody = {
  tier?: PlanTier;
  customerName?: string;
  customerEmail?: string;
};

export async function POST(request: Request) {
  return respond(request, async () => {
    if (!isDokuConfigured()) {
      throw new GoogleError("not_configured", "DOKU_CLIENT_ID dan DOKU_SECRET_KEY belum diatur di environment.");
    }

    const body = (await request.json().catch(() => null)) as CheckoutBody | null;
    const tier = body?.tier;
    if (!tier || tier === "free" || !(tier in HONE_SEO_PLANS)) {
      throw new GoogleError("invalid", "Pilih tier berbayar yang valid: starter, pro, atau group.");
    }
    const customerEmail = (body?.customerEmail ?? "").trim();
    if (!customerEmail || !customerEmail.includes("@")) {
      throw new GoogleError("invalid", "Masukkan email customer yang valid untuk invoice DOKU.");
    }

    const clientId = process.env.DOKU_CLIENT_ID!.trim();
    const secretKey = process.env.DOKU_SECRET_KEY!.trim();
    const baseUrl = (process.env.APP_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
    const invoiceNumber = buildInvoiceNumber(tier);
    const requestId = crypto.randomUUID();
    const requestTimestamp = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

    const payload = buildDokuCheckoutPayload({
      invoiceNumber,
      tier,
      customerName: body?.customerName ?? "H One Customer",
      customerEmail,
      callbackUrl: `${baseUrl}/`,
    });

    const rawBody = JSON.stringify(payload);
    const signature = generateDokuSignature({
      clientId,
      requestId,
      requestTimestamp,
      requestTarget: DOKU_CHECKOUT_PATH,
      digest: computeDokuDigest(rawBody),
      secretKey,
    });

    const dokuRes = await fetch(`${getDokuBaseUrl()}${DOKU_CHECKOUT_PATH}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Client-Id": clientId,
        "Request-Id": requestId,
        "Request-Timestamp": requestTimestamp,
        Signature: signature,
      },
      body: rawBody,
    });

    const dokuData = (await dokuRes.json().catch(() => null)) as {
      response?: { payment?: { url?: string } };
      error?: { message?: string };
    } | null;

    const paymentUrl = dokuData?.response?.payment?.url;
    if (!dokuRes.ok || !paymentUrl) {
      throw new GoogleError("doku_error", dokuData?.error?.message || "Gagal membuat link pembayaran DOKU Checkout.");
    }

    const tenant = await resolveTenantContext(request).catch(() => null);
    if (tenant?.activeOrg?.id) {
      await recordPendingDokuTransaction({
        organizationId: tenant.activeOrg.id,
        invoiceNumber,
        product: "seo",
        targetTier: tier,
        amountIdr: HONE_SEO_PLANS[tier].priceIdr,
        paymentUrl,
      });
    }

    return {
      invoiceNumber,
      paymentUrl,
      tier,
      amountIdr: HONE_SEO_PLANS[tier].priceIdr,
      currency: "IDR",
    };
  });
}
