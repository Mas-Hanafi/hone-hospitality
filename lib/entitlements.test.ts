import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkAiCreditLimit, checkPropertyLimit, clampAuditMaxPages, formatIdr } from "./entitlements.ts";

describe("H One SaaS tier entitlements & usage guard", () => {
  it("enforces property limits per tier", () => {
    assert.equal(checkPropertyLimit("free", 0).allowed, true);
    assert.equal(checkPropertyLimit("free", 1).allowed, false);
    assert.equal(checkPropertyLimit("pro", 2).allowed, true);
    assert.equal(checkPropertyLimit("pro", 3).allowed, false);
    assert.equal(checkPropertyLimit("group", 9).allowed, true);
  });

  it("enforces monthly AI credit limits per tier", () => {
    assert.equal(checkAiCreditLimit("free", 4).remaining, 1);
    assert.equal(checkAiCreditLimit("free", 5).allowed, false);
    assert.equal(checkAiCreditLimit("starter", 10).remaining, 20);
  });

  it("clamps requested crawl pages to tier maximum", () => {
    assert.equal(clampAuditMaxPages("free", 50), 5);
    assert.equal(clampAuditMaxPages("starter", 40), 40);
    assert.equal(clampAuditMaxPages("starter", 200), 50);
    assert.equal(clampAuditMaxPages("pro", 200), 200);
  });

  it("formats IDR prices cleanly", () => {
    assert.equal(formatIdr(0), "Rp 0");
    assert.ok(formatIdr(299000).startsWith("Rp 299"));
  });
});
