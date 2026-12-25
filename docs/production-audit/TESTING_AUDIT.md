# Testing Audit

All commands were run in an **isolated scratch copy** (`npm ci` from the existing `package-lock.json`). Nothing was installed or changed in the project folder. No DB, payment, OpenAI, SMTP or WhatsApp credentials were used; no orders, payments, messages or DB writes were performed.

## 1. Infrastructure present

| Item | Present? | Notes |
|---|---|---|
| Unit/integration tests | 1 file, 11 tests | `src/__tests__/commerce.test.ts` (Vitest, node env) |
| API/route tests | ❌ | none |
| Playwright / E2E | ❌ | not installed, no config (Master Doc §19 requires Playwright) |
| Lint | ❌ | `npm run lint` = `next lint`, but **ESLint is not a dependency and no config exists** → cannot run non-interactively |
| Type-check | ✅ | via `tsc --noEmit` / `next build` |
| Coverage | ❌ | no coverage provider configured |
| CI | ❌ | not a git repo; no pipeline |

## 2. Execution results

| Check | Command | Result | Classification |
|---|---|---|---|
| Install | `npm ci` | OK (npm 11 warns `sharp` install script not approved; `require('sharp')` still loads) | Passed (with warning) |
| Unit tests | `npx vitest run` | **11/11 passed** in 1.4 s | Passed |
| TypeScript | `npx tsc --noEmit` | exit 0 | Passed |
| Production build | `npx next build` | **Compiled successfully** (Next 15.5.27); warning: inferred workspace root due to multiple lockfiles | Passed |
| Lint | `npm run lint` | ESLint absent | Blocked / Not implemented |
| Route smoke test | curl on 10 storefront routes + API | all storefront pages 200; `/product/neem-wood-comb` 404 (slug is `dual-tooth-comb`); **notification + cron APIs 401** | Failed (S-01) |
| Responsive sweep | in-app browser, 7 widths × 15 pages | see `MOBILE_RESPONSIVENESS_AUDIT.md` | Passed with issues |
| Checkout / payment E2E | — | needs Razorpay **test** keys | Blocked |
| DB mode | — | needs Supabase/Postgres credentials | Blocked (only JSON fallback mode exercised) |
| Admin UI runtime | — | needs admin credentials; audit did not authenticate | Not verifiable (code review only) |
| AI generation | — | needs OpenAI key + budget approval | Blocked |
| WhatsApp / Web Push delivery | — | needs provider creds; Web Push sending library absent | Blocked / Not implemented |

## 3. What the 11 existing tests cover
1. 7 parent categories + DAILY ECO ESSENTIALS subcategory exist (JSON seed).
2. 5 supplied products under Daily Essentials → daily-eco-essentials.
3. Dual Tooth Comb displays "NEEM WOOD COMB"; supplied prices preserved.
4. Deleting a category with products is blocked.
5. `parseCartLines` rejects empty/invalid payloads.
6. Subtotal + delivery computed server-side.
7. Free-shipping threshold.
8. AI Studio reports provision mode without key.
9. Published blog articles load.
10. Indian mobile normalisation + template rendering.
11. WhatsApp provision mode / push status.

All tests run against **JSON fallback mode only**.

## 4. Missing coverage (required by Master Doc §19.4)

| Area | Priority | Suggested test |
|---|---|---|
| Middleware allow-list | Critical | table test: every storefront-called endpoint returns non-401 without admin cookie (would have caught S-01) |
| Payment webhook idempotency | Critical | same `payment.captured` twice + browser callback → exactly one order |
| Concurrent stock | Critical | two parallel checkouts for last unit → one succeeds |
| Pricing tampering | High | client sends altered price/total → server price used / 409 |
| Coupon rules | High | expired, min-spend, category eligibility, usage cap |
| Order lifecycle | High | allowed status transitions; cancel restores stock |
| Role permissions | High | once roles exist |
| Product/category publish | High | unpublished never appears in `/api/products`, sitemap, PDP |
| Notification rules | High | consent required, dedup window, quiet hours, cancel on purchase |
| AI approval gate | Medium | generated image never appears in product gallery before approve |
| E2E (Playwright) | High | browse → add to cart → checkout (Razorpay test mode) → order visible in account & admin; mobile viewport project |
| Visual regression | Medium | key pages at 360/768/1440 |
