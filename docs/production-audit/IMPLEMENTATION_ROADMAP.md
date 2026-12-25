# Implementation Roadmap (dependency-aware)

Principle: preserve what works (catalogue seed, server pricing, Razorpay verification, scrypt sessions, embedded AI panel, storefront layout) and fix launch blockers first. No rewrite to NestJS. Each phase ends with `npm test`, `tsc`, `next build`, and the phase-specific checks below.

**Phase −1 (prerequisite, ~0.5 day):** `git init` + initial commit of the current state, so every later change is reviewable and reversible. Agree on target hosting (cPanel vs Vercel/other) because it decides file-storage and cron strategy.

---

## Phase 0 — Codebase audit ✅ (this deliverable)

---

## Phase 1 — Stabilisation, brand cleanup & data integrity
**Outcome:** no crashes, no legacy/unconfirmed content in front of customers, DB is the single source of truth.

| Work item | Files | Risk |
|---|---|---|
| Fix category crash (move `isAtelierImage` to `src/lib/`) | `category/[slug]/page.tsx`, `CategoryVisual.tsx` | Low |
| Fix middleware allow-list for notifications/cron (route-level auth retained) | `middleware.ts`, `api/notifications/*`, `api/cron/*` | Low |
| Remove demo cart/checkout items & hard-coded coupons | `CartClient.tsx`, `CheckoutClient.tsx` | Low |
| Remove unconfirmed claims; make trust badges/config editable & default hidden | `ProductDetailClient.tsx`, `ShopClient.tsx`, `AccountClient.tsx`, `subscribers-store.ts` | Low |
| Legacy brand replacement per `LEGACY_BRAND_AUDIT.md §7`; remove `DirectStoreSection`, `test-db`, `generate_schema.js`, Medusa client; reference-check & delete legacy images | many | Medium (reference checks) |
| Pending-confirmation config: shipping tiers, stock, tagline, contact numbers → "not set" state | `store-settings.ts`, `brand-tokens.ts`, `notifications-store.ts` | Low |
| Persistence: migrations folder (SQL or Prisma Migrate), move pending checkouts, notification data, reset tokens to Postgres; disable JSON fallback when `NODE_ENV=production`; require `SESSION_SECRET` | `src/lib/db.ts`, `*-store.ts`, `pending-checkouts.ts`, `session.ts` | **High** (touches every store) |
| Read categories/navigation from DB everywhere (sitemap, Shop, Home) | `sitemap.ts`, `ShopByCategory.tsx`, `ShopClient.tsx` | Low |
| Exclude `src/data` runtime files from deploy zip | `package.json` | Low |
| Add ESLint config + `error.tsx`/`not-found.tsx`/`loading.tsx` | `src/app/` | Low |

**Dependencies:** brand spelling/logo/tagline confirmation (for replacement text); Supabase credentials for migration testing.
**Testing:** middleware allow-list table test; category pages render; no "ilai/ghee/milk" strings in `src/` outside docs (CI grep); DB-mode integration tests against a local Postgres.
**Done when:** all storefront routes render at 7 widths with no console errors; legacy grep clean; production refuses to start without DB + `SESSION_SECRET`.

## Phase 2 — Design system & complete mobile responsiveness
**Outcome:** consistent premium UI with full system-status feedback.

- `src/components/ui/` primitives (shadcn/Radix): Button, Input, Select, Dialog, Sheet, Toast, Skeleton, Badge — 44 px targets, focus rings, loading/disabled states.
- Replace hard-coded hex with tokens; approved logo assets.
- Mobile: single compact contact FAB (no overlap), sticky PDP price/ATC, toast placement above bottom nav, checkout order (contact → address → payment).
- Skeletons for Home/Shop/PDP; image pipeline (enable Next image optimisation or Sharp variants), blur placeholders; remove global cursor/leaves.
- Accessibility pass (semantic buttons, single H1, contrast, keyboard).
**Dependencies:** Phase 1; client approval of palette/logo. **Risk:** Medium (visual regressions). **Testing:** Playwright visual snapshots at 360/390/768/1440; axe checks. **Done when:** 0 overflow, ≥90 % of non-inline targets ≥ 44 px, Lighthouse mobile perf ≥ 80 on PDP.

## Phase 3 — Core commerce correctness & admin CMS completeness
**Outcome:** reliable order lifecycle and self-service admin.

