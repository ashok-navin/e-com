# Phase 6 report: testing, security and performance hardening

Date: 2026-12-01.

## Dependencies
- `npm audit`: **11 findings (3 critical) → 0.**
- Upgrades:
  - next 15.5.27 → 15.5.29: fixes the image-optimizer RCE, the server-action DoS and the SVG bypass.
  - nodemailer → 10.6.2.
  - postcss → 8.5.34.
  - sharp 0.33 → 0.35.6.
  - vitest 2 → 5.1.2 (with vite 8).
- Next pins an old postcss internally; an npm `overrides` entry forces the patched version. Build and all tests pass with it.
- New dev tools (both named in the roadmap):
  - `@playwright/test` 1.65.1. It used the Chromium build already cached on this machine; nothing was downloaded.
  - `@vitest/coverage-v8`.

## Security
- **Secret scan:** `npm run scan:secrets` (`scripts/secret-scan.mjs`), also run as a unit test.
  - Finds private keys and OpenAI / Razorpay-live / AWS / Meta / Google / GitHub / Slack tokens.
  - Finds database URLs with passwords for non-local hosts, and secret assignments.
  - Finds stray `.env` files.
  - Checks that every runtime secret or personal-data file is git-ignored and left out of the deploy zip.
- **Scan results:** no credentials found. `.gitignore` was missing 9 runtime files (admin credential hash, customers, orders, subscribers, …), and the deploy script was missing `ai-studio-settings.json`. **Both fixed.**
- **Rate limits** added to the Phase 5 routes (`/api/notifications/track`, `subscribe`, `click`, `/api/customers/notification-preferences`) and to `/api/auth/google`. A test now fails if any public data-changing route has no limit. Exempt by design: signed provider webhooks, cron, logout and owner-only address routes.
- **Header tests** cover nosniff, `X-Frame-Options`, Referrer-Policy, Permissions-Policy, CSP frame-ancestors, the report-only CSP, and HSTS in production only. The end-to-end suite also checks them on the production server.
- **S-21:** removed `/api/verify-payment`, an unused public signature checker.
- **S-19:** the legacy notification settings no longer store or return the WhatsApp API key or VAPID private key. They come only from the environment, and the admin form now says so.
- **S-17:** the stores ran **57 runtime `CREATE`/`ALTER TABLE` statements** on every request. All were already covered by the migrations, so all are removed. A test fails if DDL comes back.
- **Real bug found and fixed (S-17):** saving the delivery tiers (`shipping_settings`) and the "Everyday Needs" heading bundled `CREATE TABLE` with a parameterised `INSERT`. PostgreSQL rejects that, so both saves had always failed silently. They are fixed, with DB tests.

## Logging and error reporting
- **`src/lib/logger.ts`:** one JSON line per event (`ts`, `level`, `event`, fields).
  - Values under credential-like keys are replaced with `[redacted]`.
  - E-mail addresses and phone numbers are masked anywhere in the text.
  - 177 server `console.*` calls were converted, and order side-effects and audit-log failures now log instead of being lost.
- **`src/instrumentation.ts`:** `onRequestError` logs every unhandled server error (path only, never the query string, which can hold tokens).
  - It can forward to `ERROR_REPORT_WEBHOOK` (https).
  - The error-tracking service itself (Sentry or similar) is the client's choice.

## Performance
- **Catalogue reads are cached:** products, categories, combos, spotlight, reviews, site images, Everyday Needs, blog, pages and approved AI images (`src/lib/catalog-cache.ts`, 5-minute backstop).
  - The cache is cleared immediately after any successful write to catalogue, content, inventory or order routes.
  - An end-to-end test proves an admin product edit shows on the storefront on the next view.
  - Admin screens and APIs always read fresh data.
- Pages still render per request (no build-time pre-rendering), so a build without a database can't bake in wrong data.
- **CDN caching of HTML** (`server.js` sends `no-store`) is left as it is until hosting is decided in Phase 7.

## End-to-end tests (Playwright, `npm run test:e2e`)
- They run against a production build and a disposable database, with **14 tests on desktop (1440 px) and mobile (Pixel 7).**
- **Storefront (both sizes):**
  - Home, shop, categories, about and FAQ render with no console errors, exactly one `main` landmark and no sideways scroll.
  - Product → cart → checkout works.
  - Unknown products and categories return a real 404.
  - Admin APIs and pages require a session.
- **Journeys (desktop):**
  - A new customer places a Cash on Delivery order. Stock drops by one, the tracking link works, and the Owner confirms the order, which the customer then sees.
  - Order Staff is refused Settings (page and API).
  - An admin edit is visible immediately.
- Every run creates fresh disposable admin accounts and a random password that is never written to disk. Payments, e-mail and messaging are switched off on the test server.

**Bugs the end-to-end tests found, all fixed:**
1. **SEO:** a missing product or category returned **200 even to Googlebot** (a soft 404), because the loading skeleton starts streaming before `notFound()`. The middleware now checks the slug first: unknown slugs get a real 404, existing ones are remembered for 60 s, and the skeletons are kept.
2. **Accessibility:** the home page had `<main>` wrapping the header and footer. It now matches the other pages.
3. **Accessibility:** the admin login labels weren't linked to their inputs, and autocomplete hints were added.

## Coverage floors (`npm run test:coverage`)
- Floors are set per file, just under today's numbers.
- They cover `notification-rules`, `ai-image-rules`, `permissions`, `pricing` and `order-lifecycle`.
- `order-service` and `notification-engine` are also covered when a test database is set.
- Coverage can go up, never down.

## Verification
- `tsc`: 0 errors. Lint: 0 errors.
- Unit tests: 147 pass without a database (37 DB tests skipped), and **184/184** pass with one, within the coverage floors.
- Secret scan: clean.
- `npm audit`: 0.
- `next build`: OK.
- E2E: **14/14**, twice in a row.

## Left for the owner / Phase 7
- **Restore drill:** runbook in `BACKUP_AND_RESTORE.md`; do it with the owner.
- **Error-tracking provider:** Sentry or similar. Until then, logs plus the optional `ERROR_REPORT_WEBHOOK`.
- **HTML / CDN caching policy:** once hosting is chosen.
- **Enforcing the CSP:** it is report-only today and needs a nonce in middleware. Watch the reports first.
- **Remaining non-critical items:**
  - 287 lint warnings (unused variables, `any`; down from about 300).
  - `<img>` tags that could use `next/image`.
  - About 18 MB of legacy images in `public/` (P-08) to remove after a reference check.
