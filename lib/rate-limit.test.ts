import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkRateLimit, clearRateLimitStore, getClientIp } from "./server/rate-limit.ts";

describe("public endpoint rate limiter", () => {
  it("allows requests within window and blocks once limit is exceeded", () => {
    clearRateLimitStore();
    const base = 1_700_000_000_000;

    assert.equal(checkRateLimit({ key: "k1", limit: 2, windowMs: 60_000, now: base }).allowed, true);
    assert.equal(checkRateLimit({ key: "k1", limit: 2, windowMs: 60_000, now: base + 1000 }).allowed, true);

    const blocked = checkRateLimit({ key: "k1", limit: 2, windowMs: 60_000, now: base + 2000 });
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSeconds >= 58);

    // After window passes, requests are allowed again
    assert.equal(checkRateLimit({ key: "k1", limit: 2, windowMs: 60_000, now: base + 61_000 }).allowed, true);
  });

  it("extracts first IP from x-forwarded-for header", () => {
    const req = new Request("https://example.com", {
      headers: { "x-forwarded-for": "203.0.113.10, 10.0.0.1" },
    });
    assert.equal(getClientIp(req), "203.0.113.10");
  });
});
