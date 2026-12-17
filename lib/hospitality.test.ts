import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildEventSchema,
  buildFaqSchema,
  buildLodgingSchema,
  buildOfferSchema,
  classifyHospitalityKeyword,
  clusterHospitalityKeywords,
  GBP_CHECKLIST_ITEMS,
  scoreGbpChecklist,
} from "./hospitality.ts";
import type { Keyword } from "./workspace.ts";

function makeKeyword(id: string, term: string): Keyword {
  return {
    id,
    siteId: "site-1",
    term,
    intent: "Informational",
    cluster: "Uncategorized",
    priority: "Medium",
    createdAt: "2026-12-17T00:00:00.000Z",
  };
}

describe("hospitality keyword intent clusterer", () => {
  it("classifies Indonesian and English hospitality queries into accurate buckets", () => {
    assert.equal(classifyHospitalityKeyword(makeKeyword("1", "villa private pool gunungkidul")).intentId, "rooms_villas");
    assert.equal(classifyHospitalityKeyword(makeKeyword("2", "paket intimate wedding pantai drini")).intentId, "wedding_celebration");
    assert.equal(classifyHospitalityKeyword(makeKeyword("3", "venue corporate gathering jogja")).intentId, "mice_events");
    assert.equal(classifyHospitalityKeyword(makeKeyword("4", "harga drini park traveloka")).intentId, "direct_booking_price");
    assert.equal(classifyHospitalityKeyword(makeKeyword("4", "harga drini park traveloka")).otaRisk, true);
    assert.equal(classifyHospitalityKeyword(makeKeyword("5", "resort dekat pantai drini")).intentId, "location_near_me");
    assert.equal(classifyHospitalityKeyword(makeKeyword("6", "best family beach hotels")).intentId, "staycation_leisure");
    assert.equal(classifyHospitalityKeyword(makeKeyword("7", "sunset beach club dining")).intentId, "fb_spa");
  });

  it("clusters keywords and counts OTA leakage risks", () => {
    const clusters = clusterHospitalityKeywords([
      makeKeyword("1", "harga resort drini park agoda"),
      makeKeyword("2", "promo booking langsung resort"),
      makeKeyword("3", "paket wedding pantai"),
    ]);
    assert.equal(clusters[0].intent.id, "direct_booking_price");
    assert.equal(clusters[0].keywords.length, 2);
    assert.equal(clusters[0].otaRiskCount, 1);
  });
});

describe("hospitality JSON-LD schema builders", () => {
  it("builds valid Resort JSON-LD with ReserveAction and geo coordinates", () => {
    const result = buildLodgingSchema({
      schemaType: "Resort",
      name: "Drini Park Resort",
      description: "Coastal resort overlooking Drini Beach in Gunungkidul.",
      url: "drinipark.com",
      directBookingUrl: "https://drinipark.com/booking",
      telephone: "+62-812-0000-1111",
      streetAddress: "Jl. Pantai Drini, Tanjungsari",
      city: "Gunungkidul",
      region: "DI Yogyakarta",
      postalCode: "55881",
      countryCode: "ID",
      priceRange: "Rp 850.000 - Rp 2.500.000",
      starRating: "4",
      latitude: "-8.1384",
      longitude: "110.5776",
      amenities: ["Private Pool", "Free Wi-Fi", "Ocean View Restaurant"],
    });
    assert.equal(result.errors.length, 0);
    assert.equal(result.warnings.length, 0);
    assert.equal(result.score, 100);
    assert.equal(result.jsonLd["@type"], "Resort");
    assert.ok(result.scriptTag.includes('"@type": "ReserveAction"'));
  });

  it("flags missing required fields on Lodging, FAQ, Offer, and Event schemas", () => {
    const emptyLodging = buildLodgingSchema({ schemaType: "Hotel", name: "", description: "", url: "" });
    assert.ok(emptyLodging.errors.length >= 2);
    assert.ok(emptyLodging.score < 50);

    const faq = buildFaqSchema([
      { question: "Jam check-in?", answer: "Check-in mulai pukul 14.00 WIB." },
      { question: "Apakah ada sarapan?", answer: "Ya, sarapan gratis untuk booking langsung." },
      { question: "Apakah dekat pantai?", answer: "Hanya 2 menit jalan kaki ke Pantai Drini." },
    ]);
    assert.equal(faq.errors.length, 0);
    assert.equal(faq.score, 100);

    const offer = buildOfferSchema({
      name: "Weekend Staycation Package",
      description: "2 nights + breakfast",
      url: "https://drinipark.com/packages/weekend",
      price: "1650000",
      currency: "IDR",
      validThrough: "2027-03-31",
      sellerName: "Drini Park Resort",
    });
    assert.equal(offer.errors.length, 0);
    assert.equal(offer.score, 100);

    const event = buildEventSchema({
      name: "Sunset Acoustic Night",
      description: "Live coastal music and BBQ dinner",
      startDate: "2027-01-15",
      locationName: "Drini Park Deck",
      city: "Gunungkidul",
      url: "https://drinipark.com/events/sunset",
      price: "150000",
      currency: "IDR",
    });
    assert.equal(event.errors.length, 0);
    assert.equal(event.score, 100);
  });
});

describe("Local SEO & GBP readiness scorecard", () => {
  it("scores 0% when empty and 100% when all items are completed", () => {
    const empty = scoreGbpChecklist({});
    assert.equal(empty.score, 0);
    assert.equal(empty.grade, "needs_work");
    assert.equal(empty.nextPriorityItems.length, 3);

    const allDone = Object.fromEntries(GBP_CHECKLIST_ITEMS.map((item) => [item.key, true]));
    const full = scoreGbpChecklist(allDone);
    assert.equal(full.score, 100);
    assert.equal(full.grade, "excellent");
    assert.equal(full.nextPriorityItems.length, 0);
  });
});
