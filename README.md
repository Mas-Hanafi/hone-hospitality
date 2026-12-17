<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/hone-wordmark-white.svg">
    <img src="docs/brand/hone-wordmark-black.svg" alt="H'ONE" height="48">
  </picture>
</p>

# H One SEO Dashboard

Formerly "Personal AI SEO Studio"; the documents in `docs/` still use that name.

A free-first, personal SEO workspace. It runs on your own computer or privately on Vercel: manage websites, keywords, article ideas, and editorial statuses, and see real Google Search Console data for sites you own. No paid services.

> **Important:** The `example.com` site shows illustrative demo metrics. Your own sites only ever show real data synced from Google Search Console ([setup](docs/GOOGLE_SETUP.md)), GA4 Data API, Bing Webmaster Tools (`BING_WEBMASTER_API_KEY`), read-only technical audits, or timestamped backlink CSV imports (explicitly labelled `Observed` vs `Estimated` vs `Manual`). Content briefs and drafts work locally via templates and Markdown, or optionally with `GEMINI_API_KEY` / `OPENAI_API_KEY` (always labelled as AI suggestions and requiring human approval). Do not use the demo numbers as website performance data.

**Demo:** https://hone-seo-demo.vercel.app — sample data only, nothing is saved.

## What is included

- `app/` — Next.js App Router entry and responsive styling.
- `components/` — workspace UI, shared pieces, and the logo.
- `lib/workspace.ts` — data types, validation, backup parsing, and CSV import, with tests beside it.
- `lib/search-console.ts`, `lib/server/` — Search Console sync, Google sign-in, owner login, and SQLite/Turso storage.
- `docs/GOOGLE_SETUP.md` — how to connect Google Search Console (Indonesian).
- `docs/DEPLOY_VERCEL.md` — how to put the dashboard online (Indonesian).
- `docs/PRD.md` — product requirements and acceptance criteria.
- `docs/SYSTEM_ARCHITECTURE.md` — application and integration architecture.
- `docs/DATABASE_SCHEMA.md` — proposed relational data model.
- `docs/IMPLEMENTATION_PLAN.md` — staged engineering backlog.
- `docs/REFERENCE_LINKS.md` — official technical references checked for this starter.
- `RUN_WINDOWS.md` — Windows 11 setup instructions.
- `supabase/migrations/0001_initial_schema.sql` — proposed Supabase Postgres schema with row-level security.

## Requirements

- Node.js **22.18 or newer** (TypeScript tests and scripts without a build step).
- npm 10+ recommended.
- Windows 11, macOS, or Linux.

## Run locally

For Windows-specific steps, see [`RUN_WINDOWS.md`](RUN_WINDOWS.md).

1. Extract this folder.
2. Open the folder in VS Code (or your preferred editor).
3. Open a terminal in the project root.
4. Run:

```bash
npm install
npm run dev
```

5. Open `http://localhost:3000`.

If PowerShell blocks `npm`, use a terminal profile that permits local development scripts or run the commands from Git Bash / Windows Terminal.

## First test

1. Open **Websites** and add a website you own or are authorised to manage.
2. Open **Keywords** and add 3–5 target keywords.
3. Open **Content** and create an article idea.
4. Change its status through Idea → Research → Draft → Review → Ready → Published as work progresses.
5. Open **Calendar** to inspect its due date.
6. Use **Download backup** to download your workspace JSON, and **Settings → Restore backup** to load it again.
7. Switch between **EN (US)** (default) and **ID** anytime from the bottom of the sidebar.

Keywords and articles belong to the active website. **Impor CSV** accepts the columns Keyword, Intent, Cluster, and Priority, or a Search Console query export (only the query text is imported).

The `example.com` entry is a demo. Add your own site, then connect it in **Pengaturan**.

## Data storage and backup

Everything (websites, keywords, articles, Search Console data, and the encrypted Google token) lives in one SQLite database: `data/seo.db` on this computer, or Turso when `TURSO_DATABASE_URL` is set.

- The JSON backup covers websites, keywords, and articles. To back up the rest, copy `data/` while the server is stopped.
- Data that older versions kept in the browser moves to the database the first time the dashboard opens. The browser copy is left as it was.
- With `npm run dev` on `localhost` there is no login and the server only accepts connections from this computer. A production build (`npm start`, Vercel or any other host) always asks for login, and only the Google account in `OWNER_EMAIL` can sign in.

To put it online, see [`docs/DEPLOY_VERCEL.md`](docs/DEPLOY_VERCEL.md) (Indonesian).

## Cost policy

The project is designed around free tiers, not a promise that every service will always be free. The local MVP costs nothing beyond the computer and internet connection. Google API use has quotas; Supabase Free may pause inactive projects; and Vercel Hobby is restricted to personal/non-commercial use under Vercel's terms. Review provider terms before using the app for commercial work.

## Current scope boundaries

Not implemented yet (by design / non-goals):

- Paid keyword search volume / difficulty providers.
- Automatic backlink exchange or bulk link creation.
- Automatic CMS publishing.

Human editorial approval remains mandatory across content, AI suggestions, and weekly task proposals.

## Recommended next action

All planned phases (Phase 0 through Phase 5) in `docs/IMPLEMENTATION_PLAN.md` are implemented. Start locally with `npm run dev` or deploy privately via `docs/DEPLOY_VERCEL.md`.

## License

MIT, see [`LICENSE`](LICENSE). The H'ONE name and logo are not covered by the licence.
