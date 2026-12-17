# H One Hospitality SaaS — Phase 0 Pre-Build Specification

> **Status:** Approved & Locked (2026-12-17)  
> **Scope:** Tahap 0 (0.1 – 0.6) sebelum dan sebagai fondasi Fase 1 (**H One SEO — Hospitality Edition**) dan seluruh ekosistem SaaS **H One Hospitality** (Fase 1–5).

---

## 0.1 ICP & Validasi Masalah

### Target Pembeli Pertama (ICP)
- **Segmen utama:** Boutique hotel, resort, villa cluster, glamping, dan eco-park/destinasi wisata independen (10–80 unit) di Indonesia (Tahap 1: DIY/Jawa/Bali/Lombok; Tahap 2: SEA & global).
- **Decision maker:** Owner properti, General Manager (GM), atau Marketing/Revenue Manager yang saat ini tidak punya tim SEO khusus.
- **Anti-ICP (bukan target v1):** Jaringan hotel internasional (Marriott/Accor — sales cycle panjang, sistem korporat) dan homestay 1–2 kamar tanpa website sendiri.

### 3 Masalah Utama yang Rela Dibayar Bulanan
1. **Ketergantungan komisi OTA (15–25%):** Tamu lebih sering menemukan properti lewat Traveloka/Tiket/Agoda/Booking.com daripada website langsung.
2. **Traffic website ada tapi tidak terukur & tidak jadi booking:** Pemilik punya website & GSC/GA4, tapi tidak tahu keyword mana yang dekat halaman 1, mana yang intent-nya siap booking (staycation, villa private pool, paket wedding/MICE), dan halaman apa yang harus dibuat/diperbaiki.
3. **Visibilitas lokal & AI Search tertinggal:** Profil Google Business Profile (GBP) tidak terawat dan website tidak punya Schema Markup (`Hotel`/`Resort`, `FAQPage`, `Offer`, `Event`), sehingga kalah di Google Maps, rich snippets, dan jawaban AI (ChatGPT/Google AI Overview).

---

## 0.2 Positioning, Packaging & Pricing

### Positioning
**"Platform SaaS pertumbuhan direct-booking untuk bisnis hospitality — mulai dari SEO & Local Search, lalu Concierge AI, Direct Booking, CRM Tamu, dan Campaign."**

Satu akun H One = bisa aktifkan produk per modul (*land-and-expand*).

### Tier Paket — Fase 1 (H One SEO — Hospitality Edition)

| Tier | Harga ID (Bulanan) | Harga Global (USD) | Properti | Fitur & Kuota Utama |
|---|---:|---:|---:|---|
| **Free / Pilot** | Rp 0 | $0 | 1 | GSC + GA4 + Bing sync, Audit teknis (5 URL/hari), Schema Generator, Local SEO/GBP checklist, 5 AI brief/bulan |
| **Starter** | Rp 299.000 | $29 | 1 | Semua Free + Audit hingga 50 URL/run, Hospitality Keyword Clusterer, 30 AI brief/draft/bulan, Weekly Digest |
| **Pro** | Rp 699.000 | $69 | Hingga 3 | Semua Starter + Audit 250 URL/run, 150 AI brief/draft/bulan, Backlink monitor, Multi-user (hingga 5 staff), Export laporan PDF/HTML statis |
| **Multi-Property / Group** | Rp 1.499.000+ | $149+ | Hingga 10+ | Semua Pro + White-label report, dedicated onboarding, akses awal modul Concierge AI & Direct Booking |

### Payment Gateway
- **Indonesia (Utama):** **DOKU Checkout (Jokul)** — konsisten dengan setup pembayaran yang sudah jalan di Drini Park Resort Web Admin (QRIS, Virtual Account, Kartu Kredit, E-Wallet).
- **Global (Tahap 2, opsional):** Lemon Squeezy atau Paddle bila ekspansi luar negeri butuh Merchant of Record.

---

## 0.3 Arsitektur Shared SaaS H One (One Account, Multi-Product)

Semua produk H One (SEO, Concierge AI, Direct Booking, Guest CRM, Campaigns) berbagi **1 core platform** di **Neon Serverless Postgres** (`@neondatabase/serverless`) + Next.js App Router (alasan pilih Neon: free tier mendukung banyak project + database branching dev/prod tanpa batas 2 project seperti Supabase):

```text
public.users (Google OAuth / Better Auth / Neon Auth)
  └── organizations (Tenant / Group Hospitality)
        ├── organization_members (role: owner | admin | marketing | staff)
        ├── subscriptions & entitlements (plan per produk: seo, concierge, booking, crm, campaigns)
        ├── usage_events (meter AI credit, crawl URL, WA messages)
        ├── seo_workspaces (state workspace SEO per tenant)
        └── properties (1 org bisa punya banyak properti: hotel/resort/villa/park)
              ├── gbp_checklists & generated_schemas           ← Fase 1: Local SEO + Schema
              ├── concierge_bots & conversations               ← Fase 2: H One Concierge AI
              ├── booking_units & reservations                 ← Fase 3: H One Direct Booking
              ├── guests & guest_tags                          ← Fase 4: H One Guest CRM
              └── campaigns & broadcasts                       ← Fase 5: H One Campaigns
```

