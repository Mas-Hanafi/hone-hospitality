import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeCampaignConversionRate,
  filterGuestsBySegment,
  HOSPITALITY_CAMPAIGN_TEMPLATES,
  inferGuestSegment,
  parseGuestsCsv,
  renderCampaignMessage,
  type GuestProfile,
} from "./crm-campaigns.ts";

describe("H One Guest CRM & Campaigns engine", () => {
  it("infers guest segments from stays, spend, and inquiry hints", () => {
    assert.equal(inferGuestSegment({ totalStays: 3, totalSpendIdr: 2000000 }), "vip");
    assert.equal(inferGuestSegment({ totalStays: 1, totalSpendIdr: 6000000 }), "vip");
    assert.equal(inferGuestSegment({ totalStays: 2, totalSpendIdr: 1500000 }), "repeat_guest");
    assert.equal(inferGuestSegment({ textHint: "Paket intimate wedding 50 pax" }), "wedding");
    assert.equal(inferGuestSegment({ textHint: "Corporate outing kantor" }), "corporate_mice");
    assert.equal(inferGuestSegment({ textHint: "Extra bed untuk anak" }), "family");
    assert.equal(inferGuestSegment({ textHint: "Weekend stay" }), "leisure");
  });

  it("parses CSV guest imports with comma or semicolon delimiters", () => {
    const csv = "Nama;Email;WhatsApp;Catatan\nBudi Santoso;budi@mail.com;081234567890;Family extra bed\nSiti Rahma;;081987654321;Wedding inquiry\nEmptyRow;;;";
    const parsed = parseGuestsCsv(csv);
    assert.equal(parsed.length, 2);
    assert.equal(parsed[0].fullName, "Budi Santoso");
    assert.equal(parsed[0].segment, "family");
    assert.equal(parsed[1].segment, "wedding");
  });

  it("renders hospitality campaign templates and calculates conversion rates", () => {
    const rendered = renderCampaignMessage(HOSPITALITY_CAMPAIGN_TEMPLATES.low_season_promo.defaultBody, {
      guestName: "Budi",
      propertyName: "Drini Park Resort",
      bookingUrl: "https://hone-seo-dashboard.vercel.app/book/drini-park",
    });
    assert.ok(rendered.includes("Halo Budi"));
    assert.ok(rendered.includes("Drini Park Resort"));
    assert.ok(rendered.includes("/book/drini-park"));

    const sampleGuests: GuestProfile[] = [
      { id: "1", organizationId: "o", fullName: "A", email: null, whatsapp: "0811", source: "manual", segment: "vip", tags: [], totalStays: 3, totalSpendIdr: 7000000, lastStayDate: null, preferences: null, createdAt: "" },
      { id: "2", organizationId: "o", fullName: "B", email: null, whatsapp: "0812", source: "manual", segment: "family", tags: [], totalStays: 1, totalSpendIdr: 900000, lastStayDate: null, preferences: null, createdAt: "" },
    ];
    assert.equal(filterGuestsBySegment(sampleGuests, "all").length, 2);
    assert.equal(filterGuestsBySegment(sampleGuests, "vip").length, 1);
    assert.equal(computeCampaignConversionRate(20, 3), 15);
  });
});
