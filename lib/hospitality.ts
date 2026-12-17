import type { Keyword } from "./workspace";

export type HospitalityIntentId =
  | "rooms_villas"
  | "staycation_leisure"
  | "location_near_me"
  | "mice_events"
  | "wedding_celebration"
  | "fb_spa"
  | "direct_booking_price"
  | "general";

export type HospitalityIntentMeta = {
  id: HospitalityIntentId;
  labelEn: string;
  labelId: string;
  clusterName: string;
  defaultIntent: Keyword["intent"];
  ctaAngleEn: string;
  ctaAngleId: string;
};

export const HOSPITALITY_INTENTS: Record<HospitalityIntentId, HospitalityIntentMeta> = {
  rooms_villas: {
    id: "rooms_villas",
    labelEn: "Rooms, Suites & Villas",
    labelId: "Kamar, Suite & Vila",
    clusterName: "Hospitality: Rooms & Villas",
    defaultIntent: "Commercial",
    ctaAngleEn: "Highlight room types, private amenities, and direct-booking perks.",
    ctaAngleId: "Tonjolkan tipe kamar, fasilitas unggulan, dan keuntungan booking langsung.",
  },
  staycation_leisure: {
    id: "staycation_leisure",
    labelEn: "Staycation & Leisure",
    labelId: "Staycation & Liburan",
    clusterName: "Hospitality: Staycation & Leisure",
    defaultIntent: "Informational",
    ctaAngleEn: "Pair weekend itinerary ideas with an easy direct stay package.",
    ctaAngleId: "Padukan panduan itinerary liburan dengan paket menginap langsung.",
  },
  location_near_me: {
    id: "location_near_me",
    labelEn: "Location & Near Me",
    labelId: "Lokasi & Terdekat",
    clusterName: "Hospitality: Location & Near Me",
    defaultIntent: "Commercial",
    ctaAngleEn: "Capture local map & destination searches with clear directions and distance.",
    ctaAngleId: "Tangkap pencarian lokal & Maps dengan panduan rute, jarak, dan landmark.",
  },
  mice_events: {
    id: "mice_events",
    labelEn: "MICE, Meeting & Corporate",
    labelId: "MICE, Meeting & Gathering",
    clusterName: "Hospitality: MICE & Corporate",
    defaultIntent: "Commercial",
    ctaAngleEn: "Include room capacity, AV equipment, and fast WhatsApp quotation CTA.",
    ctaAngleId: "Sertakan kapasitas ruangan, fasilitas AV, dan CTA penawaran cepat via WhatsApp.",
  },
  wedding_celebration: {
    id: "wedding_celebration",
    labelEn: "Wedding & Celebrations",
    labelId: "Wedding & Acara Spesial",
    clusterName: "Hospitality: Wedding & Celebrations",
    defaultIntent: "Commercial",
    ctaAngleEn: "Showcase venue ambiance, guest capacity, and downloadable wedding brochure.",
    ctaAngleId: "Tampilkan suasana venue, kapasitas tamu, dan tombol brosur paket wedding.",
  },
  fb_spa: {
    id: "fb_spa",
    labelEn: "Dining, F&B & Spa",
    labelId: "Restoran, F&B & Spa",
    clusterName: "Hospitality: Dining & Spa",
    defaultIntent: "Informational",
    ctaAngleEn: "Feature signature menus, sunset hours, and table/spa reservation links.",
    ctaAngleId: "Tampilkan menu andalan, jam buka, dan link reservasi meja atau spa.",
  },
  direct_booking_price: {
    id: "direct_booking_price",
    labelEn: "Rates, Promo & Direct vs OTA",
    labelId: "Harga, Promo & Direct vs OTA",
    clusterName: "Hospitality: Direct Booking & Promo",
    defaultIntent: "Transactional",
    ctaAngleEn: "Defend against OTA commission with best-rate guarantee and direct perks.",
    ctaAngleId: "Lawan komisi OTA dengan jaminan harga terbaik & bonus booking langsung.",
  },
  general: {
    id: "general",
    labelEn: "General Hospitality",
    labelId: "Hospitality Umum",
    clusterName: "Hospitality: General",
    defaultIntent: "Informational",
    ctaAngleEn: "Connect informational readers to your property highlights.",
    ctaAngleId: "Hubungkan pembaca informasi ke keunggulan properti Anda.",
  },
};

