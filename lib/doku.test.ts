import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildDokuCheckoutPayload,
  buildInvoiceNumber,
  computeDokuDigest,
  generateDokuSignature,
  getDokuBaseUrl,
  HONE_SEO_PLANS,
  verifyDokuWebhookSignature,
} from "./doku.ts";

describe("DOKU Jokul billing & signature engine", () => {
  it("computes deterministic SHA-256 digest and verifies HMAC-SHA256 webhook signature", () => {
    const rawBody = JSON.stringify({ order: { invoice_number: "HONE-SEO-STARTER-001", amount: 299000 }, transaction: { status: "SUCCESS" } });
    const clientId = "BRN-0209-123456";
    const requestId = "req-12345";
    const requestTimestamp = "2026-12-17T14:00:00Z";
    const requestTarget = "/api/billing/doku/webhook";
    const secretKey = "SK-test-secret-key";

    const digest = computeDokuDigest(rawBody);
    const sig = generateDokuSignature({
      clientId,
      requestId,
      requestTimestamp,
      requestTarget,
      digest,
      secretKey,
    });

    assert.ok(sig.startsWith("HMACSHA256="));
    assert.equal(
      verifyDokuWebhookSignature({
        clientId,
        requestId,
        requestTimestamp,
        requestTarget,
        rawBody,
        signatureHeader: sig,
        secretKey,
      }),
      true
    );

    // Tampered body must fail verification
    assert.equal(
      verifyDokuWebhookSignature({
        clientId,
        requestId,
        requestTimestamp,
        requestTarget,
        rawBody: rawBody.replace("299000", "1000"),
        signatureHeader: sig,
        secretKey,
      }),
      false
    );
  });

  it("builds valid DOKU checkout payload and selects sandbox vs production host", () => {
    assert.equal(getDokuBaseUrl("sandbox"), "https://api-sandbox.doku.com");
    assert.equal(getDokuBaseUrl("production"), "https://api.doku.com");

    const invoice = buildInvoiceNumber("pro", new Date("2026-12-17T14:00:00Z"));
    assert.ok(invoice.startsWith("HONE-SEO-PRO-20261217140000-"));

    const payload = buildDokuCheckoutPayload({
      invoiceNumber: invoice,
      tier: "pro",
      customerName: "Drini Park Resort",
      customerEmail: "owner@drinipark.com",
      callbackUrl: "https://hone-seo.app/#settings",
    });

    assert.equal(payload.order.amount, HONE_SEO_PLANS.pro.priceIdr);
    assert.equal(payload.order.currency, "IDR");
    assert.equal(payload.customer.email, "owner@drinipark.com");
  });
});
