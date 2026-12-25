# UI / UX Audit — Premium Experience & Visibility of System Status

Benchmark intent: perceived quality comparable to premium consumer apps (fast, clear feedback, low friction) with a **distinct DR. BEEPY'S identity** — not a copy of any platform.

## 1. Overall impression
The storefront already has a coherent warm editorial look (cream background, brand red `#B81D24`, gold accents, Playfair Display + Inter), a mobile bottom nav, a cart badge with fly-to-cart animation and toasts. The main gaps are **trust/content integrity** (legacy demo data, unverified claims), **missing system-state pages**, **floating-widget clutter on mobile**, and **an un-systematised component layer** (hand-rolled styles with hard-coded hex values in very large page files).

## 2. Brand & visual system

| Area | Finding | Evidence | Recommendation |
|---|---|---|---|
| Logo | Temporary JPEG with green leaf (`/brand/temp-logo.jpg`) differs from the supplied approved logo (red stencil wordmark on black). | `brand-tokens.ts:4`, screenshot | Add approved logo as SVG + light/dark variants (Phase 1) after spelling confirmation. |
| Tokens | Good token file (`brand-tokens.ts`, `tailwind.config.ts`, `globals.css`) but components hard-code colours (e.g. `text-[#1E1916]`, `text-[#9E7B1B]`, `#B81D24`) | grep across `src/components` | Map all hex literals to Tailwind theme tokens. |
| Component library | No shared Button/Input/Card/Badge/Modal/Drawer primitives; each page re-implements. Master Doc specifies shadcn/ui + Radix. | `src/components/` has no `ui/` | Introduce `src/components/ui/*` (shadcn/Radix) incrementally — buttons, inputs, dialog, sheet, toast, skeleton. |
| Copy integrity | Ilai grocery copy, demo items, ghee/A2 milk empty states. | `LEGACY_BRAND_AUDIT.md` | Phase 1 cleanup. |
| Claims | "100% Certified Organic", "Next-Day Farm Delivery", "Quality Guaranteed" badges on every PDP; "certified organic farms" in Shop; "Nature's Craft, Refined" tagline. | `ProductDetailClient.tsx:254-262`, `ShopClient.tsx:885`, `brand-tokens.ts:3` | Remove/replace with confirmed, admin-editable trust points. |
| Decorative motion | Global custom cursor, floating leaves, scroll reveals; `useReducedMotion` exists (8 usages) but cursor/leaves mount site-wide. | `app/layout.tsx:119` | Remove cursor; gate decorative motion behind reduced-motion. |

## 3. Visibility of system status

| User action | Current feedback | Gap | Priority |
|---|---|---|---|
| Page loading (route change) | none — no `loading.tsx` anywhere | No skeletons/progress on navigation; `force-dynamic` pages block until data loads | High |
| Hero/product images | images appear after JS animation; empty frame meanwhile | Add skeleton/blur placeholder; don't hide LCP image behind animation | High |
| Add to cart | ✅ toast "Added to Cart", badge increments, fly animation (verified) | Toast overlaps bottom nav on mobile | Medium |
| Change cart quantity | stepper updates totals instantly (client) | No server revalidation of price/stock until checkout | Medium |
| Remove item | item disappears | No undo / confirmation toast (verify) | Low |
| Empty cart | **shows demo Ilai products** | Must show a real empty state with CTA | Critical |
| Form submit (contact, wholesale, login) | per-form inline messages | Inconsistent patterns; no shared form/validation component | Medium |
| Payment processing | Razorpay modal; checkout has loading flag | Needs explicit "Verifying payment… do not close" state and recovery screen if callback fails (webhook may still create the order) | High |
| Order created | in-page success card with order ID | Lost on refresh — no `/order/[id]` confirmation route, no email | High |
| Operation failed | API errors returned as strings; no `error.tsx` boundaries; category page crash shows raw "Application error" | Add route-level error boundaries and friendly retry UI | Critical |
| 404 | Next default | Add branded `not-found.tsx` with search + categories | Medium |
| AI generation running | panel shows status chips (generating/generated/failed) | Synchronous 60 s request; no progress or cancel | Medium |
| Admin change saved | per-page toasts/messages (code) | No unsaved-change warning (`beforeunload` absent in admin); not verified at runtime | Medium |

## 4. Customer journey friction

1. **Discovery** — Category pages crash (blocker). Search is client-side substring; no "no results" guidance verified.
2. **PDP** — Price/ATC below the fold on mobile; no sticky ATC; trust badges unverified; offer label "60% INTRODUCTORY OFFER" shown without reference price (correct per Master Doc, but needs client confirmation of wording/validity).
3. **Cart** — Demo items; hard-coded coupon suggestions (ILAI50 etc.).
4. **Checkout** — Single long page; payment methods before address on mobile; "Already an Ilai customer?" copy; no marketing-consent checkbox; delivery fees are unconfirmed defaults.
5. **Post-purchase** — No confirmation page/email; account order list matches by phone.

## 5. Accessibility basics

| Check | Result |
|---|---|
| Images without `alt` | 0 on Home (✅) |
| Add-to-cart exposed as button | ❌ accessibility tree reports "generic" for "Add to Cart – ₹99" — likely `div`/`span` with onClick |
| Heading structure | Home has 2 `<h1>` |
| Touch targets | 60–70 % under 44 px (see mobile audit) |
| Small text | 51 nodes < 12 px on Home at 360 px |
| Reduced motion | partially respected |
| Focus styles / keyboard nav | not verified — needs manual pass |
| Colour contrast | brand red on cream likely passes for large text; gold `#C59B27` on cream for small text likely fails — verify |

## 6. Admin UX (code review; runtime not verified)
- Sidebar: 15 top-level items incl. Ilai-era modules (Spotlight, Everyday Needs, Combos, Banners with ghee/founder slots). Recommend regrouping: Catalogue (Products, Categories, Coupons), Orders, Customers, Content (Blog, Pages, Banners), Notification Manager, Settings.
- Coupons lack a dedicated screen (inside Settings/Subscribers).
- AI Studio: embedded panel is good; remove standalone page and "Open AI Studio" link.
- Very large single-file pages (900–1300 lines) make consistent loading/error/empty states hard to enforce — extract shared admin primitives (DataTable, FormSection, SaveBar).

## 7. Premium improvement opportunities (ranked by impact/effort)
1. Fix trust: remove demo data & unverified claims (low effort, very high impact).
2. Branded loading skeletons, error and 404 pages (low effort, high impact).
3. Mobile PDP sticky price/ATC bar; consolidate floating Call/WhatsApp into one compact, dismissible FAB that never overlaps primary actions (low–medium).
4. Order confirmation route + email (medium).
5. Image pipeline: WebP/AVIF, responsive sizes, blur placeholders (medium, big perceived-speed gain).
6. Shared `ui/` primitives with consistent 44 px targets, focus rings, button states (medium, compounding).
7. Approved logo + finalised palette from client (dependency).
