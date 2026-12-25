# Recommended Execution Rules for Future Claude Code Sessions

Proposed additions for `CLAUDE.md` / `AGENTS.md` (not applied — Phase 0 is audit-only). Each rule references the finding that motivates it.

## 1. Session workflow
1. Work one phase at a time; begin each phase by re-reading `docs/production-audit/PRODUCTION_GAP_REPORT.md` and `IMPLEMENTATION_ROADMAP.md`.
2. The project must be under git before Phase 1. One logical change per commit; never commit `.env*`, `src/data/session-secret.txt`, `src/data/*credentials*`, or customer/order JSON.
3. End every phase with a report: changed files, migrations, env vars (names only), assumptions, pending client questions.
4. Do not install dependencies without stating why; justified candidates already identified: `eslint` + `eslint-config-next`, `@playwright/test`, `zod`, `web-push`, a migration tool, shadcn/Radix primitives.

## 2. Source-of-truth & content integrity (Master Doc §2, §4)
5. Never invent or hard-code: MRP/reference prices, discount %, shipping fees, stock quantities, ratings/review counts, certifications ("Certified Organic"), delivery promises ("Next-Day"), health claims, taglines, phone numbers, addresses, legal text. Missing values → configurable field + "Pending client confirmation" state + hidden in UI. (C4, C10)
6. Never ship demo/sample data in customer-facing components; build real empty states. (C3)
7. Brand strings come only from `src/lib/brand-tokens.ts` / admin settings. CI grep must fail on `ilai|ghee|A2 milk|millet|paneer|bhuvanesh` in `src/` and `public/` filenames.

## 3. Architecture boundaries
8. PostgreSQL (Supabase) is the single source of truth in production. No new JSON-file persistence; JSON fallback allowed only in `NODE_ENV=test`/dev and must never be written to in production. (C5, C6)
9. Schema changes only through versioned migrations — no new `CREATE/ALTER TABLE` inside request handlers. (S-17)
10. Money/stock/order logic stays in `src/lib/pricing.ts` + `order-service.ts`, executed in a DB transaction with conditional stock updates and unique payment ids. (C7)
11. Never import a function from a `"use client"` module into a server component; shared helpers live in `src/lib/`. (C1)
12. Every new API route must be added to the middleware matrix test; public routes enforce their own auth inside the handler. (C2)
13. Keep the existing Next.js route-handler backend; do not introduce NestJS without explicit owner approval.

## 4. Security
14. Secrets only in server env; nothing secret with `NEXT_PUBLIC_`. Provider keys entered in admin must be encrypted at rest or kept in env.
15. Validate all external input with shared schemas (Zod) at the route boundary; uploads: raster MIME allow-list + size cap, no SVG.
16. Verify every webhook/callback signature; idempotency keys stored in DB.
17. Admin actions require role checks once roles exist, and write an audit log entry.
18. Never add diagnostic endpoints that mutate data (`/api/test-db` pattern).

## 5. Notifications & consent (Master Doc §20)
19. No message (WhatsApp/push) without a stored, valid consent record for that channel & purpose; re-check consent, purchase and cart state immediately before dispatch.
20. Record honest statuses (queued / accepted / failed / clicked) — never log "sent" without a provider response. (H8)
21. All schedules, delays, quiet hours, caps and templates are admin-configurable; no hard-coded intervals.

## 6. AI rules
22. AI Studio lives only inside Add/Edit Product; no standalone admin destination.
23. Generation must use a stored original image as the source; never auto-publish; at least one original image remains primary.
24. Track model, prompt version, cost and requester per job; enforce budget caps.
25. AI text output is a draft requiring human approval and must be grounded only in admin-entered facts.

## 7. UX quality bar (every feature)
26. Each screen/action implements loading, empty, error, success and unauthorized states; route groups have `loading.tsx` and `error.tsx`.
27. Mobile-first: verify at 360/390/768/1440 with Playwright; tap targets ≥ 44 px for non-inline controls; floating widgets must never overlap primary actions.
28. Use shared `src/components/ui/*` primitives and theme tokens — no new hard-coded hex values.

## 8. Definition of done (replace current checklist in CLAUDE.md)
- `npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build` all pass.
- Playwright smoke (storefront + checkout in Razorpay test mode) passes on mobile and desktop projects.
- Middleware matrix test passes; legacy-brand grep clean.
- No unconfirmed commercial values or claims introduced; pending items listed in the phase report.
