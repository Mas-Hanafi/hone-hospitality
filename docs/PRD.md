# Product Requirements Document

## 1. Product definition

**Product name:** Personal AI SEO Studio  
**Version:** 0.1 / MVP  
**Product type:** Private, single-owner SEO workspace  
**Primary operating principle:** AI-assisted, data-grounded, human-controlled.

Personal AI SEO Studio consolidates first-party website search analytics, keyword planning, editorial operations, content quality review, and technical SEO checks into one personal dashboard. It is intended for an individual publishing hobby or portfolio websites, not an SEO agency or enterprise platform.

## 2. Problem statement

A personal publisher commonly has to move between Search Console, Analytics, keyword tools, spreadsheets, an AI assistant, a CMS, and separate audit utilities. This produces fragmented insight and makes it difficult to connect the editorial decision (what to publish or improve) with measured outcomes (clicks, impressions, CTR, engagement, and indexing).

The product should provide one working area that helps answer:

1. What is happening with organic search performance?
2. Which query/page combinations deserve attention?
3. Which topics should be researched next?
4. Which article is at each editorial stage?
5. Which technical and on-page problems should be fixed first?
6. Did an optimisation or publication change produce a measurable result?

## 3. Target user and non-goals

### Primary user

One technically curious website owner/editor who manages one or a small number of personal websites and wants to avoid recurring SaaS subscriptions.

### Non-goals

- Agency client management, teams, roles, or billing.
- Enterprise rank tracking at high frequency.
- Unlimited keyword-volume databases.
- Automatic backlink acquisition or link exchange.
- Fully autonomous article generation and publication.
- Guaranteeing rankings, traffic growth, or AI citations.
- Scraping search engines in ways that violate provider terms.

## 4. Product principles

1. **Free-first:** prefer local execution and APIs/free tiers with clear quotas.
2. **Human approval:** AI outputs remain drafts until approved by the user.
3. **Evidence provenance:** every imported metric carries source, date range, and retrieval time.
4. **No fabricated metrics:** never invent search volume, keyword difficulty, clicks, or ranking data.
5. **Exportability:** the user can export their work and leave the platform.
6. **Safe integrations:** secrets and OAuth refresh tokens never enter browser storage or public source control.
7. **Small, useful cadence:** weekly data review and deliberate content production are preferred over mass publishing.

## 5. MVP scope

### P0 — local workspace

- Add, select, and remove personal websites.
- Persist sites, keywords, and article records in browser storage.
- Add keywords with search intent, topic cluster, and editorial priority.
- Add article ideas and target dates.
- Change article status: Idea, Research, Draft, Review, Ready, Published.
- View a simple editorial calendar.
- Export workspace data as JSON.
- Responsive dashboard with clear demo-data labels.

### P1 — Google Search Console

- Connect a Google account through OAuth 2.0 server-side flow.
- Select a verified Search Console property.
- Store encrypted refresh token server-side only.
- Sync query and page data for a selected date range.
- Store clicks, impressions, CTR, average position, search type, country/device dimensions when supported.
- Display last successful sync and source date range.
- Handle expired/revoked credentials, API quota errors, and partial data.

### P2 — keyword and content intelligence

- Keyword clustering based on user-supplied keywords and AI suggestions.
- Search-intent classification with editable labels.
- Keyword-to-URL mapping and cannibalisation warnings based on overlapping query/page data.
- Content brief generation using a selected keyword cluster.
- Draft editor with Markdown support.
- Fact-check checklist and citation/source notes.
- Version history and manual approval gate.

### P3 — technical SEO

- Crawl only domains the user owns or is authorised to inspect.
- Check HTTP status, title, meta description, H1, canonical, robots directives, internal links, image alt text, sitemap, and robots.txt.
- Respect robots.txt, rate limits, and crawl-delay guidance where applicable.
- Provide issue severity, evidence, affected URL, and suggested remediation.
- No changes to the website are made automatically.

### P4 — extensions

