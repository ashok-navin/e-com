# Phase 3 Report — Commerce Correctness, Order Lifecycle, Admin CMS, Roles & Security

Date: 2026-12-01 · Rollback snapshot: `../_baseline_before_phase3.tar`
Client decision recorded: AI image approval = Owner, Admin, Manager.

## 1. Database (run `npm run db:migrate`)
| Migration | Contents |
|---|---|
| `004_commerce_lifecycle.sql` | orders: customer_id, idempotency_key (unique), razorpay ids (payment id unique), coupon_code, archived_at; legacy statuses normalised; `order_status_history` (backfilled); `inventory_movements`; products.archived_at; coupon date window + usage limits + `coupon_redemptions`; admin_users roles (existing admin copied in as Owner); `admin_audit_log`; `customer_addresses`; spotlight.product_id; `rate_limit_hits` |
| `005_order_note_visibility.sql` | internal notes separate from customer-visible status changes |
| `005_catalog.sql` | indexes for product/order/coupon lookups |
All additive; verified on a database holding the old schema and on a fresh one.

## 2. Orders
- **Lifecycle** (`src/lib/order-lifecycle.ts`): placed → confirmed → processing (packing) → shipped → out for delivery → delivered; cancelled only before dispatch. Payment separate: pending / paid / failed / refund pending / refunded — never changed implicitly (a delivered COD order stays unpaid until staff "Record cash received").
- **One transaction per order** (`src/lib/order-service.ts`): conditional stock decrement (no oversell), inventory movement, coupon redemption with total + per-customer limits, order, items and first history row — all or nothing.
- **No duplicates**: COD retries carry an idempotency key from checkout; online orders use the Razorpay payment id (unique in the DB) — browser callback, webhook and retries across processes yield one order.
- **Cancel** before dispatch restores stock (logged) and frees the coupon use; cancelling a paid order sets *refund pending*.
- **Archive instead of delete**; readable unique order numbers `DB-YYMMDD-XXXXX` (old numbers could collide every ~17 min).
- Guest orders create/link a CRM customer record; customer order lists match the account id or account email only (no more phone matching).
- Order confirmation + status emails (SMTP settings; no delivery estimates) with a signed order link.

## 3. Customer experience
- `/order/[id]` tracking page (signed link or owner session; not indexed): six stages with stage illustrations, timestamps only from recorded history, skipped stages shown done without a time, cancelled/refund states, Refresh with "Updated" time.
- Checkout: "Track your order" CTA; COD idempotency; after a captured payment whose confirmation failed, it polls the server (5 s, ≤ 2 min) and recovers the order; clear out-of-stock / coupon-used-up errors; saved-address picker and "save this address".
- Account: shared tracker, Track links, **Addresses** tab (max 10, one default).
- Signup is refused for an email that guest orders already used ("use Forgot password").

## 4. Admin
- **Roles**: Owner / Admin / Catalogue Manager / Content Editor / Order Staff, enforced centrally in middleware (403 for APIs, redirect for pages) and reflected in the sidebar; **audit log** of every admin change (`/admin/audit`); **admin users** page (Owner); changing your own login needs your current password.
- **Orders**: filters, stats separating order value from payments received, detail drawer with history (internal vs customer-visible notes), only allowed transitions, explicit payment actions, cancel dialog explaining restock/refund, archive/restore, CSV export, `?id=` deep links.
- **Inventory** (`/admin/inventory`): stock overview with low/out highlights, adjustments with reason + note + preview, per-item movement history; product-form stock changes are logged too.
- **Products**: duplicate (unpublished draft), archive/restore (archived never reach the storefront, search, sitemap or pricing), hard delete only if never ordered, unsaved-changes guard + save bar.
- **Coupons** (`/admin/coupons`): full CRUD with date window, usage limit, per-customer limit, max discount, categories, computed status; no delete once redeemed; public endpoints expose no counts/limits.
- **Spotlight** linked to a real product (price from the product; the hard-coded Bamboo Comb is gone).
- Customers with orders cannot be deleted (API 409 + UI). `alert()`/`confirm()` replaced across orders, customers, settings, products, categories, combos, spotlight.

## 5. Security
Google sign-in `state` check · uploads accepted only as verified raster images ≤ 8 MB with random names, served with nosniff + sandbox CSP and path containment · security headers (X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy, HSTS in production, CSP in report-only) · verified DB TLS (`DB_SSL_CA_FILE` / `DB_SSL=verify`, also in the migration runner) · database-backed rate limiting on 17 routes (right-most `X-Forwarded-For`, `TRUST_PROXY`) · JSON-LD escaping.

## 6. Verification
| Check | Result |
|---|---|
| `tsc`, `eslint` | pass, 0 errors (300 warnings, pre-existing style) |
| `npm test` | 60 pass, 8 DB tests skipped without a database |
| DB integration tests (`TEST_DATABASE_URL`, Postgres-compatible PGlite) | **8/8**: no oversell under 3 concurrent buyers, idempotent retries, duplicate payment confirmations → 1 order, coupon limit enforced in the transaction, invalid transitions rejected, restock on cancel, refund pending, COD never auto-paid, archive, internal notes hidden |
| `npm run build` | pass |
| End-to-end on the running app (DB mode) | COD order + identical retry → same order; signed tracking link 200 / wrong token 404; order page renders; owner login; invalid transition refused; Order Staff: ship ✓, products 403, users 403; customer timeline shows status changes but not internal notes or staff names; audit log recorded; customer with orders not deletable (409); security headers present |

## 7. Before deploying
1. `npm run db:migrate` on production (after a backup).
2. Existing admin becomes the **Owner** (same password). Create staff accounts in Admin → Admin users.
3. Confirm your proxy overwrites `X-Real-IP` / appends `X-Forwarded-For` (rate limiting relies on it); set `TRUST_PROXY` if a CDN sits in front.
4. Set `DB_SSL_CA_FILE` (Supabase CA) for verified database TLS.
5. Razorpay webhook must point at `/api/razorpay-webhook` (it creates the order if the shopper's browser closes).

## 8. Known gaps / next
- Visual polish pending (to be done on Opus 5.5 at the user's request): order page item thumbnails render empty; tracking page and new admin pages use functional Phase 2 styling.
- CSP is report-only (enforcing needs nonces). Role changes apply at next sign-in (sessions ≤ 12 h).
- Real Razorpay test-mode run, Supabase itself, SMTP delivery and Web Push still need credentials.
- Notifications store is still JSON-primary → Phase 5.
