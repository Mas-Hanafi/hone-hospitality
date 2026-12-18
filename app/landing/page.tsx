import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  Check,
  Code2,
  CreditCard,
  FolderKanban,
  Gauge,
  MapPin,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { BrandLockup } from "@/components/brand";
import { HONE_SEO_PLANS, type PlanTier } from "@/lib/doku";
import { formatIdr } from "@/lib/entitlements";
import "./landing.css";

export const metadata: Metadata = {
  title: "H One Hospitality | Platform Direct-Booking SaaS untuk Hotel, Resort & Vila",
  description:
    "Platform SaaS pertumbuhan direct-booking khusus bisnis hospitality Indonesia. Mulai dari SEO & Local Search, hingga Concierge AI, Direct Booking, Guest CRM, dan Campaigns.",
};

const SUITE_ROADMAP = [
  {
    step: "Fase 1 · Tersedia",
    name: "H One SEO",
    desc: "Guest-intent keyword, JSON-LD Resort/Hotel, Local SEO GBP, GSC & GA4.",
    active: true,
  },
  {
    step: "Fase 2 · Tersedia",
    name: "H One Concierge AI",
    desc: "Chatbot tamu 24/7 di WhatsApp & website untuk ubah pertanyaan jadi lead.",
    active: true,
  },
  {
    step: "Fase 3 · Tersedia",
    name: "H One Direct Booking",
    desc: "Reservasi kamar, vila, spa, dan paket MICE/wedding langsung via DOKU.",
    active: true,
  },
  {
    step: "Fase 4 · Tersedia",
    name: "H One Guest CRM",
    desc: "Profil tamu terpusat, riwayat menginap, preferensi, dan segmen VIP/repeat.",
    active: true,
  },
  {
    step: "Fase 5 · Tersedia",
    name: "H One Campaigns",
    desc: "Broadcast WA/email untuk pre-arrival, post-stay review, promo, dan win-back.",
    active: true,
  },
];

const TIER_ORDER: PlanTier[] = ["free", "starter", "pro", "group"];

const TIER_TAGLINES: Record<PlanTier, string> = {
  free: "Cocok untuk pilot 1 properti & audit awal.",
  starter: "Untuk boutique hotel, vila, atau destinasi tunggal.",
  pro: "Paling pas untuk resort aktif & grup kecil (hingga 3 properti).",
  group: "Untuk hospitality group & multi-properti skala besar.",
};