- GA4 Data API integration.
- Bing Webmaster Tools JSON/REST API integration.
- Backlink data import/sync from a provider that permits it.
- Sample-based AI Search visibility tests with saved prompts and recorded result snapshots.
- Weekly SEO summary and action recommendations.

## 6. Functional requirements

| ID | Requirement | Priority | Acceptance evidence |
|---|---|---:|---|
| FR-001 | Create and manage multiple website records | P0 | User adds two domains and switches active site |
| FR-002 | Add/edit/delete keywords | P0 | Keyword list changes and persists after refresh |
| FR-003 | Store search intent, cluster, priority | P0 | Fields are visible and editable |
| FR-004 | Create article ideas with due date | P0 | New item appears in Content Studio and Calendar |
| FR-005 | Update article workflow status | P0 | Status persists after refresh |
| FR-006 | Export all local data to JSON | P0 | Valid JSON backup downloads |
| FR-007 | Clearly mark illustrative data | P0 | Demo banner and metric captions are visible |
| FR-008 | Connect Search Console securely | P1 | OAuth callback stores server-side token; no secret reaches browser |
| FR-009 | Sync GSC query/page metrics | P1 | Data rows carry property, period, dimensions, source, and sync timestamp |
| FR-010 | Generate editable content brief | P2 | User can edit, approve, and save brief |
| FR-011 | Maintain article version history | P2 | Each explicit save creates a recoverable version |
| FR-012 | Run a read-only technical audit | P3 | Issues include evidence and remediation guidance |
| FR-013 | Record AI visibility test snapshots | P4 | Prompt, model/source, timestamp, response excerpt, citations are stored |

## 7. Data integrity requirements

- Distinguish actual metrics, third-party estimates, and AI-generated suggestions.
- Store currency/locale only when relevant; SEO metrics are not money values.
- Store GSC average position exactly as a metric; do not present it as a fixed rank for every searcher.
- Keep source timezone and date range metadata.
- Do not assume zero means missing; store null for unavailable values.
- Keep raw API request metadata sufficient for debugging, without logging OAuth secrets.
- Mark imported data as stale after its last successful sync exceeds the configured freshness window.

## 8. UX requirements

- Desktop-first dashboard with responsive mobile layout.
- Clear sidebar navigation: Overview, Websites, Keywords, Content Studio, Editorial Calendar, SEO Audit, Settings.
- Avoid dense charts that do not lead to an action.
- Every recommendation must explain its evidence and proposed next step.
- Every AI-generated output must have an explicit draft/AI label.
- Data source and date range must be visible on all analytics pages.
- Destructive operations require confirmation and offer export first where appropriate.

## 9. Security and privacy

- Single owner for MVP, but database schema is user-scoped for future RLS.
- No credentials in localStorage.
- Use OAuth state/PKCE and server-side token exchange.
- Store refresh tokens encrypted at rest or in a managed secret store.
- Keep service-role keys server-side only.
- Apply strict Supabase row-level security to every user-owned table.
- Validate and sanitise user-entered URLs and imported content.
- Crawl only authorised sites, with conservative request rate limits.
- Provide disconnect/delete integration controls.

## 10. Success criteria

MVP success means the user can manage a website, keyword backlog, and article workflow without a paid SEO SaaS subscription. P1 success means actual Search Console data can be synced securely and used to produce a transparent weekly review.

Do not use ranking increases as an initial product acceptance criterion. Ranking and organic traffic are outcomes affected by many external factors; product acceptance should focus on data correctness, workflow usefulness, and reliable audit evidence.

## 11. Assumptions and risks

- First release has one owner and low usage volume.
- External free tiers can change; provider quota rules must be rechecked before launch.
- Keyword volume/difficulty data may not be available from free sources.
- AI API free tiers may have usage or data-training conditions.
- Local browser storage is not a substitute for cloud persistence or secure backup.
- Search result and AI answer outputs vary by date, geography, user context, and provider.
