export const KB_CATEGORIES = ["rates", "faq", "facilities", "promo", "sop", "location"] as const;
export type KbCategory = (typeof KB_CATEGORIES)[number];

export const LEAD_CHANNELS = ["web_widget", "whatsapp", "simulator"] as const;
export type LeadChannel = (typeof LEAD_CHANNELS)[number];

export const LEAD_STATUSES = ["new", "contacted", "booked", "closed"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export type KbItem = {
  id: string;
  organizationId: string;
  propertyId?: string | null;
  category: KbCategory;
  title: string;
  content: string;
  isActive: boolean;
  createdAt?: string;
};

export type ConciergeLead = {
  id: string;
  organizationId: string;
  propertyId?: string | null;
  guestName: string;
  guestContact: string;
  checkInDate?: string | null;
  guestsCount?: number | null;
  inquirySummary: string;
  channel: LeadChannel;
  status: LeadStatus;
  needsHandoff: boolean;
  createdAt: string;
};

export type LeadSignals = {
  contact: string | null;
  guestsCount: number | null;
  dateHint: string | null;
  needsHandoff: boolean;
  handoffReason?: string;
};

export type ConciergeReply = {
  reply: string;
  matchedKbIds: string[];
  matchedTitles: string[];
  signals: LeadSignals;
  grounded: boolean;
};

const STOPWORDS = new Set([
  "yang", "dan", "di", "ke", "dari", "untuk", "ada", "apa", "apakah", "bisa", "mau", "saya", "kami", "kak", "min",
  "the", "and", "for", "with", "is", "are", "can", "you", "your", "have", "any", "how", "much", "what",
]);

const CATEGORY_HINTS: { category: KbCategory; pattern: RegExp }[] = [
  { category: "rates", pattern: /\b(harga|tarif|rate|price|biaya|kamar|villa|vila|suite|per malam|night)\b/i },
  { category: "promo", pattern: /\b(promo|diskon|discount|voucher|paket|package|staycation|early bird)\b/i },
  { category: "facilities", pattern: /\b(fasilitas|kolam|pool|wifi|parkir|sarapan|breakfast|restoran|spa|gym|ac)\b/i },
  { category: "sop", pattern: /\b(check-?in|check-?out|cancel|batal|refund|dp|deposit|pet|hewan|extra bed)\b/i },
  { category: "location", pattern: /\b(lokasi|alamat|rute|jarak|bandara|stasiun|pantai|near|maps|arah)\b/i },
];

const HANDOFF_PATTERNS: { reason: string; pattern: RegExp }[] = [
  { reason: "Komplain / refund / pembatalan", pattern: /\b(komplain|complaint|refund|batal|cancel|kecewa|rusak)\b/i },
  { reason: "Permintaan rombongan / MICE / Wedding", pattern: /\b(wedding|nikah|rombongan|gathering|corporate|mice|meeting|ballroom|event besar)\b/i },
  { reason: "Minta bicara langsung dengan staf", pattern: /\b(resepsionis|receptionist|human|staf|staff|admin|cs|telepon balik)\b/i },
];

export function extractLeadSignals(message: string): LeadSignals {
  const phoneMatch = message.match(/(?:\+62|62|0)8\d{7,12}/);
  const emailMatch = message.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  const contact = phoneMatch?.[0] ?? emailMatch?.[0] ?? null;

  const paxMatch = message.match(/\b(\d{1,3})\s*(?:orang|org|pax|tamu|guests?|dewasa|adults?)\b/i);
  const guestsCount = paxMatch ? Number(paxMatch[1]) : null;

  const isoDate = message.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  const relativeDate = message.match(/\b(besok|lusa|weekend|akhir pekan|sabtu|minggu|\d{1,2}\s+(?:jan|feb|mar|apr|mei|may|jun|jul|agu|aug|sep|okt|oct|nov|des|dec)[a-z]*)\b/i);
  const dateHint = isoDate?.[1] ?? relativeDate?.[0] ?? null;

  let needsHandoff = false;
  let handoffReason: string | undefined;
  for (const rule of HANDOFF_PATTERNS) {
    if (rule.pattern.test(message)) {
      needsHandoff = true;
      handoffReason = rule.reason;
      break;
    }
  }

  return { contact, guestsCount, dateHint, needsHandoff, handoffReason };
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((tok) => tok.length >= 2 && !STOPWORDS.has(tok));
}

export function searchKnowledgeBase(query: string, items: KbItem[], limit = 3): KbItem[] {
  const active = items.filter((item) => item.isActive);
  if (!active.length) return [];

  const tokens = tokenize(query);
  const matchedCategories = new Set(
    CATEGORY_HINTS.filter((h) => h.pattern.test(query)).map((h) => h.category)
  );

  const scored = active.map((item) => {
    const titleLower = item.title.toLowerCase();
    const contentLower = item.content.toLowerCase();
    let score = 0;

    if (matchedCategories.has(item.category)) score += 3;
    for (const tok of tokens) {
      if (titleLower.includes(tok)) score += 3;
      if (contentLower.includes(tok)) score += 1;
    }
    return { item, score };
  });

  return scored
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.item);
}

