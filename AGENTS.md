# Agent Instructions

Read these project documents before changing application behavior:

1. `README.md`
2. `docs/PRD.md`
3. `docs/SYSTEM_ARCHITECTURE.md`
4. `docs/DATABASE_SCHEMA.md`
5. `docs/IMPLEMENTATION_PLAN.md`
6. `docs/ANTIGRAVITY_PROMPT.md`

The product is intentionally free-first, privacy-aware, and human-controlled. Do not invent SEO metrics, expose secrets, publish automatically, or build backlink-exchange automation. The app has one user. It runs on localhost without login, or on Vercel where only `OWNER_EMAIL` can sign in. All data is in SQLite on the server side (`data/seo.db`, or Turso online). Every API route must go through `respond` in `lib/server/http.ts`, which checks origin and login. Only `example.com` may show demo metrics. Implement the current milestone in `docs/IMPLEMENTATION_PLAN.md` before moving to later phases.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
