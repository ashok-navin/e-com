# Production Gap Report

Overall health: **Amber/Red — functional prototype, not launch-ready.** The codebase builds, type-checks and passes its 11 tests, and the Dr Beepy's catalogue (7 categories, 5 products, supplied prices, NEEM WOOD COMB display name) is correctly seeded. Launch is blocked by broken category pages, broken notification plumbing, file-based runtime state, non-atomic stock/order handling, legacy Ilai content visible to customers, and unconfirmed claims/prices.

Cross-references: `S-xx` = SECURITY_AND_PERFORMANCE_AUDIT, `M-xx` = MOBILE_RESPONSIVENESS_AUDIT.

## 🔴 Critical (launch blockers)

| # | Gap | Evidence | Fix direction |
|---|---|---|---|
| C1 | All `/category/[slug]` pages crash in production | `category/[slug]/page.tsx:10,38` calls `isAtelierImage` from `"use client"` `CategoryVisual.tsx:1,54` (verified) | Move helper to a non-client module (`src/lib/`). |
| C2 | Storefront notification + cron endpoints blocked by middleware (401) | `middleware.ts:16-60` (verified) | Add explicit public entries with route-level auth; cron via `CRON_SECRET` only. |
| C3 | Ilai demo products/coupons shown to customers (empty cart/checkout) | `CartClient.tsx:36-108`, `CheckoutClient.tsx:101-225` (verified) | Remove demo data; real empty states. |
| C4 | Unconfirmed claims on every PDP and in Shop/Account/email | `ProductDetailClient.tsx:254-262`, `ShopClient.tsx:885`, `AccountClient.tsx:1237`, `subscribers-store.ts:232` | Remove; make trust badges admin-editable & client-approved. |
| C5 | Runtime state in local JSON files (pending checkouts, notifications, reset tokens, session secret) | S-02 | Move to Postgres tables; require `SESSION_SECRET`. |
| C6 | Silent DB→JSON fallback on errors | S-03 | In production: DB required, fail loudly, no JSON writes. |
| C7 | Stock oversell / non-transactional order creation / process-local idempotency | S-04, S-05 | Single DB transaction: conditional decrement, order insert, unique `razorpay_payment_id`. |
| C8 | Deploy zip ships secrets and PII (`src/data/*`) | S-06 | Exclude `src/data` runtime files; move data to DB. |
| C9 | No consent capture for WhatsApp/push; tracking keyed only on phone | S-13 | Consent model (channel, purpose, timestamp, source, opt-out) before any automation. |
| C10 | Unconfirmed commercial values in code: shipping tiers ₹40/₹25/free ≥₹999, seed stock 50, tagline, placeholder phone `919876543210`, default rating 4.9 | `store-settings.ts:42`, `custom-products.json`, `brand-tokens.ts:3`, `notifications-store.ts:42`, `spotlight-store.ts:92` | Replace with "pending" config; hide UI until confirmed. |

## 🟠 High

| # | Gap | Evidence |
|---|---|---|
| H1 | No admin roles/permissions or audit trail | S-07 |
| H2 | `/api/test-db` destructive diagnostics endpoint | S-08 |
| H3 | Orders: hard delete, free-text status, no history, no stock restore on cancel | S-09 |
| H4 | "My orders" matched by unverified phone (privacy) | S-10 |
| H5 | Google OAuth without `state` | S-11 |
| H6 | Upload without type/size validation; SVG served | S-12 |
| H7 | Notification Manager structure ≠ spec (Resale instead of Repeated; no repeat/quiet hours/caps/expiry/backoff) | `AdminShell.tsx:31-34`, `notifications-store.ts` |
| H8 | Browser push cannot be sent (no `web-push`), but campaigns logged as "sent" | `notifications-store.ts:562-604` |
| H9 | No order confirmation page/email; no transactional order emails | FEATURE #10, #12 |
| H10 | Customer-visible Ilai copy (login, checkout, account, wishlist, shop SEO) | LEGACY §1–2 |
| H11 | No `error.tsx` / `not-found.tsx` / `loading.tsx` | UI §3 |
| H12 | Mobile: floating Call/WhatsApp overlap primary content; no sticky ATC | M-01, M-02 |
| H13 | Sitemap/Shop/Home categories read static JSON, not DB | FEATURE #2 |
| H14 | No security headers | S-15 |
| H15 | Coupons lack usage limits | S-14 |
| H16 | ESLint missing; no Playwright; tests cover JSON mode only | TESTING |
| H17 | AI: text-only fallback when source not local (identity not preserved); standalone AI Studio page remains | AI §2 |

## 🟡 Medium
- DB SSL `rejectUnauthorized:false` (S-16); 63 runtime DDL statements, no migrations (S-17).
- In-memory, spoofable rate limiting (S-18); plaintext provider secrets in settings (S-19); JSON-LD escaping (S-20).
- Images unoptimised, `no-store` on all HTML, Medusa call per Shop request (P-01..P-04).
- Duplicate brand in product titles; two H1 on Home; Add-to-Cart not a semantic button.
- Saved address book missing; no email verification; no CSV import/export; no product duplicate/archive; no unsaved-change warnings.
- Ilai-era modules (Combos, Everyday Needs, Spotlight, Banners slots) need keep/remove decision.
- AI cost tracking is a constant; no budget cap; synchronous generation.

## 🟢 Low
- ~96 legacy images (~most of 18 MB `public/`), debug/reference screenshots.
- 218 `any`, 61 swallowed errors, 241 `console.*`.
- `scripts/generate_schema.js` legacy with `Admin@123`.
- Global animated cursor/leaves.
- Not a git repository — no history or review workflow (process risk; recommend `git init` before Phase 1).

## Architecture deviation note (not a gap to fix now)
Master Doc §19 recommends NestJS + Prisma + TanStack Query + Zustand + RHF/Zod + shadcn. The existing app is Next.js route handlers + raw `pg`. Per §19.1 ("existing implementation takes precedence where stable"), **do not rewrite to NestJS**. Recommended selective adoption: Zod at API boundaries, a migration tool (Prisma Migrate or plain SQL migrations), shadcn/Radix primitives for UI. Decision required (see Blockers).
