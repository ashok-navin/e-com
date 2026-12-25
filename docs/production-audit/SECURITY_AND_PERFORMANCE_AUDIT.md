# Security, API, Data & Performance Audit

Severity: **Critical** (launch blocker / money or data loss) · **High** · **Medium** · **Low**. "Verified" = reproduced against the locally running production build (scratch copy, no DB, no payment keys); otherwise from code.

## 1. Findings

### Critical

| ID | Finding | Evidence | Impact |
|---|---|---|---|
| S-01 | **Middleware blocks every storefront notification endpoint and the cron endpoint** — `/api/notifications/public-config`, `/subscribe`, `/track`, `/api/cron/notifications` are not in the public allow-lists, so non-admin requests get 401 before the route's own logic runs. **Verified**: all return `401` locally. | `src/middleware.ts:16-60`; callers `StorefrontEngagementWidgets.tsx:54,106,117,157,207`, `ProductDetailClient.tsx:19` | Browser push opt-in, product-interest tracking, cart-abandonment tracking and scheduled dispatch **never work for customers**; an external scheduler using `Bearer CRON_SECRET` is also rejected. |
| S-02 | **Runtime state persisted in local JSON files, not the database** — pending Razorpay checkouts, notification events/subscriptions/logs, password-reset tokens, session secret. | `pending-checkouts.ts:11`, `notifications-store.ts:23`, `password-resets.ts`, `session.ts:16` | On redeploy (`npm run zip` overwrite), multi-instance or read-only hosting: paid orders can't be finalised ("could not find the checkout"), resets break, all sessions invalidated. |
| S-03 | **Silent DB→JSON fallback on any query error** (`queryDb` returns `[]`; stores catch and write JSON). | `db.ts:66-75`; e.g. `products-store.ts:809-815` | A transient DB outage silently splits data between Postgres and disk; orders/stock written to the wrong store with no alert. |
| S-04 | **Stock can oversell** — availability is checked in `resolveLines` (read), then decremented later with `GREATEST(0, stock - qty)` without a conditional `WHERE stock >= qty` or transaction; concurrent checkouts both pass. Also decrement matches by `LOWER(name)` and is applied to **both** products and combos tables for every line. | `pricing.ts:70-80`, `products-store.ts:797-803`, `order-service.ts:23-26` | Violates acceptance "Stock cannot become negative through concurrent checkout"; name collisions could decrement wrong rows. |
| S-05 | **Order + stock + coupon not transactional; duplicate-order guard is process-local** — idempotency uses an in-memory `Map` and a `notes LIKE "Razorpay payment …"` scan over *all* orders; no unique constraint on `razorpay_payment_id`. | `order-service.ts:70-113` | Webhook + browser callback on two processes (or after restart) can create duplicate paid orders; full-table scan per payment. |
| S-06 | **Runtime data and secrets shipped in the deploy artefact** — `npm run zip` includes `src/` → `src/data/session-secret.txt`, `admin-credentials.json` (admin hash), customers, orders, subscribers JSON. | `package.json` `zip` script; `src/data/` | Secret/PII leakage via any copy of the zip; replacing production data on each deploy. |

### High

| ID | Finding | Evidence |
|---|---|---|
| S-07 | **No admin roles / least privilege** — one admin identity; every admin can delete orders, export customers, change payment/WhatsApp keys, approve AI images. No audit trail of admin changes. | `session.ts` (`role: admin\|customer`), `middleware.ts` |
| S-08 | **Destructive diagnostic endpoint** `/api/test-db` runs `ALTER` and inserts a test order and returns DB host/user/password length and per-candidate connection errors. | `src/app/api/test-db/route.ts` (alterResult, testOrderResult, envDetails) |
| S-09 | **Orders hard-deleted** via `DELETE /api/orders`; no status-transition validation (any string accepted), no status history, no stock restore on cancel. | `api/orders/route.ts:160-186`, `orders-store.ts:195-233` |
| S-10 | **Customer "my orders" matched by unverified phone** — any account whose profile phone equals another customer's order phone sees those orders (name, address). | `api/orders/route.ts:25-38` |
| S-11 | **Google OAuth without `state`** → login CSRF / session fixation. | `api/auth/google/route.ts`, `callback/google/route.ts` |
| S-12 | **Upload endpoint has no MIME/extension allow-list or size limit**; extension taken from the client filename; files served from `/uploads/*` (SVG served as `image/svg+xml` → stored XSS vector). Admin-only, but combined with S-07 any admin compromise escalates. | `api/upload/route.ts:17-27`, `app/uploads/[...slug]/route.ts`, `server.js` |
| S-13 | **No consent records for WhatsApp/push** (no consent field, timestamp, source or opt-out anywhere); events are tracked purely on phone number. | grep `consent` → 0 hits in `src/types`, checkout, login |
| S-14 | **Coupons: no usage limit / per-customer cap / start date**, only `expiresAt` + min order. | `coupons-store.ts:13-45` |
| S-15 | **No security headers** (CSP, HSTS, X-Frame-Options, Referrer-Policy, Permissions-Policy). `server.js` also forces `no-store` on all HTML. | `next.config.mjs`, `server.js:66-70` |

### Medium

