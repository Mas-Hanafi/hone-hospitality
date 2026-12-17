# Implementation Plan

## Release sequence

### Phase 0 — Local MVP (starter implementation)

**Goal:** prove that the dashboard and editorial workflow are useful before integrating external services.

- [x] App Router + TypeScript foundation.
- [x] Responsive navigation and dashboard shell.
- [x] Demo data with visible disclaimer.
- [x] Website registry in local browser storage.
- [x] Keyword manager with intent/cluster/priority.
- [x] Article idea manager and status workflow.
- [x] Editorial schedule.
- [x] SEO audit checklist shell.
- [x] JSON backup/export.
- [x] Edit and delete sites, keywords, and articles, scoped per site.
- [x] Backup restore and keyword CSV import.
- [x] Unit tests for persistence, backup, and import (`npm test`).
- [x] Full accessibility review (text size, contrast, skip link, modal labels, and keyboard navigation).

**Exit criteria:** all current local CRUD actions persist after reload; JSON export can be parsed; mobile and desktop layouts are usable; demo metrics cannot be confused with actual data.

### Phase 1 — Google Search Console (first real integration)

**Goal:** replace demo performance cards with actual Search Console data.

Decision: local SQLite (`node:sqlite`, `data/seo.db`) instead of Supabase, because the app has one user on one computer. Update 13 December 2026: multi-device access uses the same SQLite schema on Turso (`docs/DEPLOY_VERCEL.md`). Supabase returns only if there is more than one user.

- [x] Local persistence layer.
- [x] Server-side OAuth with state and PKCE, read-only scope.
- [x] Refresh token encrypted on the server, never sent to the browser.
- [x] List verified properties, property selector, sync controls.
- [x] Search Analytics adapter: 16 months of daily totals; top queries and pages for 7, 28, and 90 days.
- [x] Sync time, date range, error handling; a failed sync keeps the last good data.
- [x] Real KPI cards only when synced, otherwise an empty state.
- [x] Server bound to localhost; API refuses other hosts and other websites.
- [x] Google Cloud credentials created by the owner (`docs/GOOGLE_SETUP.md`).
- [x] Totals compared with the Search Console UI using a real property (identical).

**Exit criteria:** selected property syncs successfully for a chosen range; totals can be reconciled with Search Console UI within the API's reporting characteristics; failed syncs do not overwrite the last good data; tokens remain inaccessible to browser code.

### Phase 2 — Content Intelligence

- [x] Keyword clustering for user-added terms (local deterministic clustering with human review preview).
- [x] Keyword-to-URL map with cannibalisation warnings.
- [x] Content brief template (works offline without AI keys).
- [x] Prompt templates and server-side provider adapter (`GEMINI_API_KEY` / `OPENAI_API_KEY`, optional).
- [x] Markdown content editor with safe live preview and word count.
- [x] Human review states, approval gate, and immutable version history.
- [x] Fact/source checklist.
- [x] Export article as Markdown (YAML frontmatter + body + verified references).

**Exit criteria:** a keyword can become an editable brief and a draft; all AI output is labelled; no AI output can publish itself.

### Phase 3 — Technical SEO crawler

- [x] Crawler runs on an owned/authorised URL only (validated against workspace; refuses `example.com`).
- [x] Check `robots.txt` before crawl (Allow/Disallow precedence, `Crawl-delay`, `Sitemap`).
- [x] Conservative rate limit (min 500 ms delay, sequential) and maximum pages per run (1–25).
- [x] SSRF protection (blocks private/loopback/link-local/metadata IPv4 & IPv6) and redirect validation (max 3 hops, same owned host).
- [x] Parse canonical, title, meta, headings, robots directives, links, alt text, sitemap, status codes.
- [x] Save audit run and issue evidence in SQLite (`seo_audits`), plus CSV/JSON export.
- [x] Compare current run with previous run (new, resolved, and persisted issues).

**Exit criteria:** repeatable audit of a controlled test site; no crawl of private IP ranges; crawler stops at configured limits; user can export findings.

### Phase 4 — GA4, Bing and backlink data

- [x] GA4 property selection and Data API (read-only OAuth scope `analytics.readonly`, observed landing-page sessions/engagement/conversions kept separate from GSC).
- [x] Bing Webmaster JSON/REST API adapter (`BING_WEBMASTER_API_KEY`, observed query & page stats).
- [x] Import/export backlink CSV with timestamped snapshots in SQLite (`backlink_snapshots`).
- [x] New/lost referring-domain change tracking between snapshots.
- [x] Separate observed data from third-party estimates (`observed`, `estimated`, `manual` labels everywhere).

**Exit criteria:** each provider's data is sourced and time-stamped; quota and disconnect cases are handled.

### Phase 5 — AI Visibility and Weekly Action Center

- [x] Prompt library by topic/intent (`ai_prompts`).
- [x] Manual capture first with provider/model/date/location context (`ai_visibility_tests`).
- [x] Record answer excerpt and validated cited URLs (auto-detects citations on owned domain).
- [x] Sampled mention/citation rate for the user's fixed prompt sample (explicitly framed as sampled tests, not universal share of voice).
- [x] Weekly review summary grounded in actual source metrics (GSC, Audit, Content, Backlinks, AI Visibility).
- [x] Task generation requires human review before becoming an active task (`seo_tasks`).

**Exit criteria:** AI visibility metrics are described as sampled tests, not universal share of voice; weekly recommendations link to evidence.

## Suggested build order for the coding agent

1. Read this plan, PRD, and architecture before editing code.
2. Inspect the existing implementation and preserve working UI.
3. Fix TypeScript/lint errors, if any.
4. Separate app data types from `app/page.tsx` into `lib/domain/types.ts`.
5. Add a storage repository interface and localStorage adapter.
6. Add CRUD edit flows and confirm destructive actions.
7. Add automated tests for repository functions.
8. Prepare Supabase migration and RLS tests.
9. Only then implement the Google OAuth integration.

## Definition of done for any feature

- Requirement and acceptance criteria are documented.
- Loading, empty, success, and failure states exist.
- Data provenance is visible where relevant.
- Sensitive data never enters the client bundle or localStorage.
- No demo fixture is mixed with production metrics.
- TypeScript and lint pass.
- User-facing behavior is tested.
- README and environment example are updated.
