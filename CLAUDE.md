# Dr Beppy's — CLAUDE.md

Developer instructions for Claude Code & Antigravity working in `dr-beepys-storefront/`.

## Core Architecture Boundaries
- **No hard-coded catalogue or menus**: Products, categories, subcategories, spotlight product, blog posts, static pages, and store settings come from `src/lib/*-store.ts` (PostgreSQL primary, JSON fallback).
- **Server-side authority**: Cart pricing (`src/lib/pricing.ts`), Razorpay order creation (`/api/create-order`), signature verification (`/api/verify-payment`), and AI generation (`/api/admin/ai-studio/*`) are strictly server-side.
- **Auth & Security**: `src/middleware.ts` enforces admin session cookies (`drbeepys_admin_session`) on `/admin/*` and all non-public `/api/*` endpoints. Customer sessions use `drbeepys_customer_session`.
- **Brand**: The brand name is spelled exactly `Dr Beppy's` (client-confirmed). Approved logo: `/public/brand/dr-beppys-logo-approved.png` (as supplied, red on black) and `/public/brand/dr-beppys-wordmark.png` (transparent); configured in `src/lib/brand-tokens.ts`. Technical identifiers (`drbeepys_*` cookies/storage keys, folder name) intentionally keep the old spelling.
- **Data mode**: With a database configured, the database is the only store (`src/lib/data-mode.ts`). Never add JSON-file persistence or runtime `CREATE/ALTER TABLE`; add a new file in `db/migrations/` instead.
- **Never invent**: prices/MRP, delivery fees, stock, ratings/review counts, certifications, delivery promises, contact details, tax IDs, taglines. Leave the field empty/pending and hide it in the UI.
- **Server/client boundary**: never import a function from a `"use client"` module into a Server Component; put shared helpers in `src/lib/`.

- **Orders**: all order writes go through `src/lib/order-service.ts` (transactional, idempotent); statuses only from `src/lib/order-lifecycle.ts`. Never write `orders`/`order_items`/stock directly.
- **Roles**: admin permissions live in `src/lib/permissions.ts` and are enforced by `src/middleware.ts`; add a rule there for every new admin page or API.
- **AI images**: the studio lives only inside Add/Edit Product. Rules are in `src/lib/ai-image-rules.ts` (source containment, original photo stays first, budget, prompt version); generation edits a stored original only, runs as a background job, and records real cost from token usage. Never add a text-to-image fallback or auto-publish.
- **Notifications**: automatic reminders go only through `src/lib/notification-engine.ts` (PostgreSQL) with rules in `src/lib/notification-rules.ts`. Never send without a stored consent record; re-check consent, cart and purchase right before sending; record provider answers honestly ("accepted" is not "delivered"). Intervals, caps and quiet hours are client settings with no defaults.
- **Shopping assistant**: lives in `src/lib/assistant/`. It may only use published catalogue data and store settings (never invented prices, offers, claims or delivery promises), must not log or store message text, and stays off without `OPENAI_API_KEY`. See `docs/production-audit/SHOP_ASSISTANT.md`.
- **Logging & caching**: server code logs through `src/lib/logger.ts` (never `console.*`, never secrets or raw personal data). Public pages read the catalogue through `src/lib/catalog-cache.ts`; every API route that changes catalogue, content, stock or orders must call `invalidateCatalog()` after a successful write.
- **DB tests**: `TEST_DATABASE_URL=... npx vitest run` against a disposable database with migrations applied (the `*.db.test.ts` files then run one at a time).

## Verification Checklist Before Finishing Any Change
1. `npm test` passes without skipped or relaxed assertions (includes the API access matrix and legacy-content guard in `src/__tests__/phase1-stabilisation.test.ts`).
2. `npm run lint` reports 0 errors and `npm run build` compiles with zero TypeScript or Next.js route errors.
2a. `npm run scan:secrets` is clean, `npm audit` reports 0, and `npm run test:coverage` (with `TEST_DATABASE_URL`) stays above the coverage floors.
2b. User-facing changes: `npm run build && E2E_DATABASE_URL=<disposable db> npm run test:e2e` passes on desktop and mobile.
3. Every new storefront-called API route is added to the middleware access-matrix test.
4. No legacy Ilai content, unconfirmed MRPs/claims, fabricated reviews, or client-exposed secrets exist.
5. See `docs/production-audit/` (gap report, roadmap, execution rules) before starting a new phase.

