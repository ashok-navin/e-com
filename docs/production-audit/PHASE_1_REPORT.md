# Phase 1 Report — Stabilisation, Brand Cleanup & Data Integrity

Date: 2026-12-01 · Approved scope: IMPLEMENTATION_ROADMAP.md Phase 1 · Brand spelling confirmed by client: **Dr Beppy's** · Stack decision: keep Next.js (no NestJS).
Rollback snapshot of the pre-Phase-1 project: `../_baseline_before_phase1.tar` (sibling of the project folder).

## 1. Launch blockers resolved

| Gap ID | Fix | Key files |
|---|---|---|
| C1 | Category pages no longer crash: helper moved out of the `"use client"` module | `src/lib/category-image.ts`, `src/app/category/[slug]/page.tsx`, `src/components/common/CategoryVisual.tsx` |
| C2 | Storefront notification + cron endpoints reachable; cron now **fails closed** (CRON_SECRET bearer or admin only); tracking only for signed-in customers, contact details taken from the customer record (no arbitrary phone numbers) | `src/middleware.ts`, `api/cron/notifications`, `api/notifications/track` |
| C3 | Ilai demo products removed from cart and checkout; real empty states | `CartClient.tsx`, `CheckoutClient.tsx` |
| C4 | Unconfirmed claims removed: "100% Certified Organic", "Next-Day Farm Delivery", "Quality Guaranteed", "certified organic farms", "chemical-free", **fabricated GST number on invoices**, default 4.9★/200 reviews, Pollachi address in emails | `ProductDetailClient.tsx`, `ShopClient.tsx`, `AccountClient.tsx`, `spotlight-store.ts`, `subscribers-store.ts`, `admin/products/page.tsx` |
| C5 | Pending Razorpay checkouts and password-reset tokens stored in PostgreSQL; `SESSION_SECRET` required in production | `pending-checkouts.ts`, `password-resets.ts`, `session.ts`, `db/migrations/002_runtime_state.sql` |
| C6 | With a database configured it is the **only** store: DB errors raised (≈90 call sites), JSON writes disabled | `src/lib/data-mode.ts` + all `src/lib/*-store.ts` |
| C8 | Deploy archive excludes runtime data, PII and secrets | `scripts/package-deploy.ps1` (`npm run zip`) |
| C10 | Placeholder phone `919876543210`, `care@drbeepys.com`, "Editable via Admin" address text and invented tagline removed; widgets/fields hidden until real values are set | `brand-tokens.ts`, `store-settings.ts`, `notifications-store.ts`, `StorefrontEngagementWidgets.tsx`, `admin/settings` |
| — | **Legacy coupons ILAI50 / ORGANIC10 / FESTIVE100 were auto-seeded and redeemable** → removed from code; migration 003 deactivates them in existing databases | `coupons-store.ts`, `CartClient.tsx`, `db/migrations/003_*` |
| — | **Legacy combos (oil/ghee/millet) were purchasable** whenever no combos were configured → defaults emptied | `combos-store.ts` |
| — | **Schema seeded admin `admin@drbeepys.com` / `Admin@123`** (plaintext, accepted at login) → removed from the baseline migration | `db/migrations/001_baseline.sql` |
| — | Honest status: checkout success shows real payment status ("Pay on delivery" for COD), delivery shown as "Up next"; account tracker only marks stages that happened; fake "Live Data" admin sales chart removed; if the order call fails **after** Razorpay took payment, the shopper is told not to pay again (webhook still creates the order) | `CheckoutClient.tsx`, `AccountClient.tsx`, `admin/dashboard/page.tsx` |
| — | Automated WhatsApp reminders are **held, not sent**, until consent records exist (Phase 5); queued browser campaigns logged as queued, not "sent" | `notifications-store.ts`, `NotificationsWorkspace.tsx` |

## 2. Brand & content
- Display name changed to **Dr Beppy's** everywhere (200 replacements, 59 files). Technical identifiers kept: `drbeepys_*` cookies/localStorage keys (changing them would log everyone out and empty carts), folder/package name, `images/drbeepys/` path, domain `drbeepys.com` (pending confirmation).
- Approved logo added: `public/brand/dr-beppys-logo-approved.png` (as supplied) and a transparent `dr-beppys-wordmark.png` used in header/footer. Favicons (previously the **Ilai Organics leaf**) regenerated from the approved "DR" monogram.
- All customer- and admin-visible Ilai copy replaced (login, checkout, account, wishlist, shop SEO, banners, spotlight, subscribers, reviews, combos, everyday needs, emails). Removed: `DirectStoreSection` (Chennai store), `medusa-client`, `/api/test-db`, `scripts/generate_schema.js`.
- 149 unreferenced legacy images deleted (`public/` 18 MB → 6 MB). `public/uploads/` was **not** touched (the live database may reference those files).
- Canonical URLs, sitemap and robots derive from `NEXT_PUBLIC_SITE_URL`; sitemap/home/shop/category lists use managed (DB) data only. Duplicate brand in page titles fixed.

