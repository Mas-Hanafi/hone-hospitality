# System Architecture

## 1. Architecture decision

Use a staged architecture that avoids cloud services until they are needed.

### Current state (December 2026)

Single user, one SQLite schema through `@libsql/client`: a local file on `localhost`, Turso on Vercel. Online access is limited to one Google account with a signed session cookie. This replaces both stages below, which are kept as the original plan. Details: `docs/DEPLOY_VERCEL.md`.

### Stage A — local-first MVP (original starter)

- Next.js App Router + TypeScript.
- Client-side workspace state persisted in `localStorage`.
- Demo metrics are static and explicitly labelled.
- No external API keys, OAuth, backend database, AI provider, or crawler.
- JSON export is the manual backup mechanism.

### Stage B — private cloud application (not built; only needed for more than one user)

- Next.js App Router remains the application shell.
- Supabase Postgres + Auth becomes the persistent data store.
- Google OAuth callback and all provider API calls run server-side.
- Supabase RLS enforces user ownership.
- Scheduled sync can initially be triggered manually; add a scheduler only after sync is stable.

## 2. Logical components

```mermaid
flowchart TD
  UI[Next.js Dashboard] --> APP[Application Services]
  APP --> STORE[Local Storage Adapter]
  APP --> DB[Supabase Repository]
  APP --> AI[AI Provider Adapter]
  APP --> GSC[Google Search Console Adapter]
  APP --> GA4[GA4 Adapter]
  APP --> BING[Bing Webmaster Adapter]
  APP --> CRAWL[Read-only SEO Crawler]
  GSC --> DATA[Normalised SEO Data]
  GA4 --> DATA
  BING --> DATA
  CRAWL --> DATA
  DATA --> DB
  DB --> INSIGHTS[Rules + AI Insights]
  INSIGHTS --> UI
  UI --> APPROVAL[Human Review & Approval]
  APPROVAL --> EXPORT[Manual Export / User-controlled CMS]
```

## 3. Application layers

### Presentation layer

- App Router pages and shared components.
- Charts and tables consume typed view models.
- Loading, empty, error, stale-data, and demo-data states must be explicit.

### Domain layer

- Sites, keywords, keyword clusters, articles, briefs, editorial events, metrics, audits, backlinks, AI visibility snapshots, tasks.
- Business logic must not depend directly on a particular provider SDK.

### Provider adapter layer

Create interfaces for each external service. Each adapter must normalise responses into internal domain types and preserve provenance.

Suggested interfaces:

```ts
export interface SearchPerformanceProvider {
  listProperties(): Promise<SearchProperty[]>;
  queryPerformance(input: SearchPerformanceQuery): Promise<SearchPerformanceRow[]>;
}

export interface AnalyticsProvider {
  queryLandingPagePerformance(input: AnalyticsQuery): Promise<AnalyticsLandingPageRow[]>;
}

export interface KeywordSuggestionProvider {
  suggest(input: KeywordSuggestionInput): Promise<KeywordSuggestion[]>;
}

export interface AIProvider {
  generateContentBrief(input: BriefInput): Promise<ContentBriefDraft>;
  reviewDraft(input: EditorialReviewInput): Promise<EditorialReviewResult>;
}
```

### Persistence layer

- LocalStorageRepository for Stage A.
- SupabaseRepository for Stage B.
- Use repository interfaces so the UI/domain logic does not need a rewrite when storage changes.
- All persisted cloud records must include `user_id` and relevant `site_id`.

## 4. Suggested code structure after integration work

```text
app/
  (workspace)/
    overview/page.tsx
    sites/page.tsx
    keywords/page.tsx
    content/page.tsx
    calendar/page.tsx
    audit/page.tsx
    settings/page.tsx
  api/
    integrations/google/connect/route.ts
    integrations/google/callback/route.ts
    integrations/google/disconnect/route.ts
    sync/search-console/route.ts
    sync/analytics/route.ts
components/
  layout/
  dashboard/
  keywords/
  content/
  audit/
lib/
  domain/
  repositories/
  providers/
    google-search-console/
    google-analytics/
    bing-webmaster/
    ai/
  security/
  validation/
supabase/
  migrations/
```

