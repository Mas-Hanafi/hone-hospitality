# H One Hospitality — SaaS Product Roadmap & Schedule

> **Status:** Complete v1 Suite (Tahap 0 + Fase 1–5 seluruhnya LIVE di Neon Postgres & Vercel Production)  
> **Updated:** 2026-12-18  
> **Konvensi coret:** Item selesai ditandai `- [x] ~~Nama item~~ (YYYY-MM-DD)`  
> **Brand:** Wajib pakai kit H'ONE (`hone-brand`), salin aset ke repo (jangan link eksternal).  
> **Spec Fase 0:** `docs/HONE_SAAS_PHASE0_SPEC.md`

---

## Ringkasan Suite Produk (Top 5 Prioritas)

Produk dibangun sebagai **ekosistem SaaS H One Hospitality** (multi-tenant, dijual ke hotel/resort/villa/F&B/glamping), bukan tool internal saja. Urutan bangun mempertimbangkan *time-to-market* + fondasi shared (auth, tenant, billing, brand) yang dipakai ulang di semua produk.

| Urutan Bangun | Rank Potensi | Produk H One SaaS | Sumber Ide | Alasan Urutan | Status |
|---|---|---|---|---|---|
| **Fase 1 (Aktif)** | #3 | **H One SEO (Hospitality Edition)** | #8 SEO Toolkit SaaS | Codebase `H One SEO Dashboard` sudah ada → paling cepat jadi SaaS pertama (*wedge product*) + sekaligus bangun fondasi multi-tenant & billing H One | `[~]` In Progress (Tahap 0 & Modul 1.2 selesai) |
| **Fase 2 (Selesai)** | #1 | **H One Concierge AI** | #20 AI Chatbot Builder | Tangkap trafik dari SEO/WA/web → ubah pertanyaan tamu 24/7 jadi lead booking; nilai jual SaaS paling mudah dipahami owner hotel | `[x]` Selesai & Deploy Vercel (KB, Simulator, Lead Inbox, Public Widget, WA Webhook) |
| **Fase 3 (Selesai)** | #2 | **H One Direct Booking** | #12 Appointment Booking SaaS | Tutup funnel jadi transaksi langsung (kamar/vila/spa/MICE/wedding) → potong komisi OTA 15–25% | `[x]` Selesai & Deploy Vercel (Katalog, Cek Ketersediaan, Checkout DOKU Full/DP 30%, `/book/[orgSlug]`, Integrasi Concierge AI) |
| **Fase 4 (Selesai)** | #4 | **H One Guest CRM** | #7 CRM for Small Business | Simpan profil tamu, riwayat stay, preferensi, segmen repeat guest dari data Chatbot + Booking | `[x]` Selesai & Deploy Vercel (Sync otomatis Booking + Concierge, Import CSV, 6 Segmen, WA 1-klik) |
| **Fase 5 (Selesai)** | #5 | **H One Campaigns** | #5 Email/WA Marketing SaaS | Promo musiman, pre-arrival upsell, win-back; butuh data segmen dari Fase 4 | `[x]` Selesai & Deploy Vercel (4 Template Hospitality, Target Segmen CRM, Jadwal, Broadcast WA & Tracking Konversi) |

---

## Schedule & Checklist Eksekusi

### Tahap 0 — Pre-Build (SELESAI)
Spec lengkap terkunci di `docs/HONE_SAAS_PHASE0_SPEC.md`.

