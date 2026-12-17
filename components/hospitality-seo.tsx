"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle, Building2, Check, CheckCircle2, Code2, Copy, FilePlus2, FolderKanban, MapPin, Plus, Trash2
} from "lucide-react";
import { EmptyState, Kpi, PanelHeading } from "@/components/ui";
import {
  buildEventSchema,
  buildFaqSchema,
  buildLodgingSchema,
  buildOfferSchema,
  clusterHospitalityKeywords,
  GBP_CHECKLIST_ITEMS,
  scoreGbpChecklist,
  type FaqItemInput,
  type HospitalitySchemaType,
} from "@/lib/hospitality";
import { useLocale } from "@/lib/i18n";
import type { Keyword, Site } from "@/lib/workspace";

type SubTab = "clusters" | "schema" | "local";

function gbpStorageKey(siteId: string) {
  return `hone-hospitality-gbp:v1:${siteId}`;
}

export function HospitalitySeoPanel({
  site,
  keywords,
  onApplyClusters,
  onCreateArticleFromKeyword,
  notify,
}: {
  site: Site;
  keywords: Keyword[];
  onApplyClusters: (updates: { keywordId: string; cluster: string }[]) => void;
  onCreateArticleFromKeyword: (seed: { title: string; keyword: string; intent: Keyword["intent"]; cluster: string; targetUrl?: string }) => void;
  notify: (message: string) => void;
}) {
  const { locale, t } = useLocale();
  const [subTab, setSubTab] = useState<SubTab>("clusters");

  // 1. Guest-intent keyword clusters
  const clusters = useMemo(() => clusterHospitalityKeywords(keywords), [keywords]);
  const totalOtaRisks = useMemo(() => clusters.reduce((sum, c) => sum + c.otaRiskCount, 0), [clusters]);

  function applyHospitalityClusters() {
    const updates = clusters.flatMap((group) =>
      group.keywords
        .filter((item) => item.keyword.cluster !== item.suggestedCluster)
        .map((item) => ({ keywordId: item.keyword.id, cluster: item.suggestedCluster }))
    );
    if (!updates.length) {
      notify(t("All keywords already match hospitality clusters.", "Semua keyword sudah sesuai dengan cluster hospitality."));
      return;
    }
    onApplyClusters(updates);
  }

  // 2. JSON-LD Schema Builder state
  const [schemaType, setSchemaType] = useState<HospitalitySchemaType>("Resort");
  const [propName, setPropName] = useState(site.name);
  const [propDesc, setPropDesc] = useState("");
  const [propUrl, setPropUrl] = useState(`https://${site.domain}`);
  const [directBookingUrl, setDirectBookingUrl] = useState(`https://${site.domain}/booking`);
  const [telephone, setTelephone] = useState("");
  const [streetAddress, setStreetAddress] = useState("");
  const [city, setCity] = useState("");
  const [region, setRegion] = useState("");
  const [priceRange, setPriceRange] = useState("Rp 750.000 - Rp 2.500.000");
  const [starRating, setStarRating] = useState("4");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [amenitiesText, setAmenitiesText] = useState("Free Wi-Fi, Swimming Pool, Restaurant, Free Parking");

  const [faqs, setFaqs] = useState<FaqItemInput[]>([
    {
      question: locale === "id" ? "Jam berapa waktu check-in dan check-out?" : "What are the check-in and check-out times?",
      answer: locale === "id" ? "Check-in mulai pukul 14.00 WIB dan check-out maksimal pukul 12.00 WIB." : "Check-in starts at 14:00 and check-out is until 12:00.",
    },
    {
      question: locale === "id" ? "Apa keuntungan booking langsung di website resmi?" : "What are the benefits of booking direct on the official website?",
      answer: locale === "id" ? "Tamu mendapat jaminan harga terbaik tanpa biaya OTA, sarapan gratis, dan prioritas permintaan kamar." : "Guests receive our best-rate guarantee, complimentary breakfast, and priority room requests.",
    },
    {
      question: locale === "id" ? "Apakah tersedia parkir dan akses ramah keluarga?" : "Is parking available and is the property family-friendly?",
      answer: locale === "id" ? "Ya, tersedia area parkir luas gratis serta fasilitas ramah keluarga dan anak." : "Yes, free on-site parking and family-friendly facilities are available for all guests.",
    },
  ]);

  const [offerName, setOfferName] = useState("Weekend Direct Staycation Package");
  const [offerDesc, setOfferDesc] = useState("2 nights stay with breakfast and late check-out when booked direct.");
  const [offerPrice, setOfferPrice] = useState("1500000");
  const [offerCurrency, setOfferCurrency] = useState("IDR");
  const [offerValidThrough, setOfferValidThrough] = useState("2027-06-30");

  const [eventName, setEventName] = useState("Sunset Acoustic & Coastal Dinner");
  const [eventDesc, setEventDesc] = useState("Live acoustic music and chef special dinner overlooking the view.");
  const [eventStartDate, setEventStartDate] = useState("2027-01-15");
  const [eventPrice, setEventPrice] = useState("150000");

  const schemaResult = useMemo(() => {
    if (schemaType === "FAQPage") return buildFaqSchema(faqs);
    if (schemaType === "Offer") {
      return buildOfferSchema({
        name: offerName,
        description: offerDesc,
        url: directBookingUrl || propUrl,
        price: offerPrice,
        currency: offerCurrency,
        validThrough: offerValidThrough,
        sellerName: propName,
      });
    }
    if (schemaType === "Event") {
      return buildEventSchema({
        name: eventName,
        description: eventDesc,
        startDate: eventStartDate,
        locationName: propName,
        city,
        url: propUrl,
        price: eventPrice,
        currency: offerCurrency,
      });
    }
    return buildLodgingSchema({
      schemaType,
      name: propName,
      description: propDesc,
      url: propUrl,
      directBookingUrl,
      telephone,
      streetAddress,
      city,
      region,
      priceRange,
      starRating,
      latitude,
      longitude,
      amenities: amenitiesText.split(",").map((s) => s.trim()).filter(Boolean),
    });
  }, [
    schemaType, faqs, offerName, offerDesc, directBookingUrl, propUrl, offerPrice, offerCurrency, offerValidThrough,
    propName, eventName, eventDesc, eventStartDate, city, eventPrice, propDesc, telephone, streetAddress, region,
    priceRange, starRating, latitude, longitude, amenitiesText,
  ]);

  async function copySchemaScript() {
    try {
      await navigator.clipboard.writeText(schemaResult.scriptTag);
      notify(t("JSON-LD script copied to clipboard.", "Script JSON-LD disalin ke clipboard."));
    } catch {
      notify(t("Could not copy automatically. Select and copy the code block manually.", "Gagal menyalin otomatis. Silakan salin manual dari kotak kode."));
    }
  }

  // 3. Local SEO & GBP Checklist (persisted per site in browser localStorage; component is keyed by site.id)
  const [gbpDone, setGbpDone] = useState<Record<string, boolean>>(() => {
    if (typeof window === "undefined") return {};
    try {
      const raw = window.localStorage.getItem(gbpStorageKey(site.id));
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  function toggleGbpItem(key: string) {
    setGbpDone((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem(gbpStorageKey(site.id), JSON.stringify(next));
      } catch {
        // Ignore storage quota errors in private browsing
      }
      return next;
    });
  }

  const gbpSummary = useMemo(() => scoreGbpChecklist(gbpDone), [gbpDone]);

  return (
    <>
      <dl className="kpi-grid">
        <Kpi title={t("Guest-intent clusters", "Cluster intent tamu")} value={String(clusters.length)} change={undefined} />
        <Kpi title={t("OTA-risk keywords", "Keyword risiko OTA")} value={String(totalOtaRisks)} change={undefined} />
        <Kpi title={t("Schema readiness", "Skor schema")} value={`${schemaResult.score}%`} change={undefined} />
        <Kpi title={t("Local SEO / GBP", "Skor Local SEO / GBP")} value={`${gbpSummary.score}%`} change={undefined} />
      </dl>

      <div className="subtab-bar">
        <div className="segmented" role="tablist" aria-label={t("Hospitality SEO tools", "Alat Hospitality SEO")}>
          <button type="button" role="tab" aria-selected={subTab === "clusters"} onClick={() => setSubTab("clusters")}>
            <FolderKanban size={14} aria-hidden="true" /> {t("Guest Intent Clusters", "Cluster Intent Tamu")} ({keywords.length})
          </button>
          <button type="button" role="tab" aria-selected={subTab === "schema"} onClick={() => setSubTab("schema")}>
            <Code2 size={14} aria-hidden="true" /> {t("Schema Generator", "Generator Schema")}
          </button>
          <button type="button" role="tab" aria-selected={subTab === "local"} onClick={() => setSubTab("local")}>
            <MapPin size={14} aria-hidden="true" /> {t("Local SEO & GBP", "Local SEO & GBP")} ({gbpSummary.score}%)
          </button>
        </div>

        {subTab === "clusters" && keywords.length > 0 && (
          <div className="heading-actions">
            <button type="button" className="button button-primary" onClick={applyHospitalityClusters}>
              <Check size={15} aria-hidden="true" /> {t("Apply hospitality clusters", "Terapkan cluster hospitality")}
            </button>
          </div>
        )}
      </div>

      {subTab === "clusters" && (
        <section className="panel">
          <PanelHeading
            title={t("Hospitality guest-intent map", "Peta intent pencarian tamu")}
            note={t(
              "Automatically classifies your keywords into high-converting hospitality journeys (Rooms, Staycation, Local, MICE, Wedding, Dining, Direct vs OTA).",
              "Mengelompokkan keyword secara otomatis ke perjalanan tamu hospitality (Kamar/Vila, Staycation, Lokasi, MICE, Wedding, F&B, Direct vs OTA)."
            )}
          />
          {clusters.length === 0 ? (
            <EmptyState
              title={t("No keywords yet", "Belum ada keyword")}
              text={t("Add or import keywords in the Keywords tab to classify guest booking intent.", "Tambahkan atau impor keyword di tab Keyword untuk mengelompokkan intent tamu.")}
            />
          ) : (
            <div className="list">
              {clusters.map((group) => (
                <div key={group.intent.id} className="panel" style={{ marginBottom: "1rem" }}>
                  <div className="panel-heading">
                    <div>
                      <h3 style={{ margin: 0 }}>
                        {locale === "id" ? group.intent.labelId : group.intent.labelEn}{" "}
                        <span className="tag">{group.keywords.length}</span>{" "}
                        {group.otaRiskCount > 0 && (
                          <span className="tag" style={{ color: "var(--bad, #b91c1c)" }}>
                            <AlertTriangle size={12} aria-hidden="true" /> {group.otaRiskCount} {t("OTA risk", "risiko OTA")}
                          </span>
                        )}
                      </h3>
                      <p>{locale === "id" ? group.intent.ctaAngleId : group.intent.ctaAngleEn}</p>
                    </div>
                  </div>
                  <div className="list">
                    {group.keywords.map(({ keyword, otaRisk, suggestedCluster }) => (
                      <div className="list-row" key={keyword.id}>
                        <div className="list-main">
                          <strong>{keyword.term}</strong>
                          <span>
                            {t("Current cluster", "Cluster saat ini")}: {keyword.cluster || t("Uncategorized", "Tanpa topik")}
                            {keyword.cluster !== suggestedCluster && <> → <strong>{suggestedCluster}</strong></>}
                            {otaRisk && <> · <strong>{t("Defend against OTA commission", "Lawan komisi OTA")}</strong></>}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="button button-secondary button-compact"
                          onClick={() =>
                            onCreateArticleFromKeyword({
                              title: keyword.term.replace(/\b\w/g, (ch) => ch.toUpperCase()),
                              keyword: keyword.term,
                              intent: group.intent.defaultIntent,
                              cluster: suggestedCluster,
                              targetUrl: keyword.targetUrl,
                            })
                          }
                        >
                          <FilePlus2 size={14} aria-hidden="true" /> {t("Create brief", "Buat brief")}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {subTab === "schema" && (
        <div className="two-columns">
          <section className="panel">
            <PanelHeading
              title={t("Hospitality JSON-LD builder", "Pembuat JSON-LD Hospitality")}
              note={t("Generate valid structured data for Google rich results and AI Search.", "Buat structured data valid untuk rich result Google dan AI Search.")}
            />
            <div className="modal-form">
              <label className="field">
                <span>{t("Schema type", "Tipe schema")}</span>
                <select value={schemaType} onChange={(e) => setSchemaType(e.target.value as HospitalitySchemaType)}>
                  <option value="Resort">Resort (LodgingBusiness)</option>
                  <option value="Hotel">Hotel</option>
                  <option value="LodgingBusiness">LodgingBusiness (Villa / Glamping)</option>
                  <option value="FAQPage">FAQPage (Direct Booking FAQ)</option>
                  <option value="Offer">Offer (Staycation / Wedding / MICE Package)</option>
                  <option value="Event">Event (Property Event / Live Music)</option>
                </select>
              </label>

              {(schemaType === "Resort" || schemaType === "Hotel" || schemaType === "LodgingBusiness") && (
                <>
                  <label className="field"><span>{t("Property name", "Nama properti")}</span><input value={propName} onChange={(e) => setPropName(e.target.value)} placeholder="Drini Park Resort" /></label>
                  <label className="field"><span>{t("Short description", "Deskripsi singkat")}</span><input value={propDesc} onChange={(e) => setPropDesc(e.target.value)} placeholder={t("Coastal resort with ocean views and direct beach access.", "Resor tepi pantai dengan pemandangan laut dan akses langsung.")} /></label>
                  <label className="field"><span>{t("Website URL", "URL Website")}</span><input value={propUrl} onChange={(e) => setPropUrl(e.target.value)} /></label>
                  <label className="field"><span>{t("Direct booking URL (ReserveAction)", "URL Booking Langsung (ReserveAction)")}</span><input value={directBookingUrl} onChange={(e) => setDirectBookingUrl(e.target.value)} /></label>
                  <label className="field"><span>{t("Phone / WhatsApp", "Telepon / WhatsApp")}</span><input value={telephone} onChange={(e) => setTelephone(e.target.value)} placeholder="+62-812-xxxx-xxxx" /></label>
                  <label className="field"><span>{t("Street address", "Alamat jalan")}</span><input value={streetAddress} onChange={(e) => setStreetAddress(e.target.value)} placeholder="Jl. Pantai Drini" /></label>
                  <div className="two-columns">
                    <label className="field"><span>{t("City / Regency", "Kota / Kabupaten")}</span><input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Gunungkidul" /></label>
                    <label className="field"><span>{t("Province / Region", "Provinsi")}</span><input value={region} onChange={(e) => setRegion(e.target.value)} placeholder="DI Yogyakarta" /></label>
                  </div>
                  <div className="two-columns">
                    <label className="field"><span>{t("Price range", "Kisaran harga")}</span><input value={priceRange} onChange={(e) => setPriceRange(e.target.value)} /></label>
                    <label className="field"><span>{t("Star rating (1–5)", "Bintang (1–5)")}</span><input value={starRating} onChange={(e) => setStarRating(e.target.value)} /></label>
                  </div>
                  <div className="two-columns">
                    <label className="field"><span>Latitude</span><input value={latitude} onChange={(e) => setLatitude(e.target.value)} placeholder="-8.1384" /></label>
                    <label className="field"><span>Longitude</span><input value={longitude} onChange={(e) => setLongitude(e.target.value)} placeholder="110.5776" /></label>
                  </div>
                  <label className="field"><span>{t("Amenities (comma-separated)", "Fasilitas (pisahkan dengan koma)")}</span><input value={amenitiesText} onChange={(e) => setAmenitiesText(e.target.value)} /></label>
                </>
              )}

              {schemaType === "FAQPage" && (
                <>
                  {faqs.map((item, idx) => (
                    <div key={idx} className="panel" style={{ padding: "0.75rem" }}>
                      <label className="field">
                        <span>{t(`Question #${idx + 1}`, `Pertanyaan #${idx + 1}`)}</span>
                        <input
                          value={item.question}
                          onChange={(e) => setFaqs((prev) => prev.map((f, i) => (i === idx ? { ...f, question: e.target.value } : f)))}
                        />
                      </label>
                      <label className="field">
                        <span>{t("Answer", "Jawaban")}</span>
                        <input
                          value={item.answer}
                          onChange={(e) => setFaqs((prev) => prev.map((f, i) => (i === idx ? { ...f, answer: e.target.value } : f)))}
                        />
                      </label>
                      {faqs.length > 1 && (
                        <button type="button" className="button button-quiet" onClick={() => setFaqs((prev) => prev.filter((_, i) => i !== idx))}>
                          <Trash2 size={14} aria-hidden="true" /> {t("Remove", "Hapus")}
                        </button>
                      )}
                    </div>
                  ))}
                  <button type="button" className="button button-secondary" onClick={() => setFaqs((prev) => [...prev, { question: "", answer: "" }])}>
                    <Plus size={14} aria-hidden="true" /> {t("Add FAQ", "Tambah FAQ")}
                  </button>
                </>
              )}

              {schemaType === "Offer" && (
                <>
                  <label className="field"><span>{t("Package name", "Nama paket")}</span><input value={offerName} onChange={(e) => setOfferName(e.target.value)} /></label>
                  <label className="field"><span>{t("Description", "Deskripsi")}</span><input value={offerDesc} onChange={(e) => setOfferDesc(e.target.value)} /></label>
                  <div className="two-columns">
                    <label className="field"><span>{t("Price (numbers only)", "Harga (angka saja)")}</span><input value={offerPrice} onChange={(e) => setOfferPrice(e.target.value)} /></label>
                    <label className="field"><span>{t("Currency", "Mata uang")}</span><input value={offerCurrency} onChange={(e) => setOfferCurrency(e.target.value)} /></label>
                  </div>
                  <label className="field"><span>{t("Valid until (YYYY-MM-DD)", "Berlaku hingga (YYYY-MM-DD)")}</span><input type="date" value={offerValidThrough} onChange={(e) => setOfferValidThrough(e.target.value)} /></label>
                  <label className="field"><span>{t("Direct booking URL", "URL booking langsung")}</span><input value={directBookingUrl} onChange={(e) => setDirectBookingUrl(e.target.value)} /></label>
                </>
              )}

              {schemaType === "Event" && (
                <>
                  <label className="field"><span>{t("Event name", "Nama acara")}</span><input value={eventName} onChange={(e) => setEventName(e.target.value)} /></label>
                  <label className="field"><span>{t("Description", "Deskripsi")}</span><input value={eventDesc} onChange={(e) => setEventDesc(e.target.value)} /></label>
                  <div className="two-columns">
                    <label className="field"><span>{t("Start date", "Tanggal mulai")}</span><input type="date" value={eventStartDate} onChange={(e) => setEventStartDate(e.target.value)} /></label>
                    <label className="field"><span>{t("Ticket price (optional)", "Harga tiket (opsional)")}</span><input value={eventPrice} onChange={(e) => setEventPrice(e.target.value)} /></label>
                  </div>
                  <label className="field"><span>{t("Venue name", "Nama lokasi/venue")}</span><input value={propName} onChange={(e) => setPropName(e.target.value)} /></label>
                  <label className="field"><span>{t("City", "Kota")}</span><input value={city} onChange={(e) => setCity(e.target.value)} /></label>
                </>
              )}
            </div>
          </section>

          <section className="panel">
            <div className="panel-heading">
              <div>
                <h2>{t("Validation & embed code", "Validasi & kode pasang")}</h2>
                <p>
                  {t("Readiness score", "Skor kesiapan")}: <strong>{schemaResult.score}/100</strong>
                </p>
              </div>
              <button type="button" className="button button-primary" onClick={copySchemaScript}>
                <Copy size={15} aria-hidden="true" /> {t("Copy JSON-LD", "Salin JSON-LD")}
              </button>
            </div>

            {schemaResult.errors.length > 0 && (
              <div className="notice" role="alert">
                <AlertTriangle size={18} aria-hidden="true" />
                <div>
                  <strong>{t("Required fields missing", "Field wajib belum lengkap")}</strong>
                  <span>{schemaResult.errors.join(" ")}</span>
                </div>
              </div>
            )}

            {schemaResult.warnings.length > 0 && (
              <div className="notice">
                <Building2 size={18} aria-hidden="true" />
                <div>
                  <strong>{t("Recommended improvements", "Saran penyempurnaan")}</strong>
                  <span>{schemaResult.warnings.join(" ")}</span>
                </div>
              </div>
            )}

            {schemaResult.errors.length === 0 && schemaResult.warnings.length === 0 && (
              <div className="notice">
                <CheckCircle2 size={18} aria-hidden="true" />
                <div>
                  <strong>{t("Ready to embed", "Siap dipasang")}</strong>
                  <span>{t("Paste this script inside the <head> of your target page.", "Tempel script ini di dalam tag <head> halaman target Anda.")}</span>
                </div>
              </div>
            )}

            <pre
              style={{
                overflowX: "auto",
                padding: "1rem",
                borderRadius: "10px",
                background: "var(--surface-2, #f4f4f5)",
                fontSize: "0.82rem",
                lineHeight: 1.5,
                marginTop: "0.75rem",
              }}
            >
              <code>{schemaResult.scriptTag}</code>
            </pre>
          </section>
        </div>
      )}

      {subTab === "local" && (
        <section className="panel">
          <PanelHeading
            title={t("Local SEO & Google Business Profile readiness", "Kesiapan Local SEO & Google Business Profile")}
            note={t(
              `${gbpSummary.completedCount} of ${gbpSummary.totalCount} items done · Weighted score ${gbpSummary.score}% (saved per website in this browser).`,
              `${gbpSummary.completedCount} dari ${gbpSummary.totalCount} item selesai · Skor berbobot ${gbpSummary.score}% (tersimpan per website di browser ini).`
            )}
          />
          <div className="list">
            {GBP_CHECKLIST_ITEMS.map((item) => {
              const checked = Boolean(gbpDone[item.key]);
              return (
                <div className="setting-row" key={item.key}>
                  <button
                    type="button"
                    className={`check ${checked ? "done" : ""}`}
                    onClick={() => toggleGbpItem(item.key)}
                    aria-pressed={checked}
                    aria-label={locale === "id" ? item.titleId : item.titleEn}
                    style={{ cursor: "pointer" }}
                  >
                    {checked ? <Check size={14} /> : null}
                  </button>
                  <div style={{ cursor: "pointer" }} onClick={() => toggleGbpItem(item.key)}>
                    <strong>
                      {locale === "id" ? item.titleId : item.titleEn}{" "}
                      <span className="tag">+{item.weight} pts</span>
                    </strong>
                    <span>{locale === "id" ? item.detailId : item.detailEn}</span>
                  </div>
                  <span className={`tag ${checked ? "tag-good" : ""}`}>
                    {checked ? t("Done", "Selesai") : t("Pending", "Belum")}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}
