<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/hone-wordmark-white.svg">
    <img src="docs/brand/hone-wordmark-black.svg" alt="H'ONE" height="48">
  </picture>
</p>

# H One Hospitality (Open-Source Suite)

An open-source, direct-booking growth suite for boutique hotels, resorts, villas, glamping, and destination parks. Run locally in **zero-config Dummy Data mode** for public demos and evaluation, or connect **Neon Serverless Postgres**, **DOKU Checkout**, **Google Search Console / GA4**, and **WhatsApp Business Cloud API** for production multi-tenant deployments.

> **Demo & Dummy Data Notice:** Out of the box (without `DATABASE_URL` or in public demo mode), all 5 modules load illustrative fictional dummy data (**Pantai Biru Boutique Resort (Demo)**) so anyone can explore the full platform safely without real customer data or paid services.

## 5-in-1 Hospitality Modules Included

1. **Hospitality SEO (`#hospitality`, `#keywords`, `#content`, `#audit`)** — Guest-intent keyword clusterer (Rooms/Villas, Staycation, Local/Near Me, MICE, Wedding, F&B/Spa, Direct vs OTA risk), JSON-LD Schema Generator & validator (`Resort`/`Hotel`/`LodgingBusiness` + `ReserveAction`, `FAQPage`, `Offer`, `Event`), Local SEO & GBP 10-item weighted scorecard, GSC/GA4/Bing sync, read-only crawler audit, and Markdown Content Studio.
2. **H One Concierge AI (`#concierge` & `/concierge/demo`)** — Grounded 24/7 property Knowledge Base (zero hallucinated rates), live guest chat simulator, auto-extracted WhatsApp/email leads, embeddable website widget, and Meta WhatsApp Business Cloud API webhook (`/api/concierge/whatsapp/webhook`).
3. **H One Direct Booking (`#booking` & `/book/demo`)** — Commission-free room, villa, spa, and MICE/wedding catalog, date-overlap availability check, full or 30% DP checkout via DOKU Jokul, auto-confirm webhook (`HONE-BK-*`), and automatic booking link sharing inside Concierge AI.
4. **H One Guest CRM (`#crm`)** — Unified guest profiles auto-synced from Direct Booking & Concierge AI, CSV import, automatic segmentation (`VIP`, `Repeat Guest`, `Family`, `Corporate/MICE`, `Wedding`, `Leisure`), and 1-click WhatsApp follow-up.
5. **H One Campaigns (`#campaigns`)** — Ready-to-use hospitality campaign templates (Pre-Arrival, Post-Stay Review, Low-Season Promo, Win-Back), CRM segment targeting, live variable preview (`{{guest_name}}`, `{{property_name}}`, `{{booking_url}}`), and conversion tracking.

## Quick Start (Zero-Config Dummy Data Mode)

Requirements: **Node.js 22.18+**

```bash
git clone <your-repo-url>
cd hone-hospitality
npm install
npm run dev
```

Open in your browser:
- **Dashboard:** `http://localhost:3000`
- **Product Landing Page:** `http://localhost:3000/landing`
- **Public Concierge Widget (Dummy Demo):** `http://localhost:3000/concierge/demo`
- **Public Direct Booking Page (Dummy Demo):** `http://localhost:3000/book/demo`

## Optional Production Integrations (`.env.local`)

Copy `.env.example` to `.env.local` only when you want live persistence and payments:

- **Neon Serverless Postgres (`DATABASE_URL`):** Run `npm run db:migrate` to apply all 4 multi-tenant SQL migrations (`db/migrations/0001..0004`, 16 tables with strict RLS).
- **DOKU Checkout (`DOKU_ENV`, `DOKU_CLIENT_ID`, `DOKU_SECRET_KEY`, `APP_BASE_URL`):** Powers SaaS tier upgrades and Direct Booking payments (`POST /api/billing/checkout`, webhook `POST /api/billing/doku/webhook`).
- **Google Search Console & GA4 (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`):** See [`docs/GOOGLE_SETUP.md`](docs/GOOGLE_SETUP.md).
- **WhatsApp Business Cloud API (`WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`):** Connects `GET/POST /api/concierge/whatsapp/webhook`.

## Testing & Verification

```bash
npm test      # 75 unit tests across SEO, Hospitality, DOKU, Entitlements, Concierge, Booking, CRM & Campaigns
npm run lint  # ESLint (0 warnings/errors)
npm run build # Next.js 16 production build
```

## License

MIT — see [`LICENSE`](LICENSE).
