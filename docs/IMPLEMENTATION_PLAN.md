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
- [ ] Full accessibility review (text size and contrast are still below target).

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

- Keyword clustering for user-added terms.
- Keyword-to-URL map.
- Content brief template.
- Prompt templates and provider adapter.
- Markdown content editor.
- Human review states and immutable version history.
- Fact/source checklist.
- Export article as Markdown.

**Exit criteria:** a keyword can become an editable brief and a draft; all AI output is labelled; no AI output can publish itself.

### Phase 3 — Technical SEO crawler

- Crawler runs on an owned/authorised URL only.
- Check robots.txt before crawl.
- Conservative rate limit and maximum pages per run.
- SSRF protection and redirect validation.
- Parse canonical, title, meta, headings, robots directives, links, alt text, sitemap, status codes.
- Save audit run and issue evidence.
- Compare current run with previous run.

**Exit criteria:** repeatable audit of a controlled test site; no crawl of private IP ranges; crawler stops at configured limits; user can export findings.

### Phase 4 — GA4, Bing and backlink data

- GA4 property selection and Data API.
- Bing Webmaster JSON/REST API adapter.
- Import/export backlink CSV and provider sync where available.
- New/lost referring-domain change tracking.
- Separate observed data from third-party estimates.

**Exit criteria:** each provider's data is sourced and time-stamped; quota and disconnect cases are handled.

### Phase 5 — AI Visibility and Weekly Action Center

- Prompt library by topic/intent.
- Manual capture first; automated API integrations only where permitted and cost-effective.
- Capture provider/model/date/location context.
- Record answer excerpt and cited URLs.
- Mention/citation rate for the user's fixed prompt sample.
- Weekly review summary grounded in source metrics.
- Task generation requires review before becoming an active task.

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