const INTENT_RULES: { id: HospitalityIntentId; patterns: RegExp[] }[] = [
  {
    id: "wedding_celebration",
    patterns: [/\bwedding\b/i, /\bnikah\b/i, /\bpernikahan\b/i, /\bresepsi\b/i, /\blamaran\b/i, /\bengagement\b/i, /\bhoneymoon\b/i, /\bbulan madu\b/i],
  },
  {
    id: "mice_events",
    patterns: [/\bmice\b/i, /\bmeeting\b/i, /\bgathering\b/i, /\bouting\b/i, /\bcorporate\b/i, /\bconference\b/i, /\bballroom\b/i, /\bseminar\b/i, /\bworkshop\b/i, /\brapat\b/i],
  },
  {
    id: "direct_booking_price",
    patterns: [/\btraveloka\b/i, /\btiket\.?com\b/i, /\bagoda\b/i, /\bbooking\.?com\b/i, /\bexpedia\b/i, /\bpegipegi\b/i, /\bpromo\b/i, /\bharga\b/i, /\btarif\b/i, /\bprice\b/i, /\brate\b/i, /\bbooking\b/i, /\breservasi\b/i, /\bvoucher\b/i, /\bdiscount\b/i, /\bdiskon\b/i],
  },
  {
    id: "fb_spa",
    patterns: [/\brestoran\b/i, /\brestaurant\b/i, /\bcafe\b/i, /\bdining\b/i, /\bbreakfast\b/i, /\bdinner\b/i, /\bspa\b/i, /\bmassage\b/i, /\bbeach club\b/i, /\bpool bar\b/i, /\bkuliner\b/i, /\bmakan\b/i],
  },
  {
    id: "rooms_villas",
    patterns: [/\bvilla\b/i, /\bvila\b/i, /\bkamar\b/i, /\broom\b/i, /\bsuite\b/i, /\bglamping\b/i, /\bcabin\b/i, /\bcottage\b/i, /\bprivate pool\b/i, /\bdeluxe\b/i, /\bpenginapan\b/i],
  },
  {
    id: "location_near_me",
    patterns: [/\bnear me\b/i, /\bterdekat\b/i, /\bdekat\b/i, /\blokasi\b/i, /\balamat\b/i, /\brute\b/i, /\bdi\s+[a-z]{3,}/i, /\bin\s+[a-z]{3,}/i, /\bmaps\b/i, /\bdirections?\b/i],
  },
  {
    id: "staycation_leisure",
    patterns: [/\bstaycation\b/i, /\bliburan\b/i, /\bholiday\b/i, /\bweekend\b/i, /\bgetaway\b/i, /\bhealing\b/i, /\bwisata\b/i, /\bpantai\b/i, /\bbeach\b/i, /\bresort\b/i, /\bhotel\b/i, /\bitinerary\b/i, /\bfamily\b/i, /\bkeluarga\b/i, /\btravel\b/i, /\bcoastal\b/i],
  },
];

const OTA_BRAND_PATTERN = /\b(traveloka|tiket\.?com|agoda|booking\.?com|expedia|pegipegi|trip\.?com|airbnb|ota)\b/i;

export type ClassifiedHospitalityKeyword = {
  keyword: Keyword;
  intentId: HospitalityIntentId;
  otaRisk: boolean;
  suggestedCluster: string;
};

export type HospitalityClusterSummary = {
  intent: HospitalityIntentMeta;
  keywords: ClassifiedHospitalityKeyword[];
  otaRiskCount: number;
};

export function classifyHospitalityKeyword(keyword: Keyword): ClassifiedHospitalityKeyword {
  const term = keyword.term.trim();
  const otaRisk = OTA_BRAND_PATTERN.test(term);
  for (const rule of INTENT_RULES) {
    if (rule.patterns.some((pattern) => pattern.test(term))) {
      return {
        keyword,
        intentId: rule.id,
        otaRisk,
        suggestedCluster: HOSPITALITY_INTENTS[rule.id].clusterName,
      };
    }
  }
  return {
    keyword,
    intentId: "general",
    otaRisk,
    suggestedCluster: HOSPITALITY_INTENTS.general.clusterName,
  };
}

