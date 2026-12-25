# Mobile Responsiveness Audit

## Method
- Production build (`next build` + `next start`) from an isolated scratch copy, JSON-fallback data, served on `localhost:3100`.
- Automated sweep: each page loaded in a same-origin iframe at **360, 375, 390, 414, 768, 1024, 1440 px** (800 px tall); measured `scrollWidth > clientWidth` (horizontal overflow) and interactive elements smaller than 44×44 px.
- Manual screenshots at 360, 390 and 1440 px for Home, Shop, PDP, Cart, Checkout, Admin login.
- Limitations: the browser pane was partly hidden (animations/IntersectionObserver may be throttled); admin pages behind login were not tested; real-device Safari/Android not tested; no Lighthouse run.

## 1. Horizontal overflow — result
**No horizontal overflow on any of 15 pages at any of the 7 widths** (105/105 checks `ok`). Pages: `/`, `/shop`, `/categories`(→`/category`), `/category/daily-essentials`*, `/product/dual-tooth-comb`, `/cart`, `/checkout`, `/login`, `/account`(→`/login`), `/wishlist`, `/blog`, `/about`, `/contact`, `/wholesale`, `/faq`.

\* `/category/[slug]` returned **0 interactive elements because the page crashes** (client-side exception) — see FEATURE_AUDIT #17a. This is a functional failure, not a layout pass.

## 2. Touch targets (< 44×44 px), same at every width

| Page | Small / total interactive |
|---|---|
| Home | 55 / 83 |
| Shop | 53 / 78 |
| Product detail | 46 / 63 |
| Cart | 34 / 46 |
| Checkout | 29 / 49 |
| Login | 28 / 39 |
| Wishlist | 22 / 31 |
| Blog | 26 / 37 |
| Contact | 26 / 36 |
| Wholesale | 27 / 37 |
| About / FAQ | 20–22 / 31 |

Roughly **60–70 %** of tap targets are under the 44 px guideline (includes inline text links, which are acceptable; the remainder are icon buttons, quantity steppers, filter chips, footer links). Home at 360 px also has **51 text nodes below 12 px**.

## 3. Viewport-specific issues observed

| # | Width | Page | Issue | Severity |
|---|---|---|---|---|
| M-01 | all mobile (360–414) | all storefront | **Floating Call + WhatsApp buttons** (stacked, bottom-right, ~56 px each) sit above the bottom nav and **overlap content**: hero carousel "next" arrow (Home), product H1 "NEEM WOOD COMB" (PDP), qty stepper (Cart), payment option text (Checkout). They also use a placeholder phone number. | High |
| M-02 | 360–414 | PDP | Price + "Add to Cart" are below the fold (gallery + 2 category chips + H1 first); no sticky add-to-cart bar (Master Doc §11 asks for sticky ATC on mobile). | High |
| M-03 | 360–414 | PDP | "Added to Cart" toast renders over the bottom navigation bar. | Medium |
| M-04 | 360–414 | Cart (empty) | Empty cart shows Ilai demo products instead of an empty state. | Critical (content) |
| M-05 | 360–414 | Checkout | Step header says "Cart ✓ Completed" even with an empty cart; payment methods listed before contact/address on mobile, long single-column scroll. | Medium |
| M-06 | all | Home | Hero product card initially renders an empty framed box until the JS slide animation runs (observed at 360 and 1440). Content depends on JS animation to become visible. | Medium |
| M-07 | 360 | Home | Header logo is the temporary JPEG (1024 px source at 120 px), not the approved red-on-black logo; logo legibility low at this size. | Medium |
| M-08 | all | global | Custom animated cursor + floating leaves mounted globally (no value on touch devices). | Low |
| M-09 | all | Home | Two `<h1>` elements. | Low |
| M-10 | 768–1024 | — | No layout breakage detected by the sweep; visual review at tablet widths for admin pages still required (Master Doc: admin must be tablet-usable). | ❔ |

## 4. What is working well
- Mobile bottom navigation (Home / Categories / Shop / Wishlist / Account) with active state.
- Sticky header with search + cart badge; cart count updates instantly.
- Product cards and gallery scale correctly; no image overflow.
- Typography pairing (Playfair Display + Inter) and brand red `#B81D24` applied consistently on storefront.

## 5. Verification still required (cannot be done in this environment)
- Real iOS Safari (safe-area insets with bottom nav + floating buttons) and Android Chrome.
- Admin panel at 768/1024 after login.
- Razorpay checkout modal on mobile (needs test keys).
- Lighthouse mobile performance (images are unoptimised — see P-01).