- [x] ~~**0.1 Kunci ICP & Validasi Masalah** — Target boutique hotel/resort/villa/destinasi 10–80 unit di ID + 3 pain point utama~~ (2026-12-17)
- [x] ~~**0.2 Positioning, Packaging & Pricing** — Tier Free/Starter (Rp 299rb)/Pro (Rp 699rb)/Group (Rp 1,499jt), kuota, Midtrans/Xendit + LemonSqueezy/Paddle~~ (2026-12-17)
- [x] ~~**0.3 Arsitektur Shared SaaS H One** — Skema 1 akun → multi-properti → 5 produk di **Neon Serverless Postgres** + SQL RLS di `db/migrations/0001_hone_saas_neon.sql`~~ (2026-12-17)
- [x] ~~**0.4 Scope MVP Fase 1 (Cut yang tidak perlu)** — Daftar tegas v1 vs v1.1 terkunci~~ (2026-12-17)
- [x] ~~**0.5 Cek Legal, API Limit & Biaya Operasional** — Jalur kritis Google OAuth verification & estimasi unit economics (>85% gross margin)~~ (2026-12-17)
- [x] ~~**0.6 Setup Pilot Customer (#1)** — Rencana pilot 14 hari Drini Park terkunci~~ (2026-12-17)

---

### Fase 1 — H One SEO (Hospitality Edition)
Target: 3–4 minggu.

- [x] ~~**1.1 Multi-Tenant & Auth Upgrade (Neon Postgres)** — Ubah `H One SEO Dashboard` dari personal app → multi-tenant SaaS~~ (2026-12-17)
  - [x] ~~Schema SQL Neon-native (`users`, `organizations`, `organization_members`, `subscriptions`, `usage_events`, `properties`, `seo_workspaces`, `gbp_checklists`, `generated_schemas`, `payment_transactions`) + RLS di `db/migrations/0001_hone_saas_neon.sql`~~ (2026-12-17)
  - [x] ~~Pasang `@neondatabase/serverless`, buat adapter `lib/server/neon.ts`, dan script migrasi `scripts/migrate-neon.mjs`~~ (2026-12-17)
  - [x] ~~Buat project Neon live `H One Hospitality SaaS` (`twilight-lab-33198154`, `aws-ap-southeast-1`), simpan `DATABASE_URL` di `.env.local`, dan jalankan `npm run db:migrate` (76 statement, 10 tabel aktif)~~ (2026-12-17)
  - [x] ~~Multi-tenant org/property API (`/api/tenant`, `lib/server/tenant.ts`) + sidebar `TenantSwitcher` (`components/tenant-switcher.tsx`) + live org/tier wiring ke Billing DOKU (`/api/billing/status`)~~ (2026-12-17)
- [x] ~~**1.2 Modul Hospitality Core** — Dibangun & teruji (`npm test` 60/60, `npm run lint`, `npm run build` lolos)~~ (2026-12-17)
  - [x] ~~Keyword cluster intent tamu (Rooms/Villas, Staycation, Location/Near Me, MICE, Wedding, F&B/Spa, Direct vs OTA + deteksi risiko OTA) di `lib/hospitality.ts`~~ (2026-12-17)
  - [x] ~~Schema Markup Generator + validator (`Resort`/`Hotel`/`LodgingBusiness` + `ReserveAction`, `FAQPage`, `Offer`, `Event`) dengan copy `<script type="application/ld+json">`~~ (2026-12-17)
  - [x] ~~Local SEO & Google Business Profile readiness scorecard (10 item berbobot) + tab **Hospitality SEO** di dashboard (`components/hospitality-seo.tsx`)~~ (2026-12-17)
- [ ] **1.3 Billing (DOKU Checkout) & Usage Guard**:
  - [x] ~~Engine DOKU Jokul HMAC-SHA256 signature + verifikasi webhook (`lib/doku.ts`, `lib/doku.test.ts`) + API routes `/api/billing/checkout`, `/api/billing/doku/webhook`, `/api/billing/status`~~ (2026-12-17)
  - [x] ~~Tier entitlements & usage guard (`lib/entitlements.ts`, `lib/entitlements.test.ts`) + panel UI **H One SaaS Billing (DOKU) & Neon Postgres** di tab Settings (`components/billing-panel.tsx`)~~ (2026-12-17)
  - [x] ~~DOKU Sandbox (`DOKU_CLIENT_ID` & `DOKU_SECRET_KEY`) tersimpan di `.env.local` & lulus smoke test live (`HTTP 200`, checkout link DOKU staging terbuat + Neon Postgres connected)~~ (2026-12-17)
  - [ ] Daftarkan webhook URL produksi (`https://<domain>/api/billing/doku/webhook`) di DOKU Dashboard & switch ke `DOKU_ENV=production` saat deploy Vercel
- [ ] **1.4 Landing Page & Beta Launch**:
  - [x] ~~Landing page produk **H One Hospitality** (`/landing`) dengan brand H'ONE, 5-produk roadmap, dan pricing DOKU (`app/landing/page.tsx`, `app/landing/landing.css`)~~ (2026-12-17)
  - [x] ~~Deploy ke Vercel Production (`https://hone-seo-dashboard.vercel.app`) + sync 5 env Neon & DOKU ke Vercel Secrets~~ (2026-12-17)
  - [ ] Onboarding pilot 14 hari Drini Park + matikan Vercel Deployment Protection saat public launch + ajukan Google OAuth App Verification

---

### Fase 2 — H One Concierge AI (Chatbot WA + Web)
- [x] ~~**2.1 Knowledge Base per Properti** — Tabel Neon `concierge_kb_items` + RLS (`db/migrations/0002_hone_concierge_ai.sql`), CRUD `/api/concierge/kb`, dan UI input rate card/FAQ/fasilitas/promo/SOP (`components/concierge-ai.tsx`)~~ (2026-12-17)
- [x] ~~**2.2 Simulator Chat 24/7 + Embed Widget Web & Handoff WA** — Engine KB retrieval grounded (`lib/concierge.ts`, `lib/concierge.test.ts`), `/api/concierge/chat`, kode embed iframe widget, dan tombol handoff `wa.me` 1-klik~~ (2026-12-17)
- [x] ~~**2.3 Lead Capture & Handover** — Tabel Neon `concierge_leads` + RLS, auto-extract kontak WA/email + tanggal + jumlah tamu + flag handoff, serta Lead Inbox (`/api/concierge/leads`)~~ (2026-12-17)
- [x] ~~**2.4 Public Widget Route (`/concierge/[orgSlug]`) & WhatsApp Business API Webhook** — Halaman widget publik tanpa login (`app/concierge/[orgSlug]/page.tsx`, `components/concierge-widget.tsx`, `/api/concierge/public/[orgSlug]`) + webhook Meta Cloud API (`/api/concierge/whatsapp/webhook`) + deploy Vercel~~ (2026-12-18)

---

### Fase 3 — H One Direct Booking
- [x] ~~**3.1 Katalog Unit/Layanan & Cek Ketersediaan** — Tabel Neon `booking_units` & `bookings` + RLS (`db/migrations/0003_hone_direct_booking.sql`), engine `lib/booking.ts` + `lib/booking.test.ts`, anti-overbooking overlap check, dan CRUD `/api/booking/units`~~ (2026-12-18)
- [x] ~~**3.2 Checkout & Payment Link DOKU (Lunas / DP 30%)** — Halaman publik `/book/[orgSlug]` (`app/book/[orgSlug]/page.tsx`, `components/public-booking.tsx`), API `/api/booking/{reservations,public/[orgSlug]}`, auto-confirm webhook DOKU (`HONE-BK-*`), tab **Direct Booking** (`components/direct-booking.tsx`), & tombol konfirmasi WA~~ (2026-12-18)
- [x] ~~**3.3 Integrasi dengan Concierge AI** — Concierge AI (web widget, simulator, & WhatsApp webhook) otomatis membagikan link `/book/[orgSlug]` properti ke calon tamu~~ (2026-12-18)

---

### Fase 4 — H One Guest CRM
- [x] ~~**4.1 Profil Tamu Terpusat** — Tabel Neon `guests` + RLS (`db/migrations/0004_hone_crm_campaigns.sql`), auto-sync 1-klik dari Direct Booking & Concierge Leads, impor CSV (`lib/crm-campaigns.ts`, `lib/server/crm-campaigns-db.ts`), dan API `/api/crm/guests`~~ (2026-12-18)
- [x] ~~**4.2 Tagging & Segmentasi** — Auto-segmentasi (`VIP`, `Repeat Guest`, `Family`, `Corporate/MICE`, `Wedding`, `Leisure`), filter segmen, & tab **Guest CRM** (`components/guest-crm.tsx`)~~ (2026-12-18)

---

### Fase 5 — H One Campaigns (Email & WA Marketing)
- [x] ~~**5.1 Template Kampanye Hospitality** — 4 template siap pakai (Pre-Arrival, Post-Stay Review, Promo Low Season, Win-Back) dengan variabel `{{guest_name}}`, `{{property_name}}`, `{{booking_url}}`~~ (2026-12-18)
- [x] ~~**5.2 Broadcast Terjadwal & Tracking Konversi** — Tabel Neon `campaigns` + RLS, API `/api/campaigns`, tab **Campaigns** (`components/campaigns.tsx`), target segmen CRM, broadcast WA, & tracking konversi booking~~ (2026-12-18)

---

## Log Perubahan
- **2026-12-17:** Roadmap & schedule awal dibuat (5 produk SaaS H One Hospitality + Tahap 0 Pre-Build).
- **2026-12-17:** Tahap 0 (0.1–0.6) selesai & dicoret (`docs/HONE_SAAS_PHASE0_SPEC.md`); Fase 1.2 Modul Hospitality Core (`lib/hospitality.ts`, `lib/hospitality.test.ts`, `components/hospitality-seo.tsx`, `components/workspace.tsx`) selesai & lolos test/lint/build.
- **2026-12-17:** Keputusan database dipindah dari Supabase ke **Neon Serverless Postgres** (free tier mendukung banyak project + branching, tanpa batas 2 project); migration Neon-native dibuat di `db/migrations/0001_hone_saas_neon.sql`.
- **2026-12-17:** Payment gateway ditetapkan ke **DOKU Checkout (Jokul)** (konsisten dengan Drini Park Resort web admin). Selesai: `@neondatabase/serverless` + `lib/server/neon.ts` + `scripts/migrate-neon.mjs` + `lib/doku.ts` + `lib/doku.test.ts` + `/api/billing/checkout` + `/api/billing/doku/webhook` (60/60 test, lint & build lolos).
- **2026-12-17:** Selesai `lib/entitlements.ts` + `lib/entitlements.test.ts` + `/api/billing/status` + UI `components/billing-panel.tsx` di tab Settings (64/64 test, lint & build 28/28 routes lolos).
- **2026-12-17:** Project Neon live `H One Hospitality SaaS` (`twilight-lab-33198154`, `aws-ap-southeast-1`) dibuat via Neon CLI, `DATABASE_URL` tersimpan di `.env.local`, dan migrasi `npm run db:migrate` berhasil (76 statement, 10 tabel + RLS aktif).
- **2026-12-17:** DOKU Sandbox live smoke test (`scripts/smoke-billing.mjs`) lulus `HTTP 200` (berhasil membuat link checkout staging DOKU + Neon connected); fix karakter ASCII DOKU di `lib/doku.ts` (`—` → `-`, hapus `#` di `callback_url`); 64/64 test pass.
- **2026-12-17:** Fase 1.1 selesai penuh — multi-tenant Neon org/property CRUD (`lib/server/neon.ts`, `lib/server/tenant.ts`, `/api/tenant`) + sidebar `TenantSwitcher` (`components/tenant-switcher.tsx`) + live org/plan wiring ke `/api/billing/status` & `components/billing-panel.tsx` (64/64 test, lint & build 29/29 routes lolos).
- **2026-12-17:** Landing page produk H One SEO (Hospitality Edition) selesai di `/landing` (`app/landing/page.tsx`, `app/landing/landing.css`); 64/64 test, lint & build 30/30 routes (static prerendered) lolos.
- **2026-12-17:** Rebrand ke **H One Hospitality** (`brand.tsx`, `layout.tsx`, `/landing`, `lib/doku.ts`), fix duplicate org race & `/ bln` nowrap, sync 5 env Neon+DOKU ke Vercel Production, dan deploy LIVE ke `https://hone-seo-dashboard.vercel.app`.
- **2026-12-17:** Fase 2 (2.1–2.3) **H One Concierge AI** selesai — migrasi Neon `0002_hone_concierge_ai.sql` live (12 tabel), engine `lib/concierge.ts` + `lib/concierge.test.ts`, API `/api/concierge/{kb,chat,leads}`, dan tab **Concierge AI** (`components/concierge-ai.tsx`); 68/68 test, lint & build 33/33 routes lolos.
- **2026-12-18:** Fase 2.4 selesai — Public Widget `/concierge/[orgSlug]` + `/api/concierge/public/[orgSlug]` + WhatsApp Business Cloud API webhook `/api/concierge/whatsapp/webhook` (69/69 test, lint & build 34/34 routes lolos) & deploy LIVE ke Vercel Production.
- **2026-12-18:** Fase 3 (3.1–3.3) **H One Direct Booking** selesai — migrasi Neon `0003_hone_direct_booking.sql` live (14 tabel), engine `lib/booking.ts` + `lib/booking.test.ts`, API `/api/booking/{units,reservations,public/[orgSlug]}`, auto-confirm DOKU webhook `HONE-BK-*`, halaman tamu `/book/[orgSlug]`, tab **Direct Booking**, & integrasi link booking otomatis di Concierge AI (72/72 test, lint & build 36/36 routes lolos) & deploy LIVE ke Vercel.
- **2026-12-18:** Fase 4 (**H One Guest CRM**) & Fase 5 (**H One Campaigns**) selesai penuh — migrasi Neon `0004_hone_crm_campaigns.sql` live (16 tabel), engine `lib/crm-campaigns.ts` + `lib/crm-campaigns.test.ts`, API `/api/crm/guests` & `/api/campaigns`, tab **Guest CRM** & **Campaigns**, update `/landing` (seluruh 5 produk aktif); 75/75 test, lint & build 38/38 routes lolos & deploy LIVE ke Vercel Production.