export function clusterHospitalityKeywords(keywords: Keyword[]): HospitalityClusterSummary[] {
  const map = new Map<HospitalityIntentId, ClassifiedHospitalityKeyword[]>();
  for (const kw of keywords) {
    const classified = classifyHospitalityKeyword(kw);
    const list = map.get(classified.intentId) ?? [];
    list.push(classified);
    map.set(classified.intentId, list);
  }

  return Array.from(map.entries())
    .map(([intentId, items]) => ({
      intent: HOSPITALITY_INTENTS[intentId],
      keywords: items,
      otaRiskCount: items.filter((item) => item.otaRisk).length,
    }))
    .sort((a, b) => b.keywords.length - a.keywords.length);
}

// ============================================================================
// JSON-LD Schema Markup Generator & Validator for Hospitality
// ============================================================================

export type HospitalitySchemaType = "Hotel" | "Resort" | "LodgingBusiness" | "FAQPage" | "Event" | "Offer";

export type LodgingSchemaInput = {
  schemaType: "Hotel" | "Resort" | "LodgingBusiness";
  name: string;
  description: string;
  url: string;
  directBookingUrl?: string;
  telephone?: string;
  email?: string;
  imageUrl?: string;
  streetAddress?: string;
  city?: string;
  region?: string;
  postalCode?: string;
  countryCode?: string;
  priceRange?: string;
  starRating?: string;
  checkinTime?: string;
  checkoutTime?: string;
  latitude?: string;
  longitude?: string;
  amenities?: string[];
};

export type FaqItemInput = { question: string; answer: string };

export type EventSchemaInput = {
  name: string;
  description: string;
  startDate: string;
  endDate?: string;
  locationName: string;
  city?: string;
  url: string;
  price?: string;
  currency?: string;
};

export type OfferSchemaInput = {
  name: string;
  description: string;
  url: string;
  price: string;
  currency: string;
  validThrough?: string;
  sellerName: string;
};

export type SchemaBuildResult = {
  schemaType: HospitalitySchemaType;
  jsonLd: Record<string, unknown>;
  jsonLdString: string;
  scriptTag: string;
  score: number;
  errors: string[];
  warnings: string[];
};

function cleanUrl(raw?: string): string {
  const value = (raw ?? "").trim();
  if (!value) return "";
  return /^https?:\/\//i.test(value) ? value : `https://${value}`;
}