### Aturan Isolasi & Keamanan
- **Strict Row-Level Security (RLS):** Setiap tabel tenant memiliki `organization_id` dan policy berbasis keanggotaan di `organization_members` menggunakan session setting Postgres `app.current_user_id`.
- **Secret Handling:** OAuth refresh token & API key tidak pernah dikirim ke client dan disimpan terenkripsi server-side (AES-GCM / server-only secret).
- **Brand Rule:** Seluruh UI memakai aset H'ONE lokal di repo (`components/brand.tsx`, `app/icon.svg`, `app/apple-icon.png`), tanpa link eksternal ke folder kit.
- **Migration:** Schema SQL Neon-native siap pakai ditulis di `db/migrations/0001_hone_saas_neon.sql`.

---

## 0.4 Scope MVP Fase 1 (Tegas: Masuk v1 vs Tunda)

| Masuk v1 (Sekarang) | Tunda ke v1.1 / Fase 2+ |
|---|---|
| Multi-tenant schema SQL + RLS (`0002_hone_saas_multitenant.sql`) | Self-serve Midtrans/Stripe webhook live checkout (bangun di 1.3 setelah pilot) |
| **Hospitality Keyword Intent Clusterer** (Staycation, Kamar/Villa, Lokasi/Near Me, MICE/Event, Wedding, F&B/Spa, Brand vs OTA) | Auto-sync Google Business Profile API live (butuh akses Google Business Profile API approval terpisah) |
| **Schema Markup Generator & Validator** (`Hotel`/`Resort`/`LodgingBusiness`, `FAQPage`, `Event`, `Offer`) + output JSON-LD siap pasang | Automated rank tracker harian pihak ketiga (mahal; pakai data observasi GSC dulu) |
| **Local SEO & GBP Readiness Scorecard** (NAP, kategori, foto, ulasan, direct booking link, local citations) + checklist tersimpan | AI Chatbot WA / Direct Booking engine (Fase 2 & 3) |
| UI tab khusus **Hospitality SEO** terintegrasi di `H One SEO Dashboard` (ID & EN) | White-label multi-agency portal |

---

## 0.5 Legal, API Limit & Unit Economics

### Verifikasi Google OAuth (PENTING — Jalur Kritis)
- Scope `webmasters.readonly` (GSC) dan `analytics.readonly` (GA4) adalah **Sensitive Scopes** di Google Cloud.
- Selama mode **Testing**, maksimal 100 test user (cukup untuk Pilot 1–10 properti).
- Untuk **Public SaaS Launch**, wajib ajukan **Google OAuth App Verification** (butuh Privacy Policy, Terms of Service, domain terverifikasi, dan video demo OAuth flow; proses 1–3 minggu). **Ajukan minimal 3 minggu sebelum public launch.**

### Estimasi Unit Economics per Tenant (Tier Starter Rp 299.000/bln)
- **Hosting (Vercel + Neon Serverless Postgres shared):** ~Rp 5.000 – Rp 15.000 / tenant / bulan (pada skala 20+ tenant; 0 biaya saat idle/pilot).
- **AI Brief/Draft (30x/bulan pakai Gemini Flash / Haiku):** ~Rp 3.000 – Rp 10.000 / tenant / bulan.
- **Crawler Audit (read-only HTTP fetch, dibatasi 50 URL/run):** ~Rp 1.000 / tenant / bulan.
- **Estimasi Gross Margin:** **> 85%** (aman untuk diskon tahunan & biaya payment gateway ~2–3%).
- **Guardrail wajib:** Rate limit per `organization_id` pada endpoint `/api/ai/*` dan `/api/audit`, plus pencatatan `usage_events`.

---

## 0.6 Rencana Pilot Customer (#1)

- **Pilot #1:** **Drini Park** (properti internal/partner utama).
- **Target Pilot 14 Hari:**
  1. Hubungkan GSC + GA4 properti pilot.
  2. Jalankan Hospitality Keyword Intent Clusterer untuk menemukan 10+ peluang keyword *striking distance* (posisi 4–20) non-OTA.
  3. Generate & pasang JSON-LD `Resort`/`LodgingBusiness` + `FAQPage` di halaman utama & paket.
  4. Lengkapi Local SEO & GBP Readiness Scorecard hingga skor >= 85%.
  5. Ukur baseline klik organik & rasio klik Brand/Direct vs Non-Brand untuk studi kasus landing page H One SEO.