export default function LandingPage() {
  return (
    <div className="lp-shell">
      <header className="lp-nav">
        <div className="lp-wrap lp-nav-inner">
          <Link href="/landing" className="lp-brand">
            <BrandLockup />
          </Link>
          <nav className="lp-nav-links" aria-label="Navigasi landing page">
            <a href="#fitur">Fitur</a>
            <a href="#ekosistem">Ekosistem H One</a>
            <a href="#harga">Harga</a>
            <a href="#faq">FAQ</a>
          </nav>
          <Link href="/" className="button button-primary">
            Buka Dashboard <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </header>

      <main>
        <section className="lp-hero">
          <div className="lp-wrap lp-hero-grid">
            <div>
              <span className="lp-pill">
                <Building2 size={13} aria-hidden="true" /> SaaS Pertumbuhan Direct-Booking Hospitality
              </span>
              <h1>Kurangi Komisi OTA 15–25%. Menangkan Booking Langsung dari Google &amp; AI Search.</h1>
              <p className="lp-hero-lead">
                <strong>H One Hospitality</strong> membantu hotel, resort, vila, glamping, dan destinasi
                wisata menangkap tamu langsung dari Google Search, Google Maps, dan AI Overview — tanpa tim SEO besar.
              </p>
              <div className="lp-hero-actions">
                <Link href="/" className="button button-primary">
                  Mulai Gratis (Pilot) <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <a href="#harga" className="button button-quiet">
                  Lihat Paket Harga
                </a>
              </div>
              <div className="lp-hero-meta">
                <span>
                  <ShieldCheck size={15} aria-hidden="true" /> Data asli GSC, GA4 &amp; Bing (tanpa angka fiktif)
                </span>
                <span>
                  <CreditCard size={15} aria-hidden="true" /> Pembayaran lokal via DOKU (QRIS, VA, Kartu)
                </span>
              </div>
            </div>

            <aside className="lp-proof-card" aria-label="Ringkasan modul Hospitality SEO">
              <h2>3 Senjata Direct-Booking dalam 1 Workspace</h2>
              <ul className="lp-proof-list">
                <li>
                  <FolderKanban size={18} aria-hidden="true" />
                  <div>
                    <strong>Guest-Intent Keyword Clusterer</strong>
                    <small>Otomatis pisahkan intent Staycation, Kamar/Vila, Lokasi, MICE, Wedding, &amp; deteksi risiko OTA.</small>
                  </div>
                </li>
                <li>
                  <Code2 size={18} aria-hidden="true" />
                  <div>
                    <strong>Schema JSON-LD Hotel, Resort &amp; FAQ</strong>
                    <small>Generate &amp; validasi structured data lengkap dengan sinyal ReserveAction booking langsung.</small>
                  </div>
                </li>
                <li>
                  <MapPin size={18} aria-hidden="true" />
                  <div>
                    <strong>Local SEO &amp; GBP Readiness Scorecard</strong>
                    <small>Skor kesiapan Google Business Profile (10 item berbobot) agar unggul di pencarian &ldquo;terdekat&rdquo;.</small>
                  </div>
                </li>
              </ul>
            </aside>
          </div>
        </section>

        <section className="lp-section">
          <div className="lp-wrap">
            <div className="lp-section-head">
              <span className="lp-pill lp-pill-light">Masalah nyata pemilik properti</span>
              <h2>Kenapa banyak website hotel tetap sepi booking langsung?</h2>
              <p>Bukan karena propertinya kurang bagus — tapi sinyal pencariannya belum dirancang untuk menangkap tamu sebelum mereka klik OTA.</p>
            </div>
            <div className="lp-grid-3">
              <article className="lp-card">
                <h3>Komisi OTA menggerus margin</h3>
                <p>Setiap reservasi lewat Traveloka, Tiket.com, atau Agoda memotong 15–25%. Website resmi seharusnya menangkap pencarian brand &amp; paket sendiri.</p>
              </article>
              <article className="lp-card">
                <h3>Data GSC menumpuk tanpa aksi</h3>
                <p>Pemilik melihat angka klik &amp; tayangan, tapi tidak tahu keyword mana yang berniat booking (staycation, villa private pool, wedding/MICE).</p>
              </article>
              <article className="lp-card">
                <h3>Kalah di Google Maps &amp; AI Search</h3>
                <p>Tanpa Schema Hotel/FAQ dan profil GBP yang rapi, properti jarang direkomendasikan di Google Maps, rich snippets, maupun jawaban AI.</p>
              </article>
            </div>
          </div>
        </section>

        <section id="fitur" className="lp-section lp-section-alt">
          <div className="lp-wrap">
            <div className="lp-section-head">
              <span className="lp-pill lp-pill-light">Fitur Fase 1 — Siap Pakai</span>
              <h2>Dibangun khusus untuk alur kerja marketing hospitality</h2>
              <p>Semua fitur terhubung dalam satu dashboard multi-properti berbasis Neon Postgres yang cepat dan aman.</p>
            </div>
            <div className="lp-grid-2">
              <article className="lp-card">
                <div className="lp-card-icon"><FolderKanban size={20} aria-hidden="true" /></div>
                <h3>Peta Intent Tamu &amp; Deteksi Risiko OTA</h3>
                <p>Kelompokkan keyword otomatis ke 7 intent hospitality (Kamar/Vila, Staycation, Lokasi/Near Me, MICE, Wedding, F&amp;B/Spa, Direct vs OTA) lalu buat brief konten dalam 1 klik.</p>
              </article>
              <article className="lp-card">
                <div className="lp-card-icon"><Code2 size={20} aria-hidden="true" /></div>
                <h3>Generator &amp; Validator Schema JSON-LD</h3>
                <p>Buat kode <code>Resort</code>, <code>Hotel</code>, <code>LodgingBusiness</code>, <code>FAQPage</code>, <code>Offer</code>, dan <code>Event</code> siap tempel dengan skor validasi real-time.</p>
              </article>
              <article className="lp-card">
                <div className="lp-card-icon"><Gauge size={20} aria-hidden="true" /></div>
                <h3>Crawler Audit Teknis &amp; Sinkronisasi GSC/GA4/Bing</h3>
                <p>Pantau performa pencarian asli, audit teknis read-only tanpa merusak website, dan pantau snapshot backlink dalam satu tempat.</p>
              </article>
              <article className="lp-card">
                <div className="lp-card-icon"><Sparkles size={20} aria-hidden="true" /></div>
                <h3>Content Studio dengan Human Approval</h3>
                <p>Susun brief &amp; draf Markdown berbasis template lokal atau AI opsional, lengkap dengan riwayat versi dan cek fakta sebelum terbit.</p>
              </article>
            </div>
          </div>
        </section>

        <section id="ekosistem" className="lp-section">
          <div className="lp-wrap">
            <div className="lp-section-head">
              <span className="lp-pill lp-pill-light">1 Akun · 5 Produk SaaS</span>
              <h2>Ekosistem H One Hospitality</h2>
              <p>Mulai dari H One SEO untuk menarik trafik organik, lalu aktifkan modul lanjutan tanpa pindah akun atau migrasi data properti.</p>
            </div>
            <div className="lp-suite-row">
              {SUITE_ROADMAP.map((item) => (
                <article key={item.name} className={`lp-suite-card ${item.active ? "active" : ""}`}>
                  <div className="lp-suite-step">{item.step}</div>
                  <h3>{item.name}</h3>
                  <p>{item.desc}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="harga" className="lp-section lp-section-alt">
          <div className="lp-wrap">
            <div className="lp-section-head">
              <span className="lp-pill lp-pill-light">Harga Transparan · Bayar via DOKU</span>
              <h2>Mulai gratis, upgrade saat trafik properti tumbuh</h2>
              <p>Tanpa biaya tersembunyi. Aktivasi otomatis via DOKU Checkout (QRIS, Virtual Account, Kartu Kredit, dan E-Wallet).</p>
            </div>
            <div className="lp-grid-4">
              {TIER_ORDER.map((tier) => {
                const plan = HONE_SEO_PLANS[tier];
                const isFeatured = tier === "pro";
                return (
                  <article key={tier} className={`lp-price-card ${isFeatured ? "featured" : ""}`}>
                    <div>
                      {isFeatured && <span className="lp-pill lp-pill-light">Paling Populer</span>}
                      <h3 style={{ marginTop: isFeatured ? "8px" : 0 }}>{plan.name.replace("H One Hospitality - ", "")}</h3>
                      <p style={{ fontSize: "13px", color: "var(--muted)", marginTop: "4px" }}>{TIER_TAGLINES[tier]}</p>
                      <div className="lp-price-amount">
                        {formatIdr(plan.priceIdr)}
                        <span>{plan.priceIdr > 0 ? " / bln" : " selamanya"}</span>
                      </div>
                    </div>
                    <ul className="lp-price-features">
                      <li><Check size={15} aria-hidden="true" /> Hingga {plan.limits.max_properties} properti</li>
                      <li><Check size={15} aria-hidden="true" /> Audit teknis {plan.limits.max_audit_urls} URL / run</li>
                      <li><Check size={15} aria-hidden="true" /> {plan.limits.max_ai_credits_monthly} kredit AI brief &amp; draft / bln</li>
                      <li><Check size={15} aria-hidden="true" /> Hospitality Intent Clusterer &amp; Schema JSON-LD</li>
                      <li><Check size={15} aria-hidden="true" /> Local SEO &amp; GBP Scorecard</li>
                    </ul>
                    <Link href={tier === "free" ? "/" : "/#settings"} className={`button ${isFeatured ? "button-primary" : "button-secondary"}`}>
                      {tier === "free" ? "Mulai Gratis" : "Pilih via DOKU"}
                    </Link>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <section id="faq" className="lp-section">
          <div className="lp-wrap">
            <div className="lp-cta-banner">
              <div>
                <h2>Siap jadikan website properti mesin direct-booking?</h2>
                <p>Hubungkan Google Search Console dalam 5 menit, jalankan Hospitality Intent Clusterer, dan pasang JSON-LD Resort/Hotel Anda hari ini.</p>
              </div>
              <Link href="/" className="button button-primary">
                Buka H One Hospitality Sekarang <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-wrap lp-footer-inner">
          <BrandLockup />
          <span>© {new Date().getFullYear()} H One Hospitality SaaS · Built for direct-booking growth.</span>
        </div>
      </footer>
    </div>
  );
}