export function buildLodgingSchema(input: LodgingSchemaInput): SchemaBuildResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const name = input.name.trim();
  const url = cleanUrl(input.url);
  const directBookingUrl = cleanUrl(input.directBookingUrl);
  const telephone = (input.telephone ?? "").trim();
  const description = input.description.trim();
  const streetAddress = (input.streetAddress ?? "").trim();
  const city = (input.city ?? "").trim();
  const region = (input.region ?? "").trim();
  const postalCode = (input.postalCode ?? "").trim();
  const countryCode = (input.countryCode ?? "ID").trim() || "ID";

  if (!name) errors.push("Property name is required.");
  if (!url) errors.push("Website URL is required.");
  if (!telephone) warnings.push("Add telephone/WhatsApp number for Local SEO & NAP consistency.");
  if (!streetAddress || !city) warnings.push("Complete street address and city for Google Maps alignment.");
  if (!directBookingUrl) warnings.push("Add Direct Booking URL to attach a ReserveAction signal.");
  if (!description) warnings.push("Add a concise property description (1–2 sentences).");

  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": input.schemaType,
    name: name || "Your Property Name",
    url: url || "https://example.com",
  };

  if (description) jsonLd.description = description;
  if (input.imageUrl?.trim()) jsonLd.image = cleanUrl(input.imageUrl);
  if (telephone) jsonLd.telephone = telephone;
  if (input.email?.trim()) jsonLd.email = input.email.trim();
  if (input.priceRange?.trim()) jsonLd.priceRange = input.priceRange.trim();
  if (input.checkinTime?.trim()) jsonLd.checkinTime = input.checkinTime.trim();
  if (input.checkoutTime?.trim()) jsonLd.checkoutTime = input.checkoutTime.trim();

  if (streetAddress || city || region || postalCode) {
    jsonLd.address = {
      "@type": "PostalAddress",
      ...(streetAddress ? { streetAddress } : {}),
      ...(city ? { addressLocality: city } : {}),
      ...(region ? { addressRegion: region } : {}),
      ...(postalCode ? { postalCode } : {}),
      addressCountry: countryCode,
    };
  }

  const lat = Number(input.latitude);
  const lng = Number(input.longitude);
  if (input.latitude?.trim() && input.longitude?.trim() && !Number.isNaN(lat) && !Number.isNaN(lng)) {
    jsonLd.geo = { "@type": "GeoCoordinates", latitude: lat, longitude: lng };
  } else {
    warnings.push("Add latitude & longitude for accurate local pack & Maps matching.");
  }

  const stars = Number(input.starRating);
  if (input.starRating?.trim() && !Number.isNaN(stars) && stars >= 1 && stars <= 5) {
    jsonLd.starRating = { "@type": "Rating", ratingValue: stars };
  }

  const amenities = (input.amenities ?? []).map((a) => a.trim()).filter(Boolean);
  if (amenities.length) {
    jsonLd.amenityFeature = amenities.map((amenity) => ({
      "@type": "LocationFeatureSpecification",
      name: amenity,
      value: true,
    }));
  }

  if (directBookingUrl) {
    jsonLd.potentialAction = {
      "@type": "ReserveAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: directBookingUrl,
        actionPlatform: [
          "http://schema.org/DesktopWebPlatform",
          "http://schema.org/MobileWebPlatform",
        ],
      },
      result: {
        "@type": "LodgingReservation",
        name: `Direct Reservation at ${name || "Property"}`,
      },
    };
  }

  const score = Math.max(0, 100 - errors.length * 30 - warnings.length * 8);
  const jsonLdString = JSON.stringify(jsonLd, null, 2);
  return {
    schemaType: input.schemaType,
    jsonLd,
    jsonLdString,
    scriptTag: `<script type="application/ld+json">\n${jsonLdString}\n</script>`,
    score,
    errors,
    warnings,
  };
}

export function buildFaqSchema(items: FaqItemInput[]): SchemaBuildResult {
  const validItems = items.filter((item) => item.question.trim() && item.answer.trim());
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!validItems.length) errors.push("Add at least 1 complete question and answer.");
  if (validItems.length > 0 && validItems.length < 3) warnings.push("Add at least 3 FAQs (e.g. check-in, direct booking perks, location/parking).");

  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: validItems.map((item) => ({
      "@type": "Question",
      name: item.question.trim(),
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer.trim(),
      },
    })),
  };

  const score = Math.max(0, 100 - errors.length * 40 - warnings.length * 15);
  const jsonLdString = JSON.stringify(jsonLd, null, 2);
  return {
    schemaType: "FAQPage",
    jsonLd,
    jsonLdString,
    scriptTag: `<script type="application/ld+json">\n${jsonLdString}\n</script>`,
    score,
    errors,
    warnings,
  };
}

export function buildOfferSchema(input: OfferSchemaInput): SchemaBuildResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const name = input.name.trim();
  const url = cleanUrl(input.url);
  const price = input.price.trim();
  const currency = (input.currency || "IDR").trim().toUpperCase();

  if (!name) errors.push("Package/offer name is required.");
  if (!url) errors.push("Direct booking/landing page URL is required.");
  if (!price || Number.isNaN(Number(price))) errors.push("Numeric price is required.");
  if (!input.validThrough?.trim()) warnings.push("Set a validThrough date for seasonal promos.");

  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Offer",
    name: name || "Direct Staycation Package",
    description: input.description.trim() || undefined,
    url: url || "https://example.com/packages",
    price: price || "0",
    priceCurrency: currency,
    availability: "https://schema.org/InStock",
    ...(input.validThrough?.trim() ? { priceValidUntil: input.validThrough.trim() } : {}),
    ...(input.sellerName.trim()
      ? { seller: { "@type": "Organization", name: input.sellerName.trim() } }
      : {}),
  };

  const score = Math.max(0, 100 - errors.length * 30 - warnings.length * 10);
  const jsonLdString = JSON.stringify(jsonLd, null, 2);
  return {
    schemaType: "Offer",
    jsonLd,
    jsonLdString,
    scriptTag: `<script type="application/ld+json">\n${jsonLdString}\n</script>`,
    score,
    errors,
    warnings,
  };
}

