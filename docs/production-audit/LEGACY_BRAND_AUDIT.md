# Legacy Brand Audit — Ilai Organics → DR. BEEPY'S

Method: case-insensitive repository search for `ilai`, `elai`, `bhuvanesh`, `founder`, `ghee`, `milk`, `millet`, `paneer`, `A2`, `organics`, `chennai`, plus inspection of `public/images/` filenames and `src/data/*.json`. Nothing was changed.

Classification key:
- **R — Replace**: customer- or admin-visible legacy content; must be replaced with confirmed Dr Beepy's content or removed.
- **C — Configurable**: should move to CMS/config, value pending client confirmation.
- **D — Delete candidate**: dead/legacy asset or code with no Dr Beepy's use (delete only after confirming no reference).
- **K — Keep**: legitimate technical history/documentation.

## 0. Brand-identity questions found during audit (CLIENT CONFIRMATION REQUIRED)

| Item | Finding | Action |
|---|---|---|
| Brand spelling | Supplied logo reads **"DR.BEPPY'S"** (letters B‑E‑P‑P‑Y); code, Master Doc and domain use **"Dr Beepy's"** (`src/lib/brand-tokens.ts:2`). | Confirm exact spelling before any brand cleanup. Register item #1 of Master Doc §16. |
| Tagline | `brand-tokens.ts:3` sets `"Nature's Craft, Refined"`. Master Doc says tagline is **not supplied** — do not invent. | Mark pending / make empty until supplied. |
| Logo | `/brand/temp-logo.jpg` (temporary). Approved logo (red on black) supplied in chat only — not yet in repo. | Add approved logo files (SVG/PNG, light & dark variants) in Phase 1. |
| Contact details | `care@drbeepys.com` hard-coded in ~10 files; placeholder phone `919876543210` / `+91 98765 43210` in `src/lib/notifications-store.ts:42-43` (floating WhatsApp/call buttons). | Replace with confirmed values or hide widgets until supplied. |
| Physical store | Ilai's Peravallur, Chennai address in `DirectStoreSection.tsx:24-25`. | Remove section unless Dr Beepy's has a store. |

## 1. Explicit "Ilai / ILAI / ilaiorganics" references

| File:line | Content | Visible to | Class |
|---|---|---|---|
| `src/app/admin/layout.tsx:8` | title template `"%s \| Ilai Admin"` | Admin (browser tab) | R |
| `src/app/admin/orders/page.tsx:160` | CSV filename `ilai_orders_*.csv` | Admin | R |
| `src/app/login/LoginClient.tsx:152` | "Welcome to the Ilai family." | **Customer** | R |
| `src/app/checkout/CheckoutClient.tsx:1083` | "Already an Ilai customer?" | **Customer** | R |
| `src/app/checkout/CheckoutClient.tsx:1407` | placeholder `ILAI50, ORGANIC10` | **Customer** | R |
| `src/app/cart/CartClient.tsx:36-64` | `DEFAULT_ACTIVE_COUPONS` ILAI50 / ORGANIC10 / FESTIVE100 shown as fallback coupons | **Customer** | R (remove; coupons must come only from DB) |
| `src/lib/coupons-store.ts:104, 174` | seeds coupon `ILAI50` "organic orders" | Customer via API | R |
| `src/app/admin/settings/page.tsx:700` | placeholder `ILAI50, HARVEST10` | Admin | R |
| `src/app/admin/subscribers/page.tsx:55-60, 760, 814, 828, 978` | default campaign coupon ILAI50, product "Pure Desi Cow A2 Bilona Ghee", "Shop Pure Organics" | Admin → **emails to subscribers** | R (high risk: would be emailed) |
| `src/data/email-campaigns.json` | "Ilai Organics family", ILAI coupon (5 hits) | Admin history / email | R / D |
| `src/app/admin/spotlight/page.tsx:41-44, 371, 426` | default spotlight "ILAI Pure Ghee" + ghee image | Admin → storefront if reset | R |
| `src/lib/spotlight-store.ts:89-91` | DB fallback title "ILAI Pure Ghee", `/images/pure_ghee.jpg` | **Customer** when spotlight row empty | R |
| `src/app/admin/reviews/page.tsx:393, 519, 533` | "ILAI Pure Ghee", "Best pure cow ghee!" | Admin | R |
| `src/lib/reviews-store.ts:26` | filter for "ILAI Pure Ghee" | Logic | R (clean after data cleanup) |
| `src/components/home/DirectStoreSection.tsx:24-25,51-56,75,123-231` | Ilai store address, Google Maps "Ilai Organics" query, A2 milk/paneer copy | **Customer** (if rendered) | R / D |
| `src/lib/db.ts:23` | default DB user `ilaiorganics` | Config | C (use env only; no legacy default) |
| `src/app/api/test-db/route.ts:14,118-119` | `ilaiorganics` user, diagnostic candidates | Admin API | D (remove whole route) |
| `scripts/generate_schema.js:19-450` | "ILAI ORGANICS – COMPLETE DATABASE SCHEMA", `admin@ilaiorganics.com` / `Admin@123` seed, `store_name 'Ilai Organics'` | Dev tooling | D (contains a known default password) |
| `AGENTS.md:4`, Master Doc | "transformed from the Ilai Organics foundation" | Docs | K |

