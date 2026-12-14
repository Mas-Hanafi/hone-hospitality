# Technical References

Verified against provider documentation on 12 December 2026. Re-check terms, quotas, and endpoints immediately before implementing each integration because provider policies can change.

## Next.js

- App Router: https://nextjs.org/docs/app
- Installation and system requirements: https://nextjs.org/docs/app/getting-started/installation
- Route Handlers: https://nextjs.org/docs/app/getting-started/route-handlers

Current documentation identifies the App Router as the current file-system router and lists Node.js 20.9 as the minimum environment requirement. Next.js 16 documentation also recommends running ESLint directly rather than the removed `next lint` command.

## Google Search Console

- Search Console API overview: https://developers.google.com/webmaster-tools/v1
- Sites list: https://developers.google.com/webmaster-tools/v1/sites/list
- Search Analytics query: https://developers.google.com/webmaster-tools/v1/searchanalytics/query
- Search Analytics behaviour and limitations: https://developers.google.com/webmaster-tools/v1/searchanalytics
- Google OAuth web server flow: https://developers.google.com/identity/protocols/oauth2/web-server

Implementation notes:
- Use the read-only scope `https://www.googleapis.com/auth/webmasters.readonly` when read access is sufficient.
- Use the `siteUrl` returned from the sites list endpoint; a domain property can use the `sc-domain:example.com` representation.
- Search Analytics results are grouped by requested dimensions and can omit rows; Google documents that the API is bounded by internal limits and does not guarantee all rows. Do not treat a sum of query rows as the exact site total.
- API request dates are expressed in Pacific Time in the Search Analytics query documentation. Store provider dates as reported and label date-zone semantics in the UI.
- Keep `state` validation in the OAuth callback to protect the flow against CSRF; never expose the client secret in browser code.

## Google Analytics

- Data API quotas: https://developers.google.com/analytics/devguides/reporting/data/v1/quotas
- Data API overview: https://developers.google.com/analytics/devguides/reporting/data/v1

Requests consume quota tokens; the integration should use a conservative schedule, request only needed dimensions/metrics, and surface quota errors to the user.

## Supabase

- Pricing and Free plan limits: https://supabase.com/pricing
- Free project pausing: https://supabase.com/docs/guides/platform/free-project-pausing

The current Free plan includes limited database/storage/egress capacity and may pause projects with too little database activity over a 7-day window. It is suitable for experiments, not a guaranteed always-on production service.

## Vercel

- Terms of Service: https://vercel.com/legal/terms
- Hobby plan: https://vercel.com/docs/plans/hobby

The current terms restrict Hobby plan usage to personal or non-commercial use. Confirm that the intended deployment qualifies before choosing it.

## Bing Webmaster Tools

- API documentation: https://learn.microsoft.com/en-us/bingwebmaster/
- Legacy API retirement notice: https://www.bing.com/webmasters/help/?topicid=s0appox01

As of the checked documentation, SOAP and POX/HTTP endpoints are scheduled for retirement on 31 August 2026; build new integrations against the JSON/HTTP REST interface only.