export function buildEventSchema(input: EventSchemaInput): SchemaBuildResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!input.name.trim()) errors.push("Event name is required.");
  if (!input.startDate.trim()) errors.push("Start date (YYYY-MM-DD) is required.");
  if (!input.locationName.trim()) errors.push("Venue/location name is required.");
  if (!input.url.trim()) warnings.push("Add event registration or details URL.");

  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: input.name.trim() || "Property Event",
    description: input.description.trim() || undefined,
    startDate: input.startDate.trim(),
    ...(input.endDate?.trim() ? { endDate: input.endDate.trim() } : {}),
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    eventStatus: "https://schema.org/EventScheduled",
    location: {
      "@type": "Place",
      name: input.locationName.trim() || "Resort Venue",
      ...(input.city?.trim() ? { address: { "@type": "PostalAddress", addressLocality: input.city.trim(), addressCountry: "ID" } } : {}),
    },
    ...(input.url.trim() ? { url: cleanUrl(input.url) } : {}),
    ...(input.price?.trim()
      ? {
          offers: {
            "@type": "Offer",
            price: input.price.trim(),
            priceCurrency: (input.currency || "IDR").trim().toUpperCase(),
            availability: "https://schema.org/InStock",
          },
        }
      : {}),
  };

  const score = Math.max(0, 100 - errors.length * 30 - warnings.length * 10);
  const jsonLdString = JSON.stringify(jsonLd, null, 2);
  return {
    schemaType: "Event",
    jsonLd,
    jsonLdString,
    scriptTag: `<script type="application/ld+json">\n${jsonLdString}\n</script>`,
    score,
    errors,
    warnings,
  };
}

// ============================================================================
// Local SEO & Google Business Profile (GBP) Readiness Scorecard
// ============================================================================

export type GbpChecklistItem = {
  key: string;
  weight: number;
  titleEn: string;
  titleId: string;
  detailEn: string;
  detailId: string;
};

