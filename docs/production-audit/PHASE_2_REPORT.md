# Phase 2 Report — Design System, Motion & Mobile Experience

Date: 2026-12-01 · Scope: IMPLEMENTATION_ROADMAP.md Phase 2 + the "Essential for launch" rows of CREATIVE_MOTION_AUDIT.md that need no backend change.
Rollback snapshot of the pre-Phase-2 project: `../_baseline_before_phase2.tar`.

## 1. Foundation
| Item | Where |
|---|---|
| One animation library: `motion` 12.43 (Framer Motion successor). App wrapped in `LazyMotion` (features lazy-loaded) + `MotionConfig reducedMotion="user"`; components use `m.*` | `package.json`, `src/components/providers/MotionProvider.tsx`, `src/lib/motion-features.ts` |
| Motion tokens in one place (durations 100/180/280/450 ms, standard/entrance/exit easings, springs, stagger cap) mirrored in CSS variables and Tailwind (`duration-fast`, `ease-entrance`, `animate-enter`, …) | `src/lib/motion.ts`, `src/app/globals.css`, `tailwind.config.ts` |
| Status colours for the 9-state system (`status-success|warning|error|info`) — **success green `#2F6B3A` pending client approval** | `tailwind.config.ts` |
| Global gold `:focus-visible` ring; reduced-motion rule keeps status spinners (`.motion-status`) moving slowly | `globals.css` |
| `useMotionBudget` (reduced motion / data-saver / low-power) and `usePageVisible`; shared `useCarouselAutoplay` | `src/hooks/` |

## 2. Shared components (`src/components/ui/`)
- **Button / ButtonLink / useFlashState** — idle, hover (pointer only), focus, pressed, loading (spinner, width locked), success (check pops), disabled with reason.
- **Feedback** — `Skeleton`, `StatusRow` (processing with indeterminate bar — never a fake %, success, warning, error with action), `ProgressSteps`, `CheckMark` (stroke draw), `AnimatedNumber` (≤ 280 ms tween that always lands on the exact value; screen readers get the final value), `EmptyState`.
- **WishlistHeart** + `useWishlist` — one source of truth; every heart on the page stays in sync (the logic had been copied into 3+ components).
- **CartCountBadge** — number rolls and the badge springs on every add.
- **Toast system** (rewritten, `src/components/common/Toast.tsx` + `CartContext`) — success / warning / error / info tones, thumbnail, meta line (qty + items in cart), **View cart** and **Undo** actions, pauses while hovered/focused, max 3 stacked, sits above the mobile bottom nav and above the product sticky bar.
- `CartContext.addToCart` — warning (not success) for out-of-stock and stock-limit cases; fly-to-cart shows the real quantity (was always "+1"); `removeWithUndo` restores the exact line.

## 3. Illustration set (`src/components/illustrations/index.tsx`)
19 original inline-SVG illustrations in one "workshop line" style (charcoal 2.5 px rounded stroke, cream fill, gold accent, one red focal element; neem leaf, comb, bamboo, kraft parcel with a red "DB" seal): empty cart, no results, order placed, delivered, payment pending, payment failed, offline, empty wishlist, empty orders, AI generating, unavailable, cancelled, something went wrong, and tracking stages confirmed → packing → shipped → out for delivery. One-shot entrance motion via `.ill-*` CSS; loops only while work is in progress. **Style pending client approval.**

## 4. Experience changes by area
**Cart & checkout** — animated cart drawer (side panel ≥ sm, bottom sheet on mobile, focus trap, Esc, scroll lock); 44 px steppers with stock limit and reason; totals tween to exact values; remove with Undo; real empty states; `ProgressSteps` everywhere. Checkout shows named payment phases ("Preparing secure payment…" → "Complete your payment in the Razorpay window" → "Payment received — confirming your order…"), locks the form and warns before leaving during confirmation; if confirmation fails **after** payment there is no retry/pay button ("Please do not pay again"). Success screen renders only from the server's order: parcel illustration, check mark, order number with Copy, truthful payment line, one short celebration (skipped under reduced motion). Razorpay `payment.failed` no longer ends the attempt early (the shopper can retry inside Razorpay's window).