export function composeConciergeReply(params: {
  message: string;
  propertyName: string;
  directBookingUrl?: string;
  whatsappNumber?: string;
  kbItems: KbItem[];
}): ConciergeReply {
  const signals = extractLeadSignals(params.message);
  const matches = searchKnowledgeBase(params.message, params.kbItems, 3);
  const prop = params.propertyName.trim() || "properti kami";

  if (!matches.length) {
    const fallbackLines = [
      `Halo! Terima kasih sudah menghubungi ${prop}.`,
      `Untuk pertanyaan ini, tim reservasi kami perlu mengecek detail terbarunya terlebih dahulu agar informasinya akurat.`,
    ];
    if (signals.dateHint || signals.guestsCount) {
      fallbackLines.push(
        `Kami mencatat rencana Anda${signals.dateHint ? ` (${signals.dateHint})` : ""}${signals.guestsCount ? ` untuk ${signals.guestsCount} tamu` : ""}.`
      );
    }
    fallbackLines.push(
      signals.contact
        ? `Tim kami akan segera menghubungi Anda di ${signals.contact}.`
        : `Silakan tinggalkan nomor WhatsApp atau email Anda agar tim reservasi kami bisa langsung membalas dengan penawaran terbaik.`
    );
    return {
      reply: fallbackLines.join("\n\n"),
      matchedKbIds: [],
      matchedTitles: [],
      signals: { ...signals, needsHandoff: true, handoffReason: signals.handoffReason ?? "Belum ada di Knowledge Base" },
      grounded: false,
    };
  }

  const snippetLines = matches.map((m) => `• **${m.title}**: ${m.content}`);
  const lines = [
    `Halo! Berikut informasi dari ${prop}:`,
    snippetLines.join("\n"),
  ];

  if (signals.needsHandoff) {
    lines.push(
      `Karena permintaan ini berkaitan dengan ${signals.handoffReason?.toLowerCase() ?? "kebutuhan khusus"}, tim resepsionis/sales kami siap membantu langsung.`
    );
  }
  if (params.directBookingUrl?.trim()) {
    lines.push(`Booking langsung (jaminan harga terbaik tanpa komisi OTA): ${params.directBookingUrl.trim()}`);
  }
  if (!signals.contact) {
    lines.push(`Mau dibantu cek ketersediaan? Balas dengan tanggal menginap, jumlah tamu, dan nomor WhatsApp Anda.`);
  }

  return {
    reply: lines.join("\n\n"),
    matchedKbIds: matches.map((m) => m.id),
    matchedTitles: matches.map((m) => m.title),
    signals,
    grounded: true,
  };
}

export function buildWhatsAppHandoffUrl(phone: string, prefillText: string): string {
  const digits = phone.replace(/[^0-9]/g, "");
  const normalized = digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(prefillText)}`;
}

export function buildWidgetEmbedCode(baseUrl: string, orgSlug: string): string {
  const cleanBase = baseUrl.replace(/\/$/, "");
  return `<!-- H One Concierge AI Widget -->\n<iframe src="${cleanBase}/concierge/${orgSlug}" title="H One Concierge AI" style="position:fixed;bottom:20px;right:20px;width:360px;height:520px;border:1px solid #d4dce8;border-radius:14px;box-shadow:0 16px 40px rgba(20,34,58,.18);z-index:9999;" loading="lazy"></iframe>`;
}

export type IncomingWhatsAppMessage = {
  from: string;
  senderName: string;
  text: string;
  phoneNumberId?: string;
};

/**
 * Extracts text messages from a Meta WhatsApp Business Cloud API webhook payload.
 */
export function parseWhatsAppWebhook(payload: unknown): IncomingWhatsAppMessage[] {
  if (!payload || typeof payload !== "object") return [];
  const entries = (payload as { entry?: unknown[] }).entry;
  if (!Array.isArray(entries)) return [];

  const results: IncomingWhatsAppMessage[] = [];
  for (const entry of entries) {
    const changes = (entry as { changes?: unknown[] })?.changes;
    if (!Array.isArray(changes)) continue;
    for (const change of changes) {
      const value = (change as { value?: Record<string, unknown> })?.value;
      if (!value || typeof value !== "object") continue;
      const phoneNumberId =
        typeof (value.metadata as { phone_number_id?: unknown } | undefined)?.phone_number_id === "string"
          ? (value.metadata as { phone_number_id: string }).phone_number_id
          : undefined;

      const contacts = Array.isArray(value.contacts) ? value.contacts : [];
      const contactName =
        typeof (contacts[0] as { profile?: { name?: unknown } } | undefined)?.profile?.name === "string"
          ? (contacts[0] as { profile: { name: string } }).profile.name
          : "Tamu WhatsApp";

      const messages = Array.isArray(value.messages) ? value.messages : [];
      for (const msg of messages) {
        const m = msg as { from?: unknown; type?: unknown; text?: { body?: unknown } };
        if (m.type === "text" && typeof m.from === "string" && typeof m.text?.body === "string" && m.text.body.trim()) {
          results.push({
            from: m.from.trim(),
            senderName: contactName,
            text: m.text.body.trim(),
            phoneNumberId,
          });
        }
      }
    }
  }
  return results;
}