## 3. Infrastructure added
- **Migrations**: `db/migrations/001_baseline.sql` (former `drbeepys_schema.sql`; seeds now `ON CONFLICT DO NOTHING` so live admin edits are never overwritten), `002_runtime_state.sql`, `003_deactivate_legacy_coupons.sql`; runner `npm run db:migrate` / `npm run db:status` with checksums.
- **ESLint 9** flat config (`eslint.config.mjs`, dev deps `eslint`, `eslint-config-next@15.5.7`, `@eslint/eslintrc`): 0 errors, 334 warnings (existing `any` types, unused imports, `<img>`).
- Branded `not-found.tsx`, `error.tsx`, `loading.tsx`.
- Fixed a React rules-of-hooks bug in `MobileBottomBar.tsx`.
- `next.config.mjs`: pinned `outputFileTracingRoot`.

## 4. Verification
| Check | Result |
|---|---|
| `npm test` | **41/41 passed** (11 existing + 30 new: API access matrix, cron fail-closed, consent hold, data-mode, production secret, no legacy coupons/combos/demo items, legacy-content & brand-spelling guard) |
| `npx tsc --noEmit` | pass |
| `npm run lint` | 0 errors |
| `npm run build` | pass (JSON mode and DB mode) |
| Migrations on a database already holding the old schema | applied; admin-edited price preserved; ILAI50 deactivated, other coupons untouched; re-run is a no-op |
| DB-mode runtime (local PGlite Postgres 19) | all storefront routes 200, 404 page works; notification endpoints reachable; anonymous tracking skipped; cron 401 without secret, 200 with it; ILAI50 rejected; COD test order written to Postgres only (stock 50→48, JSON untouched) |
| Browser sweep 360/390/768/1440 × 8 pages | no overflow, no crashes, no legacy content |

Not verifiable here: Razorpay payment flow (needs test keys), Supabase specifically (tested on Postgres-compatible PGlite), SMTP emails, admin UI interactions after login.

## 5. Actions required from you before deploying this build
1. **Set `SESSION_SECRET`** (32+ chars) in the production environment — without it the app refuses admin/customer sessions. All existing sessions will be logged out once.
2. **Change the live admin password** if the production database was ever created from the old `drbeepys_schema.sql` (it seeded `Admin@123`).
3. Run `npm run db:migrate` against the production database (adds two tables, deactivates the three legacy coupons; does not overwrite catalogue data).
4. Set `CRON_SECRET` and point the scheduler at `/api/cron/notifications` with `Authorization: Bearer <secret>`.
5. Set `NEXT_PUBLIC_SITE_URL` to the confirmed domain.
6. In Admin, re-check any banner/site-image overrides that pointed to deleted legacy `/images/*.jpg` files, and set a price on the Spotlight variant before saving it (its default is now ₹0 instead of invented ghee prices).

## 6. Still pending client confirmation (kept configurable, not invented)
Tagline · support email/phone · store address/timings · domain · delivery fees (code still uses ₹40/₹25/free ≥ ₹999 defaults, editable in Admin › Settings — **shown to customers as "Free Shipping on Orders Above ₹999"**) · seed stock (50 per product) · MRP/offer validity · whether Combos, Everyday Needs, Spotlight and Resale reminders stay.

## 7. Known issues deferred (by roadmap phase)
- Phase 3: non-transactional order creation / oversell; guest orders in DB mode don't create a CRM customer record (pre-existing lookup logic); orders hard delete; "Delivered" silently marks payment Paid (`admin/orders/page.tsx:85`); OAuth `state`; upload validation; security headers; coupon usage limits.
- Phase 5: notifications store is still JSON-primary (rebuilt with the consent/scheduling data model).
- Phase 2: motion system & creative experience — see `CREATIVE_MOTION_AUDIT.md`.
- Runtime `CREATE/ALTER TABLE` statements remain in stores for backward compatibility; to be removed once all environments run migrations.
