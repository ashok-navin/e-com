# Feature Audit — Module by Module

Legend: ✅ Fully functional · 🟡 Partially functional · 🎭 UI only / dummy · ❌ Broken · ⛔ Missing · 🔑 Requires external configuration · ❔ Cannot be verified (admin UI not logged into; no DB/payment keys)

"Verified" = exercised in the locally running production build (JSON-fallback mode). Others are from code review.

| # | Module | Status | Evidence / notes |
|---|---|---|---|
| 1 | Homepage | 🟡 | Renders at all 7 widths (verified). Hero, offer strip, products, categories driven by data. Issues: two `<h1>` elements; hero product image appears late/blank until JS animation runs; Chennai `DirectStoreSection` legacy component in codebase; floating call/WhatsApp use placeholder number `919876543210` (`notifications-store.ts:42`). |
| 2 | Navigation & category menus | 🟡 | `Header.tsx` (623 lines) with Shop mega-menu and **Marketing ▾ dropdown** (Blog). `navigation-store.ts` exists, but `ShopByCategory.tsx`, `ShopClient.tsx`, `sitemap.ts` import categories from the **static JSON** (`@/data/categories`) rather than the DB → admin edits won't propagate when DB is used. Mobile bottom nav present. |
| 3 | Product listing (`/shop`) | 🟡 | Works (verified). Filters/sort present (`ShopClient.tsx`). SEO metadata is Ilai grocery copy; calls dead Medusa backend each request (`lib/medusa-client.ts`). |
| 4 | Search & filtering | 🟡 | Client-side substring search in `SearchModal.tsx`; category/price/sort filters in Shop. No server search, no search-event tracking (needed for WhatsApp product-interest). |
| 5 | Product detail pages | 🟡 | Works (verified `/product/dual-tooth-comb`: shows NEEM WOOD COMB, ₹99, gallery 1/2). Issues: **hard-coded trust badges "100% Certified Organic", "Next-Day Farm Delivery", "Quality Guaranteed"** (`ProductDetailClient.tsx:254-262`) — unconfirmed claims; duplicated brand in `<title>`; Add-to-cart control exposed as generic element, not a button. |
| 6 | Product image gallery | ✅ | `ProductImageGallery.tsx` — thumbnails, arrows, counter (verified). |
| 7 | Cart | 🟡 | Add/qty/remove via `CartContext` + localStorage; add-to-cart feedback verified (badge, fly animation, toast). **Empty cart renders Ilai demo products** (Groundnut Oil ₹259, Cow Ghee ₹459…) and hard-coded ILAI50 coupons (`CartClient.tsx:36-108`) — verified. No server-side cart, no merge on login. |
| 8 | Checkout | 🟡 | Address/contact validation server-side (`lib/validation.ts`), COD + Razorpay paths. **Empty-cart checkout falls back to demo items** (`CheckoutClient.tsx:101-225`). Shipping tiers ₹40/₹25/free ≥ ₹999 are code defaults (`store-settings.ts:42`, `src/data/store-settings.json`) — **not client-confirmed**. No consent checkbox for marketing/WhatsApp. |
| 9 | Payment integration | 🔑🟡 | Razorpay order creation server-side with server price, signature + webhook HMAC verified. Blocked for E2E without test keys. Pending checkout persisted to JSON file (S-02). |
| 10 | Order creation | 🟡 | Server-priced, stock decremented, CRM record created. Not transactional; oversell possible; idempotency process-local (S-04, S-05). No order-confirmation email; confirmation shown in-page only (no `/order/[id]` page — refresh loses it). |
| 11 | Order management (admin) | 🟡❔ | List/filter/status update/CSV export (`admin/orders/page.tsx`). Free-text status, no history, no refund/cancel notes, hard delete, CSV named `ilai_orders_*`. |
| 12 | Customer registration & login | 🟡 | Email/phone + password (scrypt), Google OAuth (no `state`), forgot/reset with 1 h tokens (JSON-stored). No email verification. Login success copy says "Welcome to the Ilai family". |
| 13 | Customer account | 🟡 | `AccountClient.tsx` — profile, orders (matched by email **or phone**, S-10), wishlist. Empty states contain Ilai copy. No notification preferences. |
| 14 | Address management | ⛔ | Single address on profile/checkout; no saved-address book. |
| 15 | Admin dashboard | 🟡❔ | Metrics from orders/products APIs. Needs verification that figures are derived (no fabricated numbers). |
| 16 | Product management | 🟡❔ | Create/edit with SKU, price, MRP (optional), offer label/badge, stock, low-stock threshold, images, variants, SEO, wholesale fields, status. **Missing: duplicate, archive state, CSV import/export, unsaved-change warning, audit trail.** Seed stock = 50 for each product (not client-supplied). |
| 17 | Category & subcategory management | 🟡❔ | Parent/child via runtime `parent_id` column, display order, status; delete blocked when products assigned (tested ✅). **Storefront category pages crash** — see #17a. |
| 17a | **Category landing page `/category/[slug]`** | ❌ | **Verified crash** ("Application error: a client-side exception") on every category. Root cause: server component calls `isAtelierImage()` exported from a `"use client"` module (`src/app/category/[slug]/page.tsx:10,38` ← `src/components/common/CategoryVisual.tsx:1,54`). |
| 18 | Inventory management | 🟡 | Stock number + in-stock flag only. ⛔ adjustment reasons, movement history, reservation, low-stock alerts in dashboard unverified. |
| 19 | Coupon & offer management | 🟡 | Coupons managed inside Settings / Subscribers pages (no dedicated module). Validation server-side (expiry, min order, categories). ⛔ usage limits, per-customer caps, start dates. Offer label/badge fields on product ✅. |
| 20 | Blog & content | 🟡❔ | Blog CRUD + categories (`admin/blog`, `blog-store.ts`); draft/published. ⛔ scheduling, related products. Pages/policies editable via `admin/pages` (`pages-store.ts`). Policy text content is client-pending. |
| 21 | SEO management | 🟡 | Per product/category meta fields, sitemap, robots, JSON-LD. Shop page legacy SEO; sitemap uses static JSON; duplicate brand in titles. |
| 22 | AI Product Image Studio | 🟡🔑 | Embedded in Add/Edit Product ✅; approve/reject ✅; standalone `/admin/ai-studio` still exists ⚠. See `AI_CAPABILITY_AUDIT.md`. |
| 23 | Notification Manager | 🟡 | One "Notifications" admin menu with 4 sub-pages — but they are **Non-Purchased, Browser, Cart, Resale**, not the required **WhatsApp Product-Interest, Browser, Add-to-Cart Reminder, Repeated Notifications** (`AdminShell.tsx:31-34`). "Resale" (90-day reorder) is an extra, unrequested workflow; "Repeated Notifications" config is absent. |
| 24 | WhatsApp integration | 🔑🟡 | Meta Cloud API / webhook / provision modes (`whatsapp-service.ts`). Free-text messages, **not approved templates**; no consent check; no opt-out handling; no inbound webhook. |
| 25 | Browser push | ❌ | Storefront endpoints return 401 (S-01, verified). Server has **no Web Push sender** (`web-push` not installed); admin "campaigns" are logged as `sent` without dispatch (`notifications-store.ts:562-604`) — false delivery reporting. SW (`public/sw.js`) is fine. |
| 26 | Abandoned cart reminders | ❌ | Tracking endpoint blocked (S-01); only tracks customers with a phone; no consent; WhatsApp only; JSON-file state. |
| 27 | Repeated notification workflows | ⛔ | Single reminder per event; no repeat intervals, max attempts, quiet hours, frequency caps, expiry, timezone, backoff. |
| 28 | Customer communication preferences | ⛔ | No consent/preference model, no customer-facing controls, no opt-out records. |
| 29 | Settings & role permissions | 🟡 / ⛔ | Store settings, SMTP (masked in public API), shipping tiers ✅. **Roles & permissions ⛔** — single admin. |
| — | Wishlist | ✅ | localStorage; empty state has Ilai copy. |
| — | Wholesale enquiry | 🟡❔ | `/wholesale` form + admin list. Correctly enquiry-only. |
| — | Reviews | 🟡❔ | Non-admin reviews stored pending (moderation). Spotlight store defaults rating 4.9 when empty (`spotlight-store.ts:92`) — fabricated rating risk. |
| — | Contact / FAQ / About / Policies | 🟡 | Pages render (verified). Content requires client facts/legal approval. |
| — | Error/404/loading routes | ⛔ | No `not-found.tsx`, `error.tsx`, `loading.tsx`. |
| — | Email (transactional) | 🟡🔑 | Password reset + subscriber broadcast via SMTP. ⛔ order confirmation / status emails, enquiry acknowledgements. |
| — | Combos / Everyday Needs / Spotlight / Banners | 🟡 | Extra Ilai-era CMS modules; seeded with Ilai content (oils/ghee/millets); everyday-needs links to `/category/millet-foods` (404). Decide keep vs remove. |

## Summary counts (29 required modules)
- ✅ Fully functional: 1 (gallery) + wishlist
- 🟡 Partial: 18
- ❌ Broken: 3 (category pages, browser push, abandoned cart) — plus Notification tracking endpoints
- ⛔ Missing: 5 (addresses, repeated notifications, communication preferences, roles, error routes)
- 🔑 Needs external config: payments, WhatsApp, OpenAI, SMTP, Supabase
