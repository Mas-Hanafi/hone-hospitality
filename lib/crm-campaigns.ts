export const GUEST_SOURCES = ["direct_booking", "concierge", "csv_import", "manual"] as const;
export type GuestSource = (typeof GUEST_SOURCES)[number];

export const GUEST_SEGMENTS = ["vip", "repeat_guest", "family", "corporate_mice", "wedding", "leisure"] as const;
export type GuestSegment = (typeof GUEST_SEGMENTS)[number];

export const CAMPAIGN_TEMPLATES = ["pre_arrival", "post_stay_review", "low_season_promo", "win_back", "custom"] as const;
export type CampaignTemplateType = (typeof CAMPAIGN_TEMPLATES)[number];

export const CAMPAIGN_CHANNELS = ["whatsapp", "email"] as const;
export type CampaignChannel = (typeof CAMPAIGN_CHANNELS)[number];

export const CAMPAIGN_STATUSES = ["draft", "scheduled", "sent"] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

export type GuestProfile = {
  id: string;
  organizationId: string;
  fullName: string;
  email: string | null;
  whatsapp: string | null;
  source: GuestSource;
  segment: GuestSegment;
  tags: string[];
  totalStays: number;
  totalSpendIdr: number;
  lastStayDate: string | null;
  preferences: string | null;
  createdAt: string;
};

export type HospitalityCampaign = {
  id: string;
  organizationId: string;
  name: string;
  templateType: CampaignTemplateType;
  channel: CampaignChannel;
  targetSegment: string;
  subject: string | null;
  messageBody: string;
  scheduledAt: string | null;
  status: CampaignStatus;
  recipientsCount: number;
  conversionsCount: number;
  sentAt: string | null;
  createdAt: string;
};

export function inferGuestSegment(params: {
  totalStays?: number;
  totalSpendIdr?: number;
  textHint?: string | null;
}): GuestSegment {
  const stays = params.totalStays ?? 0;
  const spend = params.totalSpendIdr ?? 0;
  const hint = (params.textHint ?? "").toLowerCase();

  if (spend >= 5_000_000 || stays >= 3) return "vip";
  if (/\b(wedding|nikah|honeymoon|lamaran)\b/i.test(hint)) return "wedding";
  if (/\b(corporate|mice|meeting|gathering|outing|kantor)\b/i.test(hint)) return "corporate_mice";
  if (stays >= 2) return "repeat_guest";
  if (/\b(family|keluarga|anak|kids|extra bed)\b/i.test(hint)) return "family";
  return "leisure";
}

export type ParsedCsvGuest = {
  fullName: string;
  email: string | null;
  whatsapp: string | null;
  segment: GuestSegment;
  preferences: string | null;
};

export function parseGuestsCsv(csvText: string): ParsedCsvGuest[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const delimiter = lines[0].includes(";") ? ";" : ",";
  const firstCells = lines[0].split(delimiter).map((c) => c.trim().replace(/^"|"$/g, "").toLowerCase());
  const hasHeader = firstCells.some((c) => /name|nama|email|whatsapp|phone|hp/.test(c));

  const idxName = hasHeader ? firstCells.findIndex((c) => /name|nama/.test(c)) : 0;
  const idxEmail = hasHeader ? firstCells.findIndex((c) => /email|mail/.test(c)) : 1;
  const idxWa = hasHeader ? firstCells.findIndex((c) => /wa|whatsapp|phone|hp|telp/.test(c)) : 2;
  const idxPref = hasHeader ? firstCells.findIndex((c) => /pref|note|catatan|tag/.test(c)) : 3;

  const dataLines = hasHeader ? lines.slice(1) : lines;
  const guests: ParsedCsvGuest[] = [];

  for (const line of dataLines) {
    const cols = line.split(delimiter).map((c) => c.trim().replace(/^"|"$/g, ""));
    const fullName = (cols[idxName >= 0 ? idxName : 0] ?? "").trim();
    const email = idxEmail >= 0 ? (cols[idxEmail] ?? "").trim() || null : null;
    const whatsapp = idxWa >= 0 ? (cols[idxWa] ?? "").trim() || null : null;
    const preferences = idxPref >= 0 ? (cols[idxPref] ?? "").trim() || null : null;

    if (!fullName || (!email && !whatsapp)) continue;
    guests.push({
      fullName: fullName.slice(0, 140),
      email,
      whatsapp,
      segment: inferGuestSegment({ textHint: preferences }),
      preferences,
    });
  }

  return guests;
}

