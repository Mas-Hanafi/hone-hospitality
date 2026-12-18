import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildBookingCode,
  buildDokuBookingCheckoutPayload,
  buildPublicBookingUrl,
  calculateBookingTotals,
  calculateNights,
  checkUnitAvailability,
} from "./booking.ts";

describe("H One Direct Booking engine", () => {
  it("calculates nights, full vs 30% DP totals, and estimated OTA commission saved", () => {
    assert.equal(calculateNights("2027-02-14", "2027-02-16"), 2);
    assert.equal(calculateNights("2027-02-14", "2027-02-14"), 1);

    const full = calculateBookingTotals({ unitPriceIdr: 1000000, nights: 2, paymentOption: "full" });
    assert.equal(full.totalAmountIdr, 2000000);
    assert.equal(full.payableAmountIdr, 2000000);
    assert.equal(full.estimatedOtaSavedIdr, 360000);

    const dp = calculateBookingTotals({ unitPriceIdr: 1000000, nights: 2, paymentOption: "dp_30" });
    assert.equal(dp.totalAmountIdr, 2000000);
    assert.equal(dp.payableAmountIdr, 600000);
  });

  it("checks unit availability accurately to prevent overbooking", () => {
    assert.deepEqual(checkUnitAvailability(3, 2), { available: true, remainingUnits: 1 });
    assert.deepEqual(checkUnitAvailability(3, 3), { available: false, remainingUnits: 0 });
  });

  it("builds DOKU-safe booking checkout payloads without invalid characters", () => {
    const code = buildBookingCode(new Date("2027-02-10T10:00:00Z"));
    assert.ok(code.startsWith("HONE-BK-20270210100000-"));

    const payload = buildDokuBookingCheckoutPayload({
      bookingCode: code,
      unitName: "Private Pool Villa — Ocean View!",
      nights: 2,
      paymentOption: "dp_30",
      payableAmountIdr: 990000,
      guestName: "Siti Rahma",
      guestEmail: "siti@example.com",
      callbackUrl: "https://hone-seo-dashboard.vercel.app/book/drini-park#done",
    });

    assert.equal(payload.order.amount, 990000);
    assert.equal(payload.order.callback_url, "https://hone-seo-dashboard.vercel.app/book/drini-park");
    assert.ok(!payload.order.line_items[0].name.includes("—"));
    assert.equal(
      buildPublicBookingUrl("https://hone-seo-dashboard.vercel.app/", "drini-park"),
      "https://hone-seo-dashboard.vercel.app/book/drini-park"
    );
  });
});