export const GBP_CHECKLIST_ITEMS: GbpChecklistItem[] = [
  {
    key: "nap_consistency",
    weight: 15,
    titleEn: "NAP Consistency (Name, Address, Phone)",
    titleId: "Konsistensi NAP (Nama, Alamat, Telepon)",
    detailEn: "Exact same property name, street address, and phone/WhatsApp across website footer, GBP, and OTAs.",
    detailId: "Nama properti, alamat, dan nomor telepon/WhatsApp identik di footer website, GBP, dan semua OTA.",
  },
  {
    key: "gbp_categories",
    weight: 10,
    titleEn: "Primary & Secondary GBP Categories",
    titleId: "Kategori Utama & Sekunder GBP",
    detailEn: "Set exact primary category (Resort hotel / Boutique hotel / Villa) plus secondary categories (Wedding venue, Restaurant, Spa).",
    detailId: "Atur kategori utama yang tepat (Hotel Resor / Vila / Taman Wisata) plus kategori sekunder (Venue Wedding, Restoran, Spa).",
  },
  {
    key: "direct_booking_link",
    weight: 15,
    titleEn: "Direct Website & Booking Link on GBP",
    titleId: "Link Website & Booking Langsung di GBP",
    detailEn: "Connect official website URL and free direct booking link (Google Hotel Free Booking Links) with UTM tracking.",
    detailId: "Pasang URL website resmi dan link booking langsung (termasuk UTM tracking) agar tamu tidak lari ke OTA.",
  },
  {
    key: "high_res_photos",
    weight: 10,
    titleEn: "20+ Updated Photos (Rooms, Exterior, Dining, Facilities)",
    titleId: "20+ Foto Terbaru (Kamar, Eksterior, Restoran, Fasilitas)",
    detailEn: "Upload geo-relevant, bright photos of every room type, pool, restaurant, and surrounding attractions.",
    detailId: "Unggah foto terang dan terbaru untuk tiap tipe kamar, kolam, restoran, area acara, dan pemandangan sekitar.",
  },
  {
    key: "hotel_attributes",
    weight: 8,
    titleEn: "Amenities, Check-in & Accessibility Attributes",
    titleId: "Atribut Fasilitas, Jam Check-in & Aksesibilitas",
    detailEn: "Fill Wi-Fi, free parking, pool, breakfast, family-friendly, and check-in/out times in GBP.",
    detailId: "Lengkapi atribut Wi-Fi, parkir gratis, kolam renang, sarapan, ramah keluarga, serta jam check-in/out.",
  },
  {
    key: "review_sla",
    weight: 12,
    titleEn: "Guest Review Response Workflow (< 48h)",
    titleId: "SOP Balas Ulasan Tamu (< 48 Jam)",
    detailEn: "Reply to all Google reviews (positive & negative) within 48 hours using natural location/property keywords.",
    detailId: "Balas semua ulasan Google (positif & negatif) dalam 48 jam dengan bahasa natural yang menyebut properti/lokasi.",
  },
  {
    key: "gbp_posts_offers",
    weight: 8,
    titleEn: "Monthly GBP Updates & Seasonal Offers",
    titleId: "Update & Promo Musiman GBP Bulanan",
    detailEn: "Publish staycation, long-weekend, or dining promos directly on GBP at least twice a month.",
    detailId: "Publikasikan promo staycation, long weekend, atau acara di GBP minimal 2 kali sebulan.",
  },
  {
    key: "gbp_qa_seeded",
    weight: 6,
    titleEn: "Seed Top 5 Guest Q&As on GBP",
    titleId: "Isi 5 Pertanyaan Umum (Q&A) di GBP",
    detailEn: "Pre-answer common questions: airport distance, extra bed, breakfast, pet policy, and direct booking discount.",
    detailId: "Jawab pertanyaan umum di GBP: jarak dari kota/bandara, extra bed, sarapan, parkir bus, dan promo booking langsung.",
  },
  {
    key: "local_citations",
    weight: 6,
    titleEn: "Local Citations & Maps Pin Verification",
    titleId: "Sitasi Lokal & Akurasi Pin Google Maps",
    detailEn: "Verify pin entrance accuracy on Google Maps, Apple Business Connect, TripAdvisor, and regional tourism directories.",
    detailId: "Pastikan pin pintu masuk akurat di Google Maps, Apple Maps, TripAdvisor, dan direktori wisata daerah.",
  },
  {
    key: "schema_installed",
    weight: 10,
    titleEn: "Hotel/Resort & FAQ JSON-LD Schema Live",
    titleId: "Schema JSON-LD Hotel/Resort & FAQ Terpasang",
    detailEn: "Embed validated LodgingBusiness/Resort and FAQPage JSON-LD in the homepage and package pages.",
    detailId: "Pasang JSON-LD Hotel/Resort & FAQPage yang valid di halaman utama dan halaman paket promo.",
  },
];

export type GbpReadinessSummary = {
  score: number;
  completedCount: number;
  totalCount: number;
  grade: "excellent" | "good" | "needs_work";
  nextPriorityItems: GbpChecklistItem[];
};

export function scoreGbpChecklist(completedKeys: Record<string, boolean>): GbpReadinessSummary {
  const totalWeight = GBP_CHECKLIST_ITEMS.reduce((sum, item) => sum + item.weight, 0);
  const completedWeight = GBP_CHECKLIST_ITEMS.reduce(
    (sum, item) => sum + (completedKeys[item.key] ? item.weight : 0),
    0
  );
  const completedCount = GBP_CHECKLIST_ITEMS.filter((item) => completedKeys[item.key]).length;
  const score = totalWeight > 0 ? Math.round((completedWeight / totalWeight) * 100) : 0;
  const grade = score >= 85 ? "excellent" : score >= 60 ? "good" : "needs_work";
  const nextPriorityItems = GBP_CHECKLIST_ITEMS
    .filter((item) => !completedKeys[item.key])
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 3);

  return {
    score,
    completedCount,
    totalCount: GBP_CHECKLIST_ITEMS.length,
    grade,
    nextPriorityItems,
  };
}
