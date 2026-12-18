import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildWhatsAppHandoffUrl,
  buildWidgetEmbedCode,
  composeConciergeReply,
  extractLeadSignals,
  parseWhatsAppWebhook,
  searchKnowledgeBase,
  type KbItem,
} from "./concierge.ts";

const SAMPLE_KB: KbItem[] = [
  {
    id: "kb-1",
    organizationId: "org-1",
    category: "rates",
    title: "Harga Kamar & Vila 2027",
    content: "Ocean View Room mulai Rp 850.000/malam, Private Pool Villa mulai Rp 1.850.000/malam termasuk sarapan.",
    isActive: true,
  },
  {
    id: "kb-2",
    organizationId: "org-1",
    category: "sop",
    title: "Jam Check-in & Check-out",
    content: "Check-in mulai pukul 14.00 WIB dan check-out maksimal pukul 12.00 WIB.",
    isActive: true,
  },
  {
    id: "kb-3",
    organizationId: "org-1",
    category: "facilities",
    title: "Fasilitas Kolam & Restoran",
    content: "Tersedia infinity pool menghadap Pantai Drini, restoran seafood, Wi-Fi gratis, dan parkir luas.",
    isActive: true,
  },
];

describe("H One Concierge AI engine", () => {
  it("extracts WhatsApp contact, guest count, date hint, and handoff flag", () => {
    const signals = extractLeadSignals("Halo kak mau tanya paket wedding untuk 80 orang tanggal 2027-02-14, WA saya 081234567890");
    assert.equal(signals.contact, "081234567890");
    assert.equal(signals.guestsCount, 80);
    assert.equal(signals.dateHint, "2027-02-14");
    assert.equal(signals.needsHandoff, true);
  });

  it("retrieves matching KB items and composes a grounded reply with direct booking link", () => {
    const hits = searchKnowledgeBase("berapa harga villa private pool?", SAMPLE_KB);
    assert.equal(hits[0]?.id, "kb-1");

    const res = composeConciergeReply({
      message: "Berapa harga villa per malam?",
      propertyName: "Drini Park Resort",
      directBookingUrl: "https://drinipark.com/booking",
      kbItems: SAMPLE_KB,
    });
    assert.equal(res.grounded, true);
    assert.ok(res.reply.includes("Rp 1.850.000"));
    assert.ok(res.reply.includes("https://drinipark.com/booking"));
  });

  it("flags handoff cleanly when question is outside KB", () => {
    const res = composeConciergeReply({
      message: "Apakah boleh membawa helikopter pribadi?",
      propertyName: "Drini Park Resort",
      kbItems: SAMPLE_KB,
    });
    assert.equal(res.grounded, false);
    assert.equal(res.signals.needsHandoff, true);
  });

  it("builds valid WhatsApp handoff URL and widget embed iframe", () => {
    const wa = buildWhatsAppHandoffUrl("0812-3456-7890", "Halo Drini Park");
    assert.ok(wa.startsWith("https://wa.me/6281234567890?text="));

    const embed = buildWidgetEmbedCode("https://hone-seo-dashboard.vercel.app/", "drini-park");
    assert.ok(embed.includes("https://hone-seo-dashboard.vercel.app/concierge/drini-park"));
  });

  it("parses Meta WhatsApp Business Cloud API text webhook payloads", () => {
    const msgs = parseWhatsAppWebhook({
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: "123456789" },
                contacts: [{ profile: { name: "Budi Santoso" } }],
                messages: [{ from: "6281234567890", type: "text", text: { body: "Harga villa weekend?" } }],
              },
            },
          ],
        },
      ],
    });
    assert.equal(msgs.length, 1);
    assert.equal(msgs[0].from, "6281234567890");
    assert.equal(msgs[0].senderName, "Budi Santoso");
    assert.equal(msgs[0].text, "Harga villa weekend?");
    assert.equal(msgs[0].phoneNumberId, "123456789");
  });
});