- Transactional order creation: conditional stock decrement, unique payment id, coupon usage counters; webhook + callback idempotent across processes.
- Order lifecycle: enumerated statuses, transition rules, history table, cancel → stock restore, soft delete/archive.
- Order confirmation route `/order/[id]` (signed token) + confirmation/status emails.
- Customer: verified ownership of orders (customer_id link, not phone), saved addresses, email verification (if client wants).
- Admin: **roles & permissions** (Owner/Admin/Manager/Content Editor/Order Staff), audit log, product duplicate/archive, dedicated Coupons module (limits, dates), inventory adjustments with reason + movement history, unsaved-change guard, CSV export (import optional).
- Security: OAuth `state`, upload validation (raster only, size cap), security headers, DB SSL CA, DB-backed rate limiting for auth/checkout.
**Dependencies:** Phase 1 persistence; Razorpay **test** keys; client decisions on guest checkout, roles, shipping rules. **Risk:** High (money paths). **Testing:** concurrency test on last unit; duplicate webhook test; price-tamper test; role-matrix tests; Playwright checkout E2E in Razorpay test mode. **Done when:** Master Doc §15 commerce checklist items pass.

## Phase 4 — AI Product Image Studio hardening (+ optional copy assistant)
- Remove `/admin/ai-studio` page/link; panel only.
- Source-image containment; no text-only fallback; async job + polling; cost from response metadata; monthly budget cap; per-role generate/approve permission; "≥1 original image stays primary" rule; prompt versioning.
- Optional: wire `generateGroundedDraft` for product copy drafts (approval required) — only if client approves budget.
**Dependencies:** OpenAI key + budget; roles (Phase 3). **Risk:** Medium. **Testing:** unit tests for approval gate and path containment; manual quality review of 4 presets on the 5 products. **Done when:** §20.9 AI acceptance items pass.

## Phase 5 — Notification Manager & engagement
- Restructure admin menu to exactly: WhatsApp Product-Interest · Browser Notifications · Add-to-Cart Reminders · Repeated Notifications (decide fate of existing "Resale" workflow — client decision).
- Data model (Postgres): `communication_consent`, `notification_preference`, `product_search_event`/`product_interest_event`, `cart_abandonment_event`, `notification_schedule`, `notification_attempt`, `push_subscription`.
- Consent capture UI (account + checkout), opt-out handling (WhatsApp STOP keyword via inbound webhook), customer preference page.
- Search-event tracking (signed-in only), cart events (signed-in + permitted guest id).
- Scheduler: DB-backed job runner (pg-boss or cron hitting a secret-protected endpoint), dedup keys, quiet hours with timezone, frequency caps, max attempts, expiry, bounded backoff, cancel on purchase/cart clear/opt-out, re-validate consent & cart state immediately before send.
- Web Push: add `web-push` (justified: VAPID signing) and real dispatch; handle 404/410 subscription expiry; record queued/accepted/failed/clicked honestly.
- WhatsApp: approved template messages (Meta Cloud API), delivery-status webhook with signature verification.
**Dependencies:** client approval of WhatsApp use, templates, intervals, quiet hours, guest eligibility; WhatsApp Business account; VAPID keys; Phase 1 persistence. **Risk:** High (compliance/spam). **Testing:** rule-engine unit tests (consent, dedup, quiet hours, caps, cancellation); integration test with provider sandbox. **Done when:** §20.9 notification acceptance items pass.

## Phase 6 — Testing, security & performance hardening
- Playwright suite (storefront + admin + checkout, mobile & desktop projects); coverage thresholds for `pricing`, `order-service`, `notifications`.
- Dependency audit, secret scan, header verification, rate-limit verification, backup/restore drill with owner.
- Performance: caching/ISR for catalogue pages, remove `no-store` blanket, image CDN.
- Error monitoring hooks (e.g. Sentry) and structured logging.

## Phase 7 — Production readiness & deployment verification
- Staging environment with Razorpay test → live switch checklist, SMTP SPF/DKIM/DMARC, webhook URLs, cron schedule, env var audit.
- Content sign-off: policies, about, contact, product claims, prices/MRP, shipping.
- Smoke test on production domain, rollback plan.

## Sequencing summary
```
−1 git/hosting ─► 1 Stabilise+brand+DB ─┬─► 2 Design system/mobile ─┐
                                         └─► 3 Commerce/CMS/roles ───┼─► 4 AI hardening
                                                                     └─► 5 Notifications ─► 6 QA/Sec/Perf ─► 7 Launch
```
Phases 2 and 3 can run in parallel once Phase 1 persistence lands (different files). Phases 4 and 5 depend on roles (Phase 3) and client approvals.