| ID | Finding | Evidence |
|---|---|---|
| S-16 | DB SSL uses `rejectUnauthorized: false` (MITM-able) — Supabase supplies a CA. | `db.ts:31` |
| S-17 | 63 runtime `CREATE TABLE`/`ALTER TABLE` statements in request paths; no migrations → schema drift, lock contention, prod DDL from app user. | `grep ALTER TABLE src/lib` |
| S-18 | Rate limiter is in-memory and keyed on spoofable `X-Forwarded-For`. | `rate-limit.ts:6-10` |
| S-19 | Admin-entered secrets (WhatsApp API key, VAPID private key) stored in plaintext in notification settings JSON/DB. | `notifications-store.ts:36-58` |
| S-20 | JSON-LD injected with `JSON.stringify` (no `<` escaping) — admin-controlled product text containing `</script>` breaks out. | `app/layout.tsx:114`, `product/[slug]/page.tsx:123` |
| S-21 | `/verify-payment` only checks signature; it is unused by the order flow (order flow verifies itself) — dead endpoint. | `api/verify-payment/route.ts` |
| S-22 | Default/placeholder values in code: DB user `ilaiorganics`, legacy schema generator with `Admin@123`. | `db.ts:23`, `scripts/generate_schema.js:45` |
| S-23 | `next.config.mjs` `images.remotePatterns: '**'` with `unoptimized: true`. | `next.config.mjs` |
| S-24 | 61 `.catch(() => {})` swallow errors; 241 `console.*` calls, no structured logging or error monitoring. | grep |

### Low / positive
- ✅ Prices, delivery and coupons recomputed server-side; browser total only used to detect drift (`create-order/route.ts:36-46`).
- ✅ Razorpay signature and webhook HMAC verified with `timingSafeEqual`; webhook returns 500 to trigger retry.
- ✅ scrypt password hashing, signed httpOnly cookies, login rate limits, reset tokens 32 bytes / 1 h TTL.
- ✅ No secrets with `NEXT_PUBLIC_` prefix except the Razorpay key id and VAPID public key (both public by design).
- ⚠ `parseCartLines` caps 50 lines × 50 qty — fine.

## 2. API access matrix (verified with curl against local build)

| Endpoint | Public at middleware? | Notes |
|---|---|---|
| GET products, categories, combos, reviews, coupons, spotlight, everyday-needs, settings, blog, pages, navigation | Yes (200) | settings strips SMTP fields |
| POST orders, create-order, customers*, contact, wholesale, subscribers, reviews, coupons(validate), razorpay-webhook | Yes | route-level checks |
| **notifications/public-config, subscribe, track** | **No → 401** | S-01 |
| **cron/notifications** | **No → 401** | S-01 |
| site-images (GET) | No → 401 | only used server-side; OK |
| everything else | admin cookie | |

## 3. Performance

| ID | Finding | Evidence | Recommendation |
|---|---|---|---|
| P-01 | **Images unoptimised** — `images.unoptimized: true`; product JPEGs 93–204 KB at 1000–1376 px served to 120–326 px slots; logo 1024 px JPEG (54 KB) rendered at 120 px. No WebP/AVIF/srcset. | `next.config.mjs`; measured in browser | Enable Next Image optimisation (or Sharp-generated variants at upload). |
| P-02 | `server.js` sends `Cache-Control: no-store` for every non-static route → no CDN/browser caching of HTML. | `server.js:66-70` | Use ISR/revalidate per page instead. |
| P-03 | Every page is `force-dynamic` and stores re-read JSON files synchronously (`fs.readFileSync`) per request. | `shop/page.tsx:13`, `*-store.ts` | Cache catalogue reads; move to DB-only. |
| P-04 | Shop page calls Medusa (`localhost:9000`, 500 ms timeout) on every request — a legacy integration with no backend. | `shop/page.tsx:39`, `lib/medusa-client.ts` | Remove. |
| P-05 | Order idempotency scans all orders (`getOrdersFromDb()`) per payment; "my orders" loads all orders then filters in JS. | `order-service.ts:92`, `api/orders/route.ts:33` | Indexed queries. |
| P-06 | Global `AnimatedCursor` (274 lines) + floating leaves + scroll reveals mounted site-wide. | `app/layout.tsx:119` | Remove custom cursor (no value on touch; costs main-thread). |
| P-07 | First-load JS 103 kB shared; heaviest route `/product/[slug]` 128 kB, `/shop` 132 kB — acceptable. | `next build` output | — |
| P-08 | ~18 MB of `public/`, majority legacy Ilai images shipped with every deploy. | `du public` | Remove after reference check. |

## 4. SEO rendering
- Server-rendered metadata exists per product (`product/[slug]/page.tsx`), sitemap and robots present.
- Product title duplicates brand: `"NEEM WOOD COMB (Dual Tooth Comb) | Dr Beepy's | Dr Beepy's"` (verified).
- Shop page SEO is still Ilai grocery copy (see LEGACY_BRAND_AUDIT §2).
- `sitemap.ts` reads categories from the static JSON import (`@/data/categories`), not the DB → diverges once admin edits categories.
- Canonicals hard-code `https://drbeepys.com` (domain pending confirmation).

## 5. Logging & monitoring
None beyond `console.*`. No error tracking, uptime, or payment-failure alerting. Owner responsibility per Master Doc §13, but the app needs hooks.
