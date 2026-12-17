import crypto from "node:crypto";
import { checkNeonHealth } from "../lib/server/neon.ts";
import {
  buildDokuCheckoutPayload,
  buildInvoiceNumber,
  computeDokuDigest,
  DOKU_CHECKOUT_PATH,
  generateDokuSignature,
  getDokuBaseUrl,
} from "../lib/doku.ts";

const neon = await checkNeonHealth();
console.log("NEON_HEALTH:", JSON.stringify(neon));

const clientId = process.env.DOKU_CLIENT_ID?.trim();
const secretKey = process.env.DOKU_SECRET_KEY?.trim();
if (!clientId || !secretKey) {
  console.error("DOKU keys missing in env.");
  process.exit(1);
}

const invoiceNumber = buildInvoiceNumber("starter");
const payload = buildDokuCheckoutPayload({
  invoiceNumber,
  tier: "starter",
  customerName: "Drini Park Pilot",
  customerEmail: "pilot@drinipark.com",
  callbackUrl: "http://localhost:3000/",
});
const rawBody = JSON.stringify(payload);
const requestId = crypto.randomUUID();
const requestTimestamp = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
const signature = generateDokuSignature({
  clientId,
  requestId,
  requestTimestamp,
  requestTarget: DOKU_CHECKOUT_PATH,
  digest: computeDokuDigest(rawBody),
  secretKey,
});

const res = await fetch(`${getDokuBaseUrl()}${DOKU_CHECKOUT_PATH}`, {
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

const json = await res.json().catch(() => null);
console.log("DOKU_HTTP:", res.status);
console.log("DOKU_INVOICE:", invoiceNumber);
console.log("DOKU_PAYMENT_URL:", json?.response?.payment?.url ?? JSON.stringify(json));
if (!res.ok || !json?.response?.payment?.url) {
  process.exit(1);
}