## 2. Legacy product/category copy (no "Ilai" keyword, still wrong brand)

| File:line | Content | Visible to | Class |
|---|---|---|---|
| `src/app/shop/page.tsx:16-18` | SEO title "Shop Organic Groceries", description "60+ pure organic products — cold pressed oils, A2 dairy, jaggery, millets…" | **Search engines / customers** | R (SEO-critical) |
| `src/app/shop/ShopClient.tsx:426` | banner alt "Farm Stall – Cold-Pressed Oils, Ghee, Millets & Spices" | Customer (a11y/SEO) | R |
| `src/app/account/AccountClient.tsx:528, 813` | empty-state copy "cold-pressed oils, A2 Vedic milk…" | **Customer** | R |
| `src/app/wishlist/WishlistClient.tsx:132` | empty state "cold-pressed oil, Vedic ghee, organic pulses" | **Customer** | R |
| `src/app/cart/CartClient.tsx:76-108` | `DEMO_ITEMS` groundnut oil / cow ghee / palm jaggery | **Customer** (empty cart) | R (remove demo data) |
| `src/app/checkout/CheckoutClient.tsx:101-125, 209-225` | `DEFAULT_ITEMS` demo order lines when cart empty | **Customer** | R (remove; show empty state) |
| `src/app/login/LoginClient.tsx:27, 242` | default login banner `login_traditional_ghee_banner.png`, alt "Traditional Vedic Ghee Preparation" | **Customer** | R |
| `src/lib/combos-store.ts:31-77` | seeded combos: oils + ghee, millet breakfast, pickles | Customer if seeded | R |
| `src/app/admin/combos/page.tsx:623` | placeholder "Groundnut Oil 1L + … Cow Ghee" | Admin | R |
| `src/lib/everyday-needs-store.ts:33`, `admin/everyday-needs/page.tsx:41,59` | `/category/millet-foods`, "Flame / Pure Ghee" | Customer link → 404 | R |
| `src/app/admin/banners/page.tsx:30-353` | ~20 banner slots describing ghee, milk, Chennai store, founder Bhuvanesh, "Butter & Ghee Revolution" with legacy `defaultUrl`s | Admin + **storefront defaults** | R (rebuild slot list for Dr Beepy's pages) |
| `src/lib/notifications-store.ts:45, 57` | greeting/welcome copy "fresh herbal batches" | Customer | C (copy needs approval) |

## 3. Legacy founder / people references
| Ref | Location | Class |
|---|---|---|
| "Co-Founder Portrait (Bhuvanesh)" slot, key `story_founder_bhuvanesh` | `src/app/admin/banners/page.tsx:138-145` | R |
| `founder_bhuvanesh*.jpg/png` (6 files) | `public/images/` | D (personal images of a third party — remove) |

## 4. Legacy image assets (`public/images/`, 118 files)
Only `public/images/drbeepys/` (22 files) is Dr Beepy's. The remaining **~96 root files + `exact/`, `ref_crops/`, `ref_exact/`** are Ilai Organics or design-reference/debug assets, e.g.:

- Products/categories: `pure_ghee.jpg`, `signature_ghee.*`, `cat_dairy*`, `cat_millet*`, `cat_oils*`, `cat_nuts*`, `cat_pickles*`, `cat_spices*`, `prod_milk*`, `prod_oil*`, `prod_jaggery*`, `prod_dryfruits*`, `ghee_jar_cutout_*`, `hero_carousel_{ghee,milk,oil}*`, `home_hero_ghee*.png`
- Story/people/place: `founder_bhuvanesh*` (6), `ourstory_*` (11), `story_born_from_milk.jpg`, `story_covid_glass_milk.jpg`, `ilai_chennai_retail_store.jpg`, `direct_store_*`
- Login: `login_*ghee*`, `login_jaggery*`, `login_ref_*`
- Debug/reference: `debug_*.png` (4), `*_exact.png`, `*_ref.png`, `ref_crops/`, `ref_exact/`, `exact/` (screenshots of the old site)
- Legacy logos: `logo.png`, `logo-original.png`, `logo-white.png`, `logo_ref.png` (verify — likely Ilai)
- Cursor: `leaf-cursor*.png` (5) + `public/uploads/1792479098530-elai_leaf_cursor_64p.png` ("elai" leaf cursor used by `AnimatedCursor`)

`public/uploads/` (11 files) contains WhatsApp images and Gemini-generated images of unknown provenance — review before launch.

Class: **D** after a reference check (`grep` each filename in `src/` and in DB `site_images`). Total weight ≈ 18 MB in `public/`.

## 5. Runtime data (`src/data/`)
| File | Finding | Class |
|---|---|---|
| `email-campaigns.json` | Ilai campaign history | D |
| `custom-customers.json`, `custom-orders.json`, `subscribers.json`, `custom-messages.json` | test/real personal data committed to source | D from source; migrate to DB |
| `admin-credentials.json` | scrypt hash of admin password in source tree | Move to DB/env; never ship in zip |
| `session-secret.txt` | live session signing secret in source tree (gitignored, but included by `npm run zip`) | Remove; use `SESSION_SECRET` env |
| `custom-products.json` / `custom-categories.json` | Dr Beepy's 5 products / 7 categories (correct) | K |

## 6. Storage keys / identifiers
- No `ilai_*` localStorage keys found (keys are `drbeepys_*`) ✅.
- Cookies `drbeepys_*` ✅.

## 7. Replacement map (to execute in Phase 1, after confirmations)

| Legacy | Replace with | Source of truth |
|---|---|---|
| "Ilai", "Ilai family", "Ilai customer", "Ilai Admin" | `BRAND.name` token | `brand-tokens.ts` (spelling pending) |
| ILAI50 / ORGANIC10 / FESTIVE100 fallback coupons | none — DB coupons only | Admin › Coupons |
| Ghee/milk/oil/millet demo items | remove demo data; proper empty states | — |
| Shop SEO copy | Dr Beepy's catalogue copy (combs, bamboo, thailam, oudh, incense) — **client approval** | Admin SEO fields |
| Spotlight default "ILAI Pure Ghee" | empty state / first featured Dr Beepy's product | Admin › Spotlight |
| Banner slot list | slots for actual Dr Beepy's pages | Admin › Banners |
| Chennai Direct Store section | remove or replace with confirmed store info | Client |
| Founder/story imagery | remove until client supplies facts | Client |
| `ilaiorganics` DB user default | no default; require env | `.env` |
| `scripts/generate_schema.js` | delete (superseded by `drbeepys_schema.sql`) | — |