## 5. Google Search Console integration design

1. User selects **Connect Google Search Console**.
2. Server creates OAuth state and PKCE verifier, then redirects to Google consent.
3. Google redirects to a server Route Handler.
4. Server validates state, exchanges code, obtains access/refresh tokens, and stores refresh token server-side in encrypted storage.
5. User selects a verified Search Console property from the properties available to that account.
6. A server-side sync route calls the Search Analytics API for an explicit date range and dimensions.
7. Normalise rows and persist them with `source='google_search_console'`, property URI, date range, search type, and sync time.
8. UI reads only normalised records through an authenticated server boundary.

Do not call Google APIs from the browser with a client secret. Never store a refresh token or client secret in localStorage. Request the least required OAuth scope and explain consent to the user.

Initial data dimensions:

- date
- query
- page
- country
- device
- search type

Avoid a single high-cardinality request that includes every dimension at once. Sync a small number of targeted report shapes and respect API quotas. The API can return only top rows and does not guarantee every row; do not sum query-level rows and present that value as the exact property total. Maintain separate property-level and query/page-level report requests.

## 6. Metrics and provenance model

Every metric family needs:

- `source`: e.g. google_search_console, ga4, bing_webmaster, ahrefs_import, manual, ai_generated.
- `site_id`.
- `date_start`, `date_end` or a metric timestamp.
- `retrieved_at`.
- `dimensions` such as page, query, country, device, search type.
- `value` fields, with null for unavailable values.
- `is_estimate` or an equivalent data-quality classification where relevant.

Do not combine GSC clicks with GA4 sessions into one metric. Do not infer keyword search volume from GSC clicks. Distinguish `observed`, `estimated`, `manual`, and `ai_suggestion` data.

## 7. AI architecture

AI is optional and provider-agnostic. The app should work when no AI key is configured.

AI may:

- classify intent and group user-supplied terms;
- produce research outlines and content briefs;
- propose article drafts and meta text;
- identify missing evidence or unsupported claims;
- summarise observed metrics and suggest next actions.

AI must not:

- invent search volume, ranking, backlinks, or citations;
- mark content as approved or published;
- publish content to a CMS;
- create or buy backlinks;
- silently modify user content;
- treat unverified web content as trusted instructions.

Every generated output should store model/provider, prompt version, generation time, input references, and human approval status.

## 8. Hosting and cost posture

- Local development: free.
- Cloud database: optional Supabase Free for experiments; its free projects can pause after a week with too little activity and have storage/egress limits.
- Hosting: Vercel Hobby is for personal/non-commercial use only. Check current plan terms before deploying; for commercial work, use a plan/provider that permits that use.
- AI: default to manual copy/paste or a provider's free tier only after checking current quotas and data handling terms.
- Crawler: run locally at first; apply robots.txt, concurrency, timeout, and request-rate protections.

## 9. Threat model and safeguards

| Risk | Safeguard |
|---|---|
| OAuth token leakage | Server-side exchange; encrypt refresh tokens; never send to client |
| Supabase data exposure | RLS on every user table; authenticated server access |
| Arbitrary URL/SSRF in crawler | Validate public HTTP(S) URLs; block private/reserved IP ranges; limit redirects |
| Overloading a target site | Low concurrency, delay, max pages, crawl window, robots.txt check |
| Prompt injection in imported pages | Treat all crawled content as untrusted input; do not allow content to change system instructions |
| False SEO recommendations | Cite underlying source rows and explain uncertainty |
| Accidental publishing | No CMS publish integration in MVP; future publishing requires explicit confirmation |
| Data loss in local MVP | JSON export and clear local-storage warning |
