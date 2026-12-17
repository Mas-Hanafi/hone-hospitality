import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export type PlanTier = "free" | "starter" | "pro" | "group";
export type HoneProduct = "seo" | "concierge" | "booking" | "crm" | "campaigns";

export type PlanDefinition = {
  tier: PlanTier;
  name: string;
  priceIdr: number;
  limits: {
    max_properties: number;
    max_audit_urls: number;
    max_ai_credits_monthly: number;
  };
};

export const HONE_SEO_PLANS: Record<PlanTier, PlanDefinition> = {
  free: {
    tier: "free",
    name: "H One Hospitality - Free Pilot",
    priceIdr: 0,
    limits: { max_properties: 1, max_audit_urls: 5, max_ai_credits_monthly: 5 },
  },
  starter: {
    tier: "starter",
    name: "H One Hospitality - Starter",
    priceIdr: 299000,
    limits: { max_properties: 1, max_audit_urls: 50, max_ai_credits_monthly: 30 },
  },
  pro: {
    tier: "pro",
    name: "H One Hospitality - Pro",
    priceIdr: 699000,
    limits: { max_properties: 3, max_audit_urls: 250, max_ai_credits_monthly: 150 },
  },
  group: {
    tier: "group",
    name: "H One Hospitality - Multi-Property Group",
    priceIdr: 1499000,
    limits: { max_properties: 10, max_audit_urls: 1000, max_ai_credits_monthly: 500 },
  },
};

export const DOKU_CHECKOUT_PATH = "/checkout/v1/payment";

export function getDokuBaseUrl(env = process.env.DOKU_ENV): string {
  return env?.toLowerCase() === "production"
    ? "https://api.doku.com"
    : "https://api-sandbox.doku.com";
}

export function isDokuConfigured(): boolean {
  return Boolean(process.env.DOKU_CLIENT_ID?.trim() && process.env.DOKU_SECRET_KEY?.trim());
}

/**
 * Computes base64-encoded SHA-256 Digest required by DOKU Jokul API.
 */
export function computeDokuDigest(rawBody: string): string {
  return createHash("sha256").update(rawBody, "utf8").digest("base64");
}

/**
 * Generates DOKU Jokul HMAC-SHA256 Signature header value (`HMACSHA256=...`).
 */
export function generateDokuSignature(params: {
  clientId: string;
  requestId: string;
  requestTimestamp: string;
  requestTarget: string;
  digest?: string;
  secretKey: string;
}): string {
  const lines = [
    `Client-Id:${params.clientId}`,
    `Request-Id:${params.requestId}`,
    `Request-Timestamp:${params.requestTimestamp}`,
    `Request-Target:${params.requestTarget}`,
  ];
  if (params.digest !== undefined) {
    lines.push(`Digest:${params.digest}`);
  }
  const component = lines.join("\n");
  const hmac = createHmac("sha256", params.secretKey).update(component, "utf8").digest("base64");
  return `HMACSHA256=${hmac}`;
}

/**
 * Timing-safe verification of incoming DOKU webhook signature.
 */
export function verifyDokuWebhookSignature(params: {
  clientId: string;
  requestId: string;
  requestTimestamp: string;
  requestTarget: string;
  rawBody: string;
  signatureHeader: string;
  secretKey: string;
}): boolean {
  if (!params.signatureHeader || !params.secretKey || !params.clientId) return false;
  const expected = generateDokuSignature({
    clientId: params.clientId,
    requestId: params.requestId,
    requestTimestamp: params.requestTimestamp,
    requestTarget: params.requestTarget,
    digest: computeDokuDigest(params.rawBody),
    secretKey: params.secretKey,
  });
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(params.signatureHeader.trim(), "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

export function buildInvoiceNumber(tier: PlanTier, now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:T.Z]/g, "").slice(0, 14);
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `HONE-SEO-${tier.toUpperCase()}-${stamp}-${rand}`;
}

export function buildDokuCheckoutPayload(input: {
  invoiceNumber: string;
  tier: Exclude<PlanTier, "free">;
  customerName: string;
  customerEmail: string;
  callbackUrl: string;
  dueMinutes?: number;
}) {
  const plan = HONE_SEO_PLANS[input.tier];
  return {
    order: {
      amount: plan.priceIdr,
      invoice_number: input.invoiceNumber,
      currency: "IDR",
      callback_url: input.callbackUrl,
      line_items: [
        {
          name: `${plan.name} (Monthly)`,
          price: plan.priceIdr,
          quantity: 1,
        },
      ],
    },
    payment: {
      payment_due_date: input.dueMinutes ?? 60,
    },
    customer: {
      name: input.customerName.trim() || "H One Customer",
      email: input.customerEmail.trim(),
    },
  };
}