**Product discovery** — cards: pointer-only hover lift, touch press, quick-add 44 px button whose "Added" state appears only if the cart really changed; PDP Add to Cart is a real `<button>`; **mobile sticky add-to-cart bar**; gallery cross-fades, zoom visible on touch/keyboard, lightbox is an accessible dialog; quick view animated + accessible; search shows skeletons (no more false "No products found"), error with Retry, no-results illustration + category chips; shop grid re-flows on filter changes; shop hero carousel pausable. Removed invented combo ratings/reviews (5.0★ / 38, 5★ / 24) and a fake stock of 50 that capped combo quantities.

**Homepage & performance** — hero: no scroll-driven re-renders, reserved image frame, cross-fade, pause/play, no autoplay under reduced motion or hidden tab; reviews carousel's per-frame `setState` loop replaced by scroll-snap with buttons; Signature section's infinite pulses/spinning beams replaced by one-shot reveals; scroll reveals never hide product grids, prices or CTAs and never flash; exactly one `<h1>`; global animated cursor and two unused decor components removed; 9 unused Tailwind animations and dead CSS deleted. **Next.js image optimisation is now on** (escape hatch `NEXT_IMAGE_UNOPTIMIZED=true`; remote images must be https).

**Account, wishlist, admin** — truthful order tracker (Placed → Processing → Shipped → Delivered, Cancelled as its own state, stage illustration, no fake "Packed", no live-tracking claims); illustrated empty states; wishlist page on the shared hook with Undo. Admin dashboard: skeletons, exact animated KPIs, hard-coded "up" arrows removed, load errors shown with Retry instead of silent zeros, inquiries count bug fixed, **real 14-day order-value chart** from stored orders (honest empty message when there is too little data). AI Studio panel: errors caught and shown with Retry, real elapsed-seconds counter while generating (no %), approve/reject/delete guarded against double clicks with visible results, clear "not configured" state.

**Integrity fixes found while integrating** — Signature section no longer falls back to an invented ₹380 price (shows "View in shop" when the spotlight has no price); announcement bar "Introductory Offers Live" → "Introductory Offers"; dead `animate-in` / non-existent colour classes removed from 12 files.

## 5. Verification
| Check | Result |
|---|---|
| `npx tsc --noEmit` | pass |
| `npm run lint` | 0 errors (310 warnings, pre-existing `any`/`<img>` mostly) |
| `npm test` | 41/41 |
| `npm run build` | pass |
| Browser (390 px): add to cart → "Added ✓", rich toast with View cart/Undo, sticky bar above bottom nav, toast lifted above sticky bar, cart drawer opens as bottom sheet with focus on Close, Esc closes | pass |
| Playwright with `prefers-reduced-motion: reduce`: hero does not autoplay (6 s), **0 running animations**, no text hidden near the fold, one `<h1>` | pass |
| Viewport sweep (see §6) | see below |

## 6. Known issues & decisions for you
1. **Bundle size over the audit's budget.** First-load JS grew ~45–50 kB per page (e.g. product page 128 → 175 kB, checkout 192 kB → 188 kB after optimisation). Measured: motion's core (`m` + `AnimatePresence`) is ~33 kB gzipped in v12 — far more than the ~5 kB the audit estimated — and webpack bundles the "lazy" features eagerly. Options for Phase 6: keep it; or move motion out of always-loaded components (cards/toasts back to CSS) and keep it only in drawers/modals/checkout.
2. **Layout re-flow animations are inactive.** `layout` props (cart row collapse, grid re-flow) need motion's `domMax` features (~+10 kB more); with `domAnimation` they degrade gracefully (instant re-flow, exits still fade). Decide together with item 1.
3. Spotlight "Add to Cart" is hard-wired to the Bamboo Hair Comb product id regardless of which product is spotlighted (pre-existing) → Phase 3: link the spotlight to a real product.
4. Toast actions can't be reached by keyboard while the cart drawer's focus trap is active.
5. COD retry after a lost response could still create a duplicate order (pre-existing) → Phase 3 idempotency.
6. Not done (need Phase 3 data): `/order/[id]` page with "Track order", status timestamps/history, 6-stage tracking (out-for-delivery etc.), payment-status polling. Drag-to-close bottom sheet (needs `domMax`).
7. **Client approvals needed:** illustration style, success green `#2F6B3A`, and whether the logo's bright red `#F40205` or the site's `#B81D24` is the master brand red.