export type CampaignTemplatePreset = {
  type: CampaignTemplateType;
  labelEn: string;
  labelId: string;
  defaultSubject: string;
  defaultBody: string;
  recommendedSegment: string;
};

export const HOSPITALITY_CAMPAIGN_TEMPLATES: Record<CampaignTemplateType, CampaignTemplatePreset> = {
  pre_arrival: {
    type: "pre_arrival",
    labelEn: "Pre-Arrival Welcome & Upsell",
    labelId: "Pre-Arrival & Upsell Layanan",
    defaultSubject: "Sampai jumpa di {{property_name}} — Info Check-in & Bonus Spesial",
    defaultBody:
      "Halo {{guest_name}}, kami menantikan kedatangan Anda di {{property_name}}! Check-in mulai pukul 14.00 WIB. Ingin tambah paket sarapan, spa, atau sunset dinner dengan harga spesial tamu langsung? Balas pesan ini atau cek: {{booking_url}}",
    recommendedSegment: "all",
  },
  post_stay_review: {
    type: "post_stay_review",
    labelEn: "Post-Stay Thank You & Google Review",
    labelId: "Post-Stay & Minta Ulasan Google",
    defaultSubject: "Terima kasih sudah menginap di {{property_name}}",
    defaultBody:
      "Halo {{guest_name}}, terima kasih telah memilih {{property_name}}. Jika pengalaman Anda menyenangkan, kami sangat berterima kasih atas ulasan singkat Anda di Google Maps. Sebagai apresiasi, gunakan kode REPEAT15 untuk kunjungan berikutnya di {{booking_url}}",
    recommendedSegment: "repeat_guest",
  },
  low_season_promo: {
    type: "low_season_promo",
    labelEn: "Low-Season Direct Staycation Promo",
    labelId: "Promo Low Season Direct Booking",
    defaultSubject: "Promo Weekday Hemat 20% Langsung di {{property_name}}",
    defaultBody:
      "Halo {{guest_name}}, khusus tamu terdaftar {{property_name}}! Nikmati diskon 20% + gratis sarapan untuk staycation weekday bulan ini tanpa komisi OTA. Cek ketersediaan langsung di: {{booking_url}}",
    recommendedSegment: "leisure",
  },
  win_back: {
    type: "win_back",
    labelEn: "Win-Back Past Guests",
    labelId: "Win-Back Tamu Lama",
    defaultSubject: "Kami rindu menyambut Anda kembali di {{property_name}}",
    defaultBody:
      "Halo {{guest_name}}, sudah lama sejak kunjungan terakhir Anda ke {{property_name}}. Kami punya tipe kamar & promo eksklusif tamu lama dengan jaminan harga terbaik langsung di: {{booking_url}}",
    recommendedSegment: "vip",
  },
  custom: {
    type: "custom",
    labelEn: "Custom Campaign",
    labelId: "Kampanye Kustom",
    defaultSubject: "Penawaran Spesial dari {{property_name}}",
    defaultBody: "Halo {{guest_name}}, ada penawaran spesial dari {{property_name}}. Info & booking langsung: {{booking_url}}",
    recommendedSegment: "all",
  },
};

export function renderCampaignMessage(
  template: string,
  vars: { guestName?: string; propertyName: string; bookingUrl: string }
): string {
  return template
    .replace(/\{\{guest_name\}\}/g, vars.guestName?.trim() || "Bapak/Ibu")
    .replace(/\{\{property_name\}\}/g, vars.propertyName.trim() || "H One Hospitality")
    .replace(/\{\{booking_url\}\}/g, vars.bookingUrl.trim());
}

export function filterGuestsBySegment(guests: GuestProfile[], targetSegment: string): GuestProfile[] {
  if (!targetSegment || targetSegment === "all") return guests;
  return guests.filter((g) => g.segment === targetSegment);
}

export function computeCampaignConversionRate(recipients: number, conversions: number): number {
  if (recipients <= 0 || conversions <= 0) return 0;
  return Math.round((conversions / recipients) * 1000) / 10;
}
