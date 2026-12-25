# Creative, Motion & System-Status Audit

Scope: motion, micro-interactions, illustration and visibility of system status across the Dr Beppy's storefront and admin. **Audit only. No code was changed.** Evidence comes from reading the code (file:line). Runtime observations are quoted from `UI_UX_AUDIT.md` and `MOBILE_RESPONSIVENESS_AUDIT.md`. Line numbers reflect the tree at the time of reading; other engineers are editing in parallel, so re-check before you implement.

Benchmark intent: the motion should feel as responsive and alive as a top-tier quick-commerce app, but the identity must be Dr Beppy's own. That means warm editorial cream, brand red `#B81D24`, gold `#C59B27`, charcoal `#1E1916`, Playfair Display, Inter and Caveat, and botanical/wood-craft motifs. Do not copy the visual language of any other platform.

---

## 1. Summary

**Maturity: about 2 / 5 ("decorated, not systematised").** The site already has some motion with real character. What it lacks is a **motion system**, a **state system** and **truthful status UI**. Effects are one-off: durations range from 150 ms to 700 ms, and four different easing curves are hand-typed. Several effects are decorative loops that run all the time. The most important problem is that some status visuals **show progress that the data does not support**.

| | Finding | Evidence |
|---|---|---|
| ✅ Good | **Fly-to-cart**: a quadratic arc using transform/opacity, a gold sparkle trail, a shockwave and a "+1" on the cart. It respects reduced motion and fails silently. Brand-coloured and distinctive. | `src/lib/fly-to-cart.ts:6-148`, `globals.css:204-318` |
| ✅ Good | **Toast with product thumbnail**, `aria-live="polite"`, auto-dismiss after 4 s. | `Toast.tsx:14-55`, `CartContext.tsx:117-123` |
| ✅ Good | **Scroll reveal** uses IntersectionObserver, disconnects after it reveals, and is skipped under reduced motion. | `useScrollReveal.ts:6-29` |
| ✅ Good | Global CSS reduced-motion safety net. | `globals.css:102-114` |
| ✅ Good | Order success appears **only after the backend confirms** (`res.ok && data.success`). Razorpay dismiss and failure are rejected with honest messages. | `CheckoutClient.tsx:646-668`, `:153`, `:164-166` |
| ✅ Good | Admin Notification workspace has a typed success/error/info toast. This is the best pattern in the admin. | `NotificationsWorkspace.tsx:67,85,133,136` |
| ❌ Missing | No motion library and no motion tokens. `useReducedMotion` hook has **0 callers**. No `src/components/ui/` primitives. No illustration assets: **0 SVG files in `public/`**, no Lottie. | `package.json`, `src/hooks/useReducedMotion.ts` |
| ❌ Missing | No `loading.tsx` / `error.tsx` / `not-found.tsx` anywhere. The `.skeleton` shimmer class is defined but **used nowhere**. | `find src/app`, `globals.css:95-100` |
| ❌ Missing | No `/order/[id]` confirmation or tracking route. Success is in-page state, so a refresh loses it. | `CheckoutClient.tsx:177,679` |
| ⚠ Risk: integrity | The **admin "Sales Overview" chart is hard-coded fake data** (`[15,25,30,…110]`) and is labelled "Live Data" / "Live store traffic". Every KPI shows an `ArrowUpRight` "up" icon whatever the trend. | `admin/dashboard/page.tsx:37-38,222-227,209-211` |
| ⚠ Risk: integrity | The **checkout success stepper says "Payment: Completed" and "Delivery: Process Complete"** the moment an order is placed. That includes COD orders, where payment is Pending. | `CheckoutClient.tsx:696-717` |
| ⚠ Risk: integrity | The **account order tracker marks "Packed" done for any non-cancelled order** and fills the bar 33 % for Cancelled. Every status dot pulses as if "live", including Delivered and Cancelled. The copy promises "Track live shipments", but no shipment data exists. | `AccountClient.tsx:649-716,626,501` |
| ⚠ Risk: perf | **Global custom cursor**: a full-viewport canvas plus an always-on rAF loop (idle sway runs even when the mouse is still). It re-subscribes when `isVisible` changes. It draws a green `#2E6B34` leaf, which is off-palette. | `AnimatedCursor.tsx:40-198`, `layout.tsx:125` |
| ⚠ Risk: perf | **Reviews carousel rAF loop** calls `getBoundingClientRect()` on every card (3× duplicated list) and **`setState` every frame**. That is a 60 fps React re-render with forced layout, and it keeps running off-screen. | `ReviewsSection.tsx:58-98` |
| ⚠ Risk: perf | Hero parallax stores `scrollY` in React state, so the whole hero re-renders on every scroll event. | `HeroBanner.tsx:83-90,99` |
| ⚠ Risk: a11y | Three auto-advancing carousels (4.2 s / 3.5 s / 3.5 s) have **no pause control, no hover/focus pause and no reduced-motion check** on the timer (WCAG 2.2.2). | `HeroBanner.tsx:76-81`, `ShopClient.tsx:475-483`, `CategoriesClient.tsx:152-160` |
| ⚠ Risk: content hidden | `ScrollReveal` wraps **whole sections**, including the Featured product grid. The server sends them visible. After hydration the effect adds `.scroll-reveal` (opacity 0), so sections near the fold flash visible, then hidden, then revealed, and content stays hidden until 12 % is in view. | `useScrollReveal.ts:17`, `FeaturedProducts.tsx:17` |
| ⚠ Hero image | Runtime audits saw the home hero product card render **blank until JS ran** (M-06). In the **current** code the image is no longer animation-gated (`HeroBanner.tsx:201-210`, `priority`). The remaining cause is probably the un-optimised full-size JPEG (`next.config.mjs:4 unoptimized: true`), with no placeholder, swapping `src` instantly on each slide. **Re-verify at runtime.** | |
| ⚠ Dead classes | `animate-in fade-in zoom-in-95 slide-in-from-*` is used in **12 files**, but `tailwindcss-animate` is not installed (`tailwind.config.ts:145 plugins: []`), so these are **no-ops**. The same applies to `animate-float-slow` / `animate-float-gentle` (`FloatingLeaves.tsx`), `animate-fadeIn` (`AccountClient.tsx:1096`) and the colour `brand-primaryLight0` (9 uses). | grep |

---

## 2. Existing animation inventory

RM = honours `prefers-reduced-motion`. "Global CSS" means it is covered only by the blanket override at `globals.css:102-114`, which shortens CSS animations and transitions but **does not stop JS-driven motion** (rAF, WAAPI, `setInterval` autoplay).

| # | File:line | What it does | RM | Performance notes | Recommendation |
|---|---|---|---|---|---|
| 1 | `components/common/AnimatedCursor.tsx:40-198`, mounted in `app/layout.tsx:125` | Custom dot and ring cursor with a canvas leaf-particle trail on desktop ≥1024 px. Skipped on touch and admin. | ✅ (JS check :43) | Permanent rAF loop, full-screen canvas `clearRect` every frame, effect re-runs on `isVisible`. Off-palette green. Adds no value to commerce. | **Remove** (Phase 2). If the brand wants a signature, use a hover-only CSS leaf on primary CTAs instead. |
| 2 | `lib/fly-to-cart.ts:6-148` + `globals.css:204-318` | Arc flight of the product thumbnail to `#header-cart-btn`, sparkle trail (DOM nodes every 70 ms), shockwave, "+1", WAAPI bounce of the cart button. | ✅ (:11) | Transform/opacity only. Self-terminating rAF, about 10 short-lived DOM nodes. `#mobile-cart-btn` (:37) **does not exist**, so it falls back to the header button. "+1" is hard-coded even when the PDP adds qty > 1. Fires **before** the cart state updates, regardless of the outcome. | **Refine**: show the real quantity (`+3`), trim sparkles on low-power devices (`navigator.hardwareConcurrency <= 4` or `saveData`), keep it, and move the count bounce onto the badge. |
| 3 | `components/common/Toast.tsx:14-55`, `context/CartContext.tsx:117-127` | Toast stack with thumbnail and `animate-fade-up` entry. | Global CSS | No exit animation (unmounts instantly). `type` is always `"success"`; the "Out of Stock" warning (:141) shows a success style. Sits at `bottom-5`, over the mobile bottom bar (M-03). No action button. | **Refine** into the system Toast (states, actions, exit, placement above the bottom bar). |
| 4 | `hooks/useScrollReveal.ts` + `components/common/ScrollReveal.tsx` + `globals.css:80-92` | Fade-up 26 px over 650 ms when 12 % is visible. Used on 5 home sections. | ✅ | IntersectionObserver (good). `will-change` is left on permanently. Hides whole sections, including products, and causes a visible→hidden flash after hydration. | **Refine**: apply only to below-fold, non-critical blocks. Animate headers and stagger children, never hide product prices or CTAs. Drop the permanent `will-change`. |
| 5 | `hooks/useReducedMotion.ts` | Reactive media-query hook. | n/a | **0 callers.** | **Keep** and make it the single source, or use Motion's `useReducedMotion`. |
| 6 | `globals.css:102-114` | Global reduced-motion override. | ✅ | Good safety net. | **Keep.** |
| 7 | `globals.css:95-100` `.skeleton` | Shimmer gradient. | Global CSS | Animates `background-position`, which repaints. Unused. | **Keep → adopt** inside `ui/Skeleton`, and use a transform-based sheen or a static block under reduced motion. |
| 8 | `components/home/HeroBanner.tsx:76-81` | Autoplay of 3 product slides every 4.2 s. Image `src` swaps instantly. | ❌ | No pause or visible control on desktop beyond dots. Timer keeps running in a background tab. | **Refine**: pause on hover, focus and hidden tab; no autoplay under RM; cross-fade 250 ms; preload the next slide. |
| 9 | `HeroBanner.tsx:83-90,99` | Desktop background parallax driven by `scrollY` state. | ✅ | `setState` on every scroll event re-renders the hero. | **Refine** to a CSS scroll-driven animation (`animation-timeline: scroll()`) or Motion `useScroll` + `useTransform` (no React re-render). Optional. |
| 10 | `components/home/ReviewsSection.tsx:58-98` | Infinite auto-scroll marquee of reviews with a "centre card" highlight. | ✅ (:60) | Worst performer: layout read for every card plus `setCenterId` every frame, never paused off-screen. | **Refine**: CSS marquee (`globals.css:121-153` is already written and unused) or scroll-snap with buttons. Compute the centre with IntersectionObserver. Pause off-screen. |
| 11 | `components/home/SignatureProductSection.tsx:120-125` + `globals.css:164-188` | Three key-point cards "pulse" in sequence forever (border, shadow, translate). | Global CSS | Animates `box-shadow` and `border-color` (paint) forever. Draws the eye away from the CTA. | **Remove** the loop. Use a one-shot stagger on reveal. |
| 12 | `SignatureProductSection.tsx:145,152` + `globals.css:155-162` | Two rotating conic-gradient "border beams", one with `blur-lg`, infinite at 4 s. | Global CSS | A blurred, rotating large layer costs real GPU time and battery on mobile. | **Remove**, or play once on reveal. Optional creative item. |
| 13 | `components/shop/ProductCard.tsx:65,84,98-112,155` | Card lift −4 px, image zoom 1.05, icon buttons scale 1.1, ATC `active:scale-[0.98]`. | Global CSS | Hover lift is fine. `transition-all` everywhere (prefer explicit properties). Heart has no toggle feedback. Wishlist state is **not synced** across cards (reads once at :25-33, never listens to `wishlistUpdated`). | **Refine** using state tokens and a heart "pop". |
| 14 | `components/shop/ProductImageGallery.tsx:64,81,95-106` | Zoom button fades in on hover, image scales on hover, arrows. | Global CSS | Zoom button is `opacity-0 group-hover:opacity-100`, so it is **invisible on touch and keyboard focus**. Image change is an instant swap. | **Refine**: always visible on touch, `focus-visible` shows it, 200 ms cross-fade. |
| 15 | `components/shop/CartDrawer.tsx:23-34,70-74` | Backdrop `animate-fade-in`. Panel has `transition-transform` but no from/to state. Free-shipping bar `transition-all 500ms`. | Global CSS | Drawer **does not slide**: it mounts and unmounts instantly (`if (!isCartOpen) return null`). Bar animates `width` (layout). | **Refine**: Motion `AnimatePresence` slide-in, bar using `scaleX`. |
| 16 | `components/shop/QuickViewModal.tsx:112-117`, `SearchModal.tsx:48-53` | Backdrop fade, panel `animate-fade-up`. | Global CSS | No exit. Search shows **"No products found" while the product list is still loading** (:91 runs before the fetch at :19-26 resolves). Fetch errors only reach `console.error`. | **Refine** with loading, empty and error states. |
| 17 | `components/home/Header.tsx:83,201-205` | Sticky header gets blur and shadow on scroll, padding shrinks. | Global CSS | Padding change (`py-3.5→py-2.5`) can nudge layout. | **Refine**: animate shadow and background only. |
| 18 | `components/common/MobileBottomBar.tsx:59-104` | Icon `group-active:scale-90`, colour transitions. | Global CSS | Good tactile press. Wishlist badge is `bg-rose-500` (off-brand). | **Keep**, use brand tokens. |
| 19 | `components/common/FloatingLeaves.tsx`, `BotanicalBranch.tsx` | Decorative leaves and branch SVG. | — | **Not imported anywhere.** `animate-float-slow/gentle` classes do not exist. | **Remove**, or harvest the leaf paths as the seed of the illustration set. |
| 20 | `app/checkout/CheckoutClient.tsx:997-998,1456-1480` | "Checking account…" pulse plus spinner. Submit button shows spinner + "Placing your order…". | Global CSS | One label covers the whole flow: opening Razorpay, waiting in the modal, verifying the signature and saving the order. | **Refine** into explicit phases (§5-D). |
| 21 | `app/account/AccountClient.tsx:626,649-716` | Pulsing status dot, timeline bar `transition-all 500ms` width. | Global CSS | Pulse implies "live". Width animation. Stage logic overstates progress. | **Refine** (data-truthful tracker, §5-F). |
| 22 | `app/admin/dashboard/page.tsx:37-66,207` | Static fake sparkline. KPI value shows `"..."` while loading. | n/a | Values are **fabricated**. Load errors are swallowed (:121-122), so zeros appear as if real. | **Replace** with real data or remove (§5-H). |
| 23 | `components/admin/AdminShell.tsx:82,98-99` | Spinner, mobile sidebar `translate-x` slide 300 ms. | Global CSS | Fine. | **Keep.** |
| 24 | 12 files using `animate-in …` (e.g. `admin/orders/page.tsx:205`, `CheckoutClient.tsx:720`) | Intended enter animations. | — | **No-op** (plugin missing). | Replace with system classes or Motion. Do **not** add `tailwindcss-animate` as well as Motion. |
| 25 | `tailwind.config.ts:87-140` | 11 animations. Only `fade-in` (5 uses) and `fade-up` (2) are used. `marquee`, `float`, `pulse-glow`, `slide-in-right`, `spin-slow`, `spin-reverse`, `heart-spin`, `scroll-reveal`, `shimmer` have **0 uses**. | — | Dead config. | **Prune** and replace with token-based keyframes. |

---

## 3. Proposed motion design system

### 3.1 Tokens (one source: CSS variables in `globals.css` mirrored in `tailwind.config.ts` `transitionDuration` / `transitionTimingFunction`, and `src/lib/motion.ts` for Motion)

| Token | Value | Use |
|---|---|---|
| `--dur-instant` | 100 ms | Press feedback, colour/opacity on hover, checkbox tick |
| `--dur-fast` | 180 ms | Hover lift, icon swap, tooltip, chip select, count bounce |
| `--dur-base` | 280 ms | Drawer/modal/sheet enter, cross-fades, accordion, toast enter |
| `--dur-slow` | 450 ms | Section reveal, success checkmark draw, tracker stage fill |
| `--dur-celebrate` | 700-1200 ms (one-shot) | Order-placed parcel and confetti, used only after backend confirmation |
| `--ease-standard` | `cubic-bezier(0.2, 0, 0, 1)` | State changes on screen |
| `--ease-entrance` | `cubic-bezier(0.16, 1, 0.3, 1)` | Things arriving. This curve is already used in `globals.css:85`, so it is kept for continuity |
| `--ease-exit` | `cubic-bezier(0.4, 0, 1, 1)` | Things leaving. Exits run about 20 % faster than entrances |
| `spring.snappy` (Motion) | `{ type: "spring", stiffness: 500, damping: 30 }` | Badge count bounce, heart pop |
| `spring.gentle` (Motion) | `{ type: "spring", stiffness: 220, damping: 26 }` | Drawer, layout re-flow of cart rows |
| Stagger | 40 ms per item, max 6 items (≤ 240 ms total) | Grids and lists |
| Distance | 8 px (micro), 16 px (reveal), 100 % (drawers) | Never move more than 24 px for content reveals |

Rules: animate **only `transform` and `opacity`** (plus `clip-path` and SVG `stroke-dashoffset` for illustrations). No infinite loops except honest "work in progress" indicators. Nothing longer than 500 ms may block input. Hover effects apply only under `@media (hover: hover)`.

### 3.2 The 9 interaction states (apply to Button, IconButton, Chip, Input, Card-action, Toast, Status row)

| State | Visual spec | Motion | A11y / semantics |
|---|---|---|---|
| **Idle** | Brand token fill or outline. Primary = red `#B81D24` on white text. Secondary = charcoal outline. Min target 44 px. | — | Native `<button>` / `<a>` |
| **Hover** (pointer only) | Primary darkens to `#96141A`, shadow `card-hover`, icon nudges 2 px | `--dur-fast`, standard | `@media (hover:hover)` only |
| **Focus-visible** | 2 px gold `#C59B27` ring + 2 px cream offset on every interactive element | none (instant) | Never `outline:none` without a replacement |
| **Pressed** | `scale(0.97)`, shadow drops | `--dur-instant` | — |
| **Loading** (waiting for our server) | Label stays and a 16 px spinner replaces the icon. Width locked (no layout shift). | Spinner rotation only | `aria-busy="true"`, `disabled`. Live region announces "Adding…" |
| **Processing** (waiting on a third party: Razorpay, OpenAI, carrier) | Inline status row under the control with named phase text ("Waiting for payment confirmation…") and an indeterminate bar. **No percentage unless the provider supplies one.** | Indeterminate sheen 1.6 s loop | `role="status"`. Phase text changes announced politely |
| **Success** | Icon morphs to a check (SVG stroke draw), label "Added", tint shifts to success. Reverts after 1.5 s for repeatable actions. | Check draw `--dur-slow`, scale pop with `spring.snappy` | Announce outcome text, not "success" |
| **Warning** | Gold-tinted surface `#FBF7EA`, text `#9E7B1B` (not `#C59B27`, which fails small-text contrast on cream), alert-triangle icon | Fade in `--dur-base` | `role="status"` |
| **Error** | Red-tinted surface `#FDF2F2`, text `#96141A`, explicit **Retry** action, keeps user input | Single 6 px shake, 300 ms (disabled under RM) | `role="alert"`, focus moves to the message for blocking errors |
| **Disabled** | 50 % opacity, `cursor-not-allowed`, no hover. Reason shown nearby ("Out of stock") | — | `disabled` or `aria-disabled` + `aria-describedby` with the reason |

Status-colour tokens to add: `success` (use a deep leaf green aligned to the brand, e.g. `#2F6B3A`, and confirm with the client), `warning` = gold family, `error` = red family, `info` = charcoal. **Brand red must not double as "error"** on the storefront without an icon and text, because the primary CTA is also red.

### 3.3 Reduced-motion and low-power fallbacks

| Situation | Fallback |
|---|---|
| `prefers-reduced-motion: reduce` | Root `MotionConfig reducedMotion="user"`. Every transform animation becomes an opacity cross-fade ≤ 150 ms. No autoplay carousels, no parallax, no confetti, no fly-to-cart (badge count still updates and the toast still shows), no shake. Spinners stay (they are status, not decoration) but slow to 1.2 s. |
| Low-power / data saver (`navigator.connection.saveData`, `hardwareConcurrency <= 4`, `deviceMemory <= 4`) | Skip particle extras (sparkles, confetti), keep the core transition. Exposed via one `useMotionBudget()` hook. |
| Background tab / off-screen | Pause timers and loops on `visibilitychange` and IntersectionObserver. |
| JS not yet hydrated | All content is visible in SSR HTML. Reveal classes are applied only to below-fold blocks so nothing flashes. Never `opacity:0` in server markup for LCP, price, CTA or status. |

### 3.4 Which technology for what

| Layer | Use | Examples |
|---|---|---|
| **CSS / Tailwind** (default) | Hover, press, focus, colour, simple enter keyframes, skeletons, spinners, marquee | All 9 button states, card hover, skeleton, chip select |
| **Motion** (`motion` package, `motion/react`) | Enter **and exit** (`AnimatePresence`), layout re-flow (`layout`), shared element, number tweening, gesture (swipe), springs, scroll-linked values without re-renders | Cart drawer, toasts exit, cart row remove/undo, qty and total tween, gallery swipe, filter grid re-flow, tracker stage transitions, admin save bar |
| **Inline SVG + CSS** | Illustrations and their micro-animations (stroke draw, part bob, one-shot) | Empty states, tracking stages, success check, parcel |
| **WAAPI / existing rAF** | Keep only for `fly-to-cart.ts` (already self-contained). Port it to Motion later if the team wants a single API. | — |
| **Lottie** | **Not recommended.** No Lottie assets exist. The player adds about 60-250 kB and a second animation system. Reconsider only if the client supplies brand-approved `.lottie` files. | — |

**Recommendation: add exactly one library, `motion` (Framer Motion's successor), in Phase 2.** Reasons: (1) exit animations and list re-flow, which CSS cannot do cleanly in React (cart remove/undo, toasts, drawers); (2) `useReducedMotion` and `MotionConfig` give one global switch; (3) `LazyMotion` + `m` components keep the client cost small (roughly 5 kB up front, with `domAnimation` features about 15 kB loaded lazily; verify with `@next/bundle-analyzer`); (4) it works with React 19 / Next 15 client components. Server components stay motion-free: wrap only leaf client islands. Do **not** also add `tailwindcss-animate`, GSAP or Lottie. Remove the dead `animate-in` classes when Motion lands.

Suggested files (Phase 2): `src/lib/motion.ts` (tokens, variants, springs), `src/components/ui/{Button,IconButton,Toast,Skeleton,StatusRow,ProgressSteps,AnimatedNumber}.tsx`, `src/components/illustrations/*.tsx`, `src/hooks/useMotionBudget.ts`.

---

## 4. Illustration system spec

| Attribute | Spec |
|---|---|
| Style name | **"Workshop line"**: hand-crafted wood-workshop line art. Gently rounded, slightly irregular ends that echo the Caveat hand-lettering. Flat fills, no gradients, no 3-D, no faces or mascots (keeps it premium and avoids copying quick-commerce mascots). |
| Motifs | Neem leaf (5-7 leaflets), comb tooth rhythm (parallel strokes), bamboo node rings, wood-grain arcs, kraft parcel with twine, stencil "DB" mark taken from the approved wordmark (`public/brand/dr-beppys-wordmark.png`; vectorise it, do not trace the PNG at runtime). |
| Stroke | 2.5 px at a 160 px viewBox (scales to about 1.5 px at 96 px). `stroke-linecap: round`, `stroke-linejoin: round`, single stroke colour per illustration. |
| Palette (brand tokens only) | Line `#1E1916` charcoal. Base fill `#FAF8F4` / `#F4F0E7` cream. Accent 1 `#C59B27` gold (≤ 15 % of area). Accent 2 `#B81D24` red (**one focal element only**, e.g. the parcel seal). Wood `#C9A27A` (new token, confirm). Error states use red as the focal colour; success uses the green status token. |
| Sizes | `sm` 96 px (inline/drawer), `md` 160 px (page empty states), `lg` 240 px (order success, tracking hero). Square viewBox `0 0 160 160`. |
| Format | Hand-optimised **inline SVG React components** (`src/components/illustrations/EmptyCart.tsx` …) so parts can animate with CSS classes. Each ≤ 4 kB after SVGO. `currentColor` where useful. No raster, no external requests. |
| Animation | Optional, one-shot on mount (≤ 600 ms): stroke draw-in or a single part motion (leaf sways once, parcel lid closes). Idle loops are allowed only for in-progress states (AI generating, payment pending), ≤ 1 element, and paused under RM. |
| A11y | `aria-hidden="true"`. Meaning always comes from the adjacent heading and body text, never from the illustration alone. |
| Dark surfaces | Line `#FAF8F4` on charcoal variant (admin sidebar, hero). Provide a `tone="dark"` prop. |

### 4.1 Core set (11)

| # | Illustration | Scene concept | Where | Motion (one-shot) |
|---|---|---|---|---|
| 1 | Empty cart | Open kraft bag with one neem leaf resting inside | `CartClient.tsx:220-238`, `CartDrawer.tsx:84-95`, `CheckoutClient.tsx:787-801`, `AccountClient.tsx:811` | Leaf drifts in, 500 ms |
| 2 | No search results | Comb lying beside a magnifier over grain lines | `SearchModal.tsx:91-93`, `ShopClient.tsx:1187-1191` | Magnifier tilts once |
| 3 | Order placed | Twine-tied parcel with red wax-style "DB" seal | Order success (§5-E), tracking stage 1 | Seal stamps (scale 1.1→1) |
| 4 | Delivered | Parcel at a doorstep with a leaf sprig | Tracking stage 6, account Delivered | Door-mat line draws |
| 5 | Payment pending | Parcel with a small hourglass (gold) | COD/pending payment, "verifying payment" | Hourglass flips (loop only while pending, ≤ 1.6 s) |
| 6 | Payment failed | Parcel with a loose twine and red notch | Razorpay failure / recovery | Twine slips once |
| 7 | Offline | Leaf with a broken stem / unplugged bamboo node | Global offline banner, `error.tsx` | none |
| 8 | Empty wishlist | Empty comb-stand with a heart-shaped leaf | `WishlistClient.tsx:130`, account wishlist `AccountClient.tsx:1000` | Heart-leaf pops |
| 9 | Empty order history | Open ledger with a comb bookmark | `AccountClient.tsx:525` | Page turn (opacity) |
| 10 | AI generation | Comb on a photo easel with gold sparkle strokes | `ProductAiStudioPanel.tsx` generating / empty | Sparkle strokes twinkle **only while a job is in flight** |
| 11 | Product unavailable | Comb behind a softly drawn "sold out" ribbon | PDP / card out of stock (`ProductCard.tsx:146-152`) | none |

### 4.2 Tracking-stage set (6) (one composition family, same parcel character progressing)

| Stage | Illustration | Current-stage emphasis |
|---|---|---|
| 1 Placed | Parcel with seal (shares #3) | Red seal |
| 2 Confirmed | Parcel + gold check tag | Tag swings once |
| 3 Processing / Packing | Open box, comb going in, twine | Comb slides in |
| 4 Shipped | Parcel on a cart / bamboo crate | Wheels roll 1 turn |
| 5 Out for delivery | Parcel in a hand-drawn delivery bag on a bicycle | Bicycle nudges forward 8 px |
| 6 Delivered | Doorstep (shares #4) | Sprig sways |

Also needed (not in the requested list): **Cancelled** (parcel with a dotted outline) and **Something went wrong** (generic for `error.tsx`).

---

## 5. Page-by-page motion inventory

Priority: **Essential** = Essential for launch · **High-value** = High-value enhancement · **Optional** = Optional creative enhancement. Complexity: S ≤ 0.5 d, M 0.5-2 d, L > 2 d. All durations use §3.1 tokens. "RM" = reduced-motion fallback.

### A. Homepage (`src/app/page.tsx`, `src/components/home/*`)

| Page/component | Trigger | Animation concept | Purpose | Duration | Mobile behaviour | Accessibility / reduced-motion | Performance considerations | Complexity | Priority |
|---|---|---|---|---|---|---|---|---|---|
| HeroBanner product card (`HeroBanner.tsx:201-210,248-256`) | Load, slide change | Reserve the frame with a cream skeleton and a blur placeholder. Cross-fade slides; preload the next image | Remove the blank frame (M-06); calm premium feel | 280 ms fade | Swipe kept (:236-245); arrows → 44 px | RM: no autoplay, instant swap; image visible in SSR | Serve optimised/responsive images (`unoptimized:true` today); no React state per frame | M | Essential |
| Hero autoplay (`:76-81`) | Timer 4.2 s | Pause on hover, focus and hidden tab; visible pause/play; progress dots fill linearly | WCAG 2.2.2 compliance; user control | dot fill = interval | Pause on touch-hold | RM: autoplay off | Clear the timer on `visibilitychange` | S | Essential |
| Hero entrance | First paint | Headline/sub/CTA stagger fade-up 16 px (CSS only, `animation-delay`); the image itself is never hidden | Brand moment without hurting LCP | 450 ms + 40 ms stagger | Same, shorter distance | RM: none | CSS keyframes, no JS gate; text is not the LCP element | S | High-value |
| Hero parallax (`:83-99`) | Scroll | Replace state-driven parallax with CSS `animation-timeline: scroll()` (progressive) | Depth | scroll-linked | Disabled < 1024 px | RM: off | Zero re-renders | S | Optional |
| IntroOfferStrip (`IntroOfferStrip.tsx`) | Hover/focus, in-view | Chip hover lift and arrow nudge; one-shot gold sheen across the "Introductory Offers" pill on first view | Draw the eye to offers truthfully (no countdowns unless a real end date exists) | 180 ms; sheen 700 ms once | Horizontal scroll with snap + edge fade hint | RM: no sheen | No infinite marquee | S | High-value |
| FeaturedProducts grid (`FeaturedProducts.tsx:17-46`) | In view | Reveal **section header only**; cards stagger opacity+8 px but stay visible in SSR | Product reveal without hiding prices | 280 ms, 40 ms stagger ≤ 6 | 2-col, stagger 2 at a time | RM: no stagger | Remove section-level `ScrollReveal` around products | S | Essential |
| ShopByCategory (`ShopByCategory.tsx:37-99`) | Hover/tap | Card lift −4 px plus a category line-icon micro-motion (leaf sway, comb tilt) | Category nav feels tactile | 180 ms | Horizontal snap carousel, press scale 0.97 | Focus ring; RM: colour only | Transform only, no `transition-all` | S | High-value |
| Section transitions (all home sections) | In view | Consistent "Workshop line" divider: a thin gold grain line that draws left→right above each section title | Scroll storytelling with one motif | 450 ms once | Same | RM: static line | SVG `stroke-dashoffset` | S | Optional |
| SignatureProductSection (`:120-125,145-152`) | Load (infinite) | **Replace** infinite key-point pulse and rotating blurred border beams with a one-shot reveal (key points tick in, border draws once) | Reduce distraction and battery drain | 450 ms once | Same | RM: static | Removes 2 infinite GPU layers | S | Essential |
| ReviewsSection (`:58-98`) | Auto | Replace the rAF + setState loop with the CSS marquee (`globals.css:121-153`) or a snap carousel with buttons; centre highlight via IntersectionObserver | Social proof without jank | 40 s loop / 280 ms snap | Snap carousel (no auto-scroll) on touch | Pause control; RM: static list | No per-frame layout or React work; pause off-screen | M | Essential |
| Header (`Header.tsx:201-205`) | Scroll | Animate background/shadow only; no padding change | Avoid layout nudge | 180 ms | Same | — | — | S | High-value |
| AnimatedCursor (`layout.tsx:125`) | Mouse move | **Remove** | Performance, focus on content | — | n/a | — | Removes permanent rAF + canvas | S | Essential |

### B. Product discovery (`ProductCard`, `ProductDetailClient`, `ProductImageGallery`, `QuickViewModal`, `SearchModal`, `ShopClient`)

| Page/component | Trigger | Animation concept | Purpose | Duration | Mobile behaviour | Accessibility / reduced-motion | Performance considerations | Complexity | Priority |
|---|---|---|---|---|---|---|---|---|---|
| ProductCard hover/tap (`ProductCard.tsx:65,84`) | Hover / press | Lift −4 px + shadow; image 1.04 zoom; on touch, press scale 0.98 only | Affordance | 180 ms / 100 ms | No hover effects; press only | Whole card link focusable with ring; RM: shadow only | Explicit `transition-[transform,box-shadow]` | S | Essential |
| Card secondary image | Hover (pointer) | Cross-fade to the `-detail.jpg` image where one exists | Richer discovery | 280 ms | Off | RM: off | Lazy-load second image on hover intent | S | Optional |
| Wishlist heart (`ProductCard.tsx:98-112`, `ProductDetailClient.tsx:57-80`, `QuickViewModal.tsx:61-84`) | Tap | Heart fill + spring pop (1→1.25→1) + 3 tiny leaf particles; un-wishlist = fade fill only. **Extract one `useWishlist` hook** (logic is triplicated and cards are not synced) | Instant, consistent feedback | 180 ms spring | Same; haptic `navigator.vibrate(10)` optional | `aria-pressed`; announce "Saved to wishlist"; RM: fill only | Transform only | S | Essential |
| Quick-add button (`ProductCard.tsx:153-171`) | Tap | Idle → pressed → (local) success morph: bag icon → check draw, label "Added (n)", 1.5 s, then back to "Add more" | Visibility of status | 100 / 450 ms | Same | Live region; RM: instant label swap | No layout shift (fixed width) | S | Essential |
| Out-of-stock state (`ProductCard.tsx:146-152`) | Render | Disabled state per §3.2 + "Product unavailable" mini illustration on PDP | Honest availability | — | Same | `aria-disabled` + reason | — | S | Essential |
| Gallery (`ProductImageGallery.tsx:73-110`) | Thumb tap / arrow / swipe | 200 ms cross-fade (or Motion slide with drag on mobile); thumbnail active ring slides (`layoutId`) | Spatial continuity | 200-280 ms | Swipe with momentum, dots | Zoom button always visible on touch and `focus-visible` (:64 is hover-only today); RM: fade | Preload adjacent image | M | High-value |
| Lightbox open | Tap image | Shared-element zoom from the image rect to fullscreen | Premium feel | 280 ms | Fullscreen sheet, pinch | Focus trap, Esc; RM: fade | Motion `layoutId` | M | Optional |
| PDP sticky ATC (mobile) | Main ATC scrolls out | Bottom bar slides up above the nav with price + ATC (M-02) | Keep the primary action reachable | 280 ms | Mobile only; respects safe-area | RM: appear without slide | IntersectionObserver, no scroll handler | M | Essential |
| SearchModal suggestions (`SearchModal.tsx:19-26,91-133`) | Open / type | **Loading skeleton rows** until fetch resolves (today "No products found" flashes first). Results stagger in 30 ms; highlight matched text; no-results illustration + category chips | Truthful status, faster scanning | 180 ms | Full-screen sheet | `aria-live` result count; RM: no stagger | Debounce 150 ms; cache products | S | Essential |
| Search error | Fetch fails | Error state with Retry (today `console.error` only) | Recoverability | — | Same | `role="alert"` | — | S | Essential |
| Shop filter/sort (`ShopClient.tsx:72,970,1187`) | Filter change | Grid re-flow with Motion `layout` (cards slide to new positions, removed ones fade); result count ticks; mobile filter sheet slides from the bottom | Continuity, so users see what changed | 280 ms | Bottom sheet, sticky "Show n results" | RM: instant re-render | `layout` only on ≤ 24 cards; else fade | M | High-value |
| Skeletons (Shop, PDP, Category) | Route load | `loading.tsx` per segment using `ui/Skeleton` matching final layout | No blank waits (no `loading.tsx` exists) | sheen 1.6 s | Same | `aria-busy`; RM: static blocks | Match dimensions so there is no CLS | S | Essential |
| Shop/Category hero autoplay (`ShopClient.tsx:475-483`, `CategoriesClient.tsx:152-160`) | Timer 3.5 s | Same controls as the home hero (pause, RM, hidden tab) | WCAG 2.2.2 | — | — | RM: off | — | S | Essential |

### C. Add-to-cart (`CartContext.tsx:129-183`, `fly-to-cart.ts`, `Toast.tsx`, `Header.tsx:452-466`)

| Page/component | Trigger | Animation concept | Purpose | Duration | Mobile behaviour | Accessibility / reduced-motion | Performance considerations | Complexity | Priority |
|---|---|---|---|---|---|---|---|---|---|
| Fly-to-cart (`fly-to-cart.ts`) | ATC success | Keep the arc. Show the real qty (`+n`); fire **after** the add is accepted (today it fires before `setCart`, and also when nothing changes, e.g. future stock caps); fewer sparkles on low-power devices | Spatial link to the cart | 720 ms | Targets the header cart (no `#mobile-cart-btn` exists); consider targeting the bottom bar if a cart tab is added | Already skipped under RM ✅; the toast carries the info | Self-cleaning DOM; cap sparkles to 6 | S | High-value |
| Cart badge count (`Header.tsx:460-464`) | Count change | Number rolls (old up/out, new in) + spring scale on the **badge**, not the whole button | Visible confirmation of state | 180 ms spring | Same | Badge in an `aria-live="polite"` label "Cart, 3 items"; RM: instant number | Transform only | S | Essential |
| Contextual confirmation toast (`Toast.tsx`) | ATC success | Thumbnail + name + variant + **qty added + cart total items** + **View cart** button (opens drawer) + Undo (removes that line delta); placed **above the mobile bottom bar** | Zepto-level clarity, own style | enter 280 ms, exit 200 ms, auto 4 s (pause on hover/focus) | Full-width above bottom nav + safe-area | `role="status"`; buttons focusable; RM: fade | Motion `AnimatePresence` | M | Essential |
| Out-of-stock / qty-cap feedback (`CartContext.tsx:140-143`) | ATC blocked | **Warning** toast style (today it shows a success check) + disabled button reason | Honest status | 280 ms | Same | `role="status"` | — | S | Essential |
| Cart API failure + retry | (future) server cart write fails | Error toast "Couldn't add, Retry"; button returns to idle, no fly animation | Recoverability | 280 ms | Same | `role="alert"` | **Blocked:** cart is localStorage-only today (`CartContext.tsx:97-110`), so there is no API to fail. Design the state now; wire it in Phase 3 if a server cart is added | S (UI) | High-value |
| ATC button states (PDP `ProductDetailClient.tsx:215-232`, QuickView) | Tap | Same 9-state component as the card; on PDP show "Added ✓" then "Add more" | Consistency | 100/450 ms | Sticky bar shares state | Live region | Fixed width | S | Essential |

### D. Cart & checkout (`CartClient.tsx`, `CartDrawer.tsx`, `CheckoutClient.tsx`)

| Page/component | Trigger | Animation concept | Purpose | Duration | Mobile behaviour | Accessibility / reduced-motion | Performance considerations | Complexity | Priority |
|---|---|---|---|---|---|---|---|---|---|
| Cart drawer (`CartDrawer.tsx:23-34`) | Open/close | Slide from right (mobile: bottom sheet) + backdrop fade; exit animated | Spatial model | 280 / 200 ms | Bottom sheet, drag-to-close | Focus trap, Esc, return focus; RM: fade | `AnimatePresence` | S | Essential |
| Qty stepper (`CartClient.tsx:314-334,423-434`, `CartDrawer.tsx:140-160`) | +/− | Number roll (up for +, down for −); line total and order total tween to the **exact** new value; disable "+" at stock max with a reason | Feedback on change | 180 ms | 44 px targets | `aria-live` on totals; RM: instant | Tween ≤ 300 ms, final value rendered as text | S | Essential |
| Animated totals | Subtotal/delivery/discount change | `AnimatedNumber`: tween ≤ 300 ms, always ends on the server-truth value, skipped under RM and when the diff is tiny | Draw attention to changed money | ≤ 300 ms | Same | Screen readers read only the final value | — | S | High-value |
| Remove with undo (`CartClient.tsx:349`, `CartDrawer.tsx:126-131`) | Remove tap | Row collapses (height via Motion `layout`) + toast "Removed · Undo" (5 s). Safe because the cart is client-side; restore the exact line (variant + qty) | Prevent accidental loss | 280 ms | Swipe-to-remove optional | Undo keyboard reachable; RM: instant | `layout` on ≤ 20 rows | M | Essential |
| Free-shipping progress (`CartDrawer.tsx:58-74`) | Subtotal change | Bar fills via `scaleX`; unlock moment = gold check + one-shot sheen | Motivation | 450 ms | Same | Text states the remaining amount; RM: no sheen | `scaleX`, not `width` | S | High-value (shipping tiers are unconfirmed defaults, see FEATURE_AUDIT #8, so hide until confirmed) |
| Empty cart (`CartClient.tsx:220-238`, `CartDrawer.tsx:84-95`, `CheckoutClient.tsx:787-801`) | Cart empty | Empty-cart illustration (#1) + CTA + 4 real products | Delight + recovery | 500 ms one-shot | Same | Illustration `aria-hidden` | Inline SVG ≤ 4 kB | S | Essential |
| Checkout progress indicator (`CheckoutClient.tsx:842-880`) | Section completion | `ProgressSteps`: Contact → Address → Payment → Review; completed steps tick only when **validated** | Orientation | 280 ms | Compact top bar, sticky | `aria-current="step"`; RM: no slide | — | M | Essential |
| Address selection feedback | Select/validate | Selected card ring + check; inline validation on blur with error shake (once) | Confirmation | 180 ms | Full-width cards | Errors tied with `aria-describedby`; RM: no shake | — | S | Essential |
| Payment processing (`CheckoutClient.tsx:597-675,1456-1462`) | Pay tap | Phase-labelled `StatusRow`: (1) "Preparing secure payment…" → (2) "Complete payment in the Razorpay window" → (3) "Payment received, confirming your order…" (after `handler`, before `/api/orders` resolves) → success route. Lock the page and warn on `beforeunload` during phase 3 | Visibility of status; no double payments | indeterminate | Full-screen overlay on mobile in phase 3 | `role="status"` phase text; RM: no sheen | No fake percentages | M | Essential |
| Payment failure / dismiss / confirm failure | Razorpay reject / `/api/orders` fails after capture | Payment-failed illustration (#6) + exact message + Retry. **If the server call fails after Razorpay's `handler` fired, do not say "Failed to place order. Please try again."** (today `:670-672`). Show "We received a payment response and are confirming it. Do not pay again", then poll order status / show support contact | Never fake success, never invite a double charge | 280 ms | Same | `role="alert"` | Needs a status endpoint (see §6) | M | Essential |
| Place-order button (`:1453-1480`) | All | 9-state component; disabled reason when the form is invalid | Consistency | — | Sticky bottom on mobile | `aria-busy` | — | S | Essential |

### E. Order success (`CheckoutClient.tsx:679-785`, future `/order/[id]`)

| Page/component | Trigger | Animation concept | Purpose | Duration | Mobile behaviour | Accessibility / reduced-motion | Performance considerations | Complexity | Priority |
|---|---|---|---|---|---|---|---|---|---|
| Success gate | `POST /api/orders` returns `success` with an order | Celebration renders **only** from the returned order object (already true at `:646-668`); in future, render from `/order/[id]` fetched server-side | Integrity | — | — | — | — | S | Essential |
| Stepper on success (`:682-718`) | Render | **Fix the copy:** "Payment: Completed" only if `paymentStatus === "Paid"` (COD shows "Pay on delivery"); "Delivery: Process Complete" → "Delivery: Pending". Better: replace with the real tracker (F) at stage 1 | Stop false progress | — | — | — | — | S | Essential |
| Checkmark + parcel | Mount | Check stroke draws (450 ms), then the parcel seal stamps (#3, spring) | Emotional confirmation | ≈ 900 ms total | Same, smaller illustration | RM: static check + parcel | Inline SVG only | S | Essential |
| Subtle confetti | Mount, once per order id | ≤ 24 CSS-animated leaf/gold flecks falling 600 ms from the illustration, not full-screen; never re-fires on refresh | Delight | 600-1000 ms | ≤ 12 particles | RM and low-power: none | CSS transforms; DOM removed after | S | High-value |
| Order number reveal | Mount | Order id fades in mono with a copy-to-clipboard button + "Copied" success state | Utility | 280 ms | Large tap target | Copy result announced | — | S | Essential |
| Delivery estimate | Mount | Show **only** if a verified estimate exists (none today). Otherwise "We'll email/SMS you when it ships" (only if those messages actually exist; today there is no order email) | Honest expectations | — | — | — | — | S | Essential (as a rule) |
| Track-order CTA | Mount | Primary "Track order" → `/order/[id]`; secondary "Continue shopping" (only CTA today, `:775-782`) | Next step | — | Full-width | — | **Blocked** on the `/order/[id]` route (Phase 3) | S | Essential |

### F. Order tracking (`AccountClient.tsx:600-720`, future `/order/[id]`)

| Page/component | Trigger | Animation concept | Purpose | Duration | Mobile behaviour | Accessibility / reduced-motion | Performance considerations | Complexity | Priority |
|---|---|---|---|---|---|---|---|---|---|
| Truthful tracker **now** (pre-Phase 3) | Render | Replace the 4-step guess with stages backed by data: **Placed** (`createdAt`) → **Processing** → **Shipped** → **Delivered**; Cancelled = its own state, not 33 %. Remove "Packed" auto-tick, the pulsing dot on terminal states, and "Track live shipments" copy | Stop invented progress | 450 ms fill | Vertical list on mobile | `aria-current="step"`; RM: no fill animation | `scaleX`/`scaleY` fill | S | Essential |
| 6-stage tracker (Placed, Confirmed, Packing, Shipped, Out for delivery, Delivered) | Status data | Each stage = §4.2 illustration; current stage enlarged with its one-shot motion; completed stages muted with check; future stages outlined | Rich, brand-specific tracking | 450 ms | Vertical timeline, current stage expanded | Text label + timestamp per stage; RM: static | Illustrations lazy per stage | L | High-value (**blocked** on statuses + history, §6) |
| Timestamps | Status history | Show a time only where `order_status_history` has a row; otherwise show nothing (no placeholder dates) | Integrity | — | — | `<time datetime>` | — | S | Essential (as a rule) |
| Refresh / loading | Open order, pull-to-refresh, "Refresh" button | Skeleton for first load; refresh shows an inline spinner + "Updated just now" using the **fetch time**; error row with Retry | Visibility of status | 280 ms | Pull-to-refresh optional | `aria-live` on "Updated" | No polling loops; manual or ≥ 60 s with `visibilitychange` pause | S | Essential |
| Status change since last visit | Stage advanced | Previous → new stage fill animates once (stored last-seen stage in localStorage) | Noticeable progress | 450 ms | Same | RM: none | — | S | Optional |

### G. AI Product Image Studio (`components/admin/ProductAiStudioPanel.tsx`)

| Page/component | Trigger | Animation concept | Purpose | Duration | Mobile behaviour | Accessibility / reduced-motion | Performance considerations | Complexity | Priority |
|---|---|---|---|---|---|---|---|---|---|
| Generate (`:134-180,408-421`) | Generate tap | `StatusRow` with honest phases only: "Uploading source…" (if applicable) → "Generating with OpenAI, this can take up to a minute" with elapsed-time counter (real clock, not %) + Cancel (when async exists) → result. AI-generation illustration (#10) in the result slot | Trust during a 60 s wait | indeterminate | Same | `role="status"`; RM: no sparkle loop | No fake percentages (no progress events exist) | S | Essential |
| Network failure (`:149-180`) | fetch throws | Today there is `try/finally` without `catch`, so a network error shows **no message**. Add an error state + Retry | Recoverability | 280 ms | — | `role="alert"` | — | S | Essential |
| Before/after compare (`:455-475`) | Result ready | Labelled "Original" / "AI draft" panels; optional drag-slider compare (`clip-path` on the overlay) | Judge quality accurately | 280 ms reveal | Stacked; slider full-width | Slider is a keyboard range input | `clip-path` + transform only | M | High-value |
| Approve / Use as main / Add to gallery (`:183-207,481-499`) | Tap | Button loading state (today none, so a double-click can double-approve); success = thumbnail flies into the product gallery strip + "Approved, Save Product to publish" | Clear outcome and next step | 280 / 450 ms | — | Live region | Disable while in flight | S | Essential |
| Reject / Delete (`:209-221,500-525`) | Tap | Reject: card dims + "Rejected" chip with Undo; Delete: confirm then collapse. Today neither checks the response or gives feedback | Honest status | 280 ms | — | Confirm dialog for delete | — | S | Essential |
| Job status chips (`:441-452`) | Status change | Chip colour cross-fade; "generating" chip uses an indeterminate dot (only while truly generating) | Scannable status | 180 ms | — | Text label always | — | S | High-value |

### H. Admin (`AdminShell.tsx`, `admin/dashboard/page.tsx`, `admin/orders/page.tsx`, product/upload pages, `NotificationsWorkspace.tsx`)

| Page/component | Trigger | Animation concept | Purpose | Duration | Mobile behaviour | Accessibility / reduced-motion | Performance considerations | Complexity | Priority |
|---|---|---|---|---|---|---|---|---|---|
| Dashboard chart (`dashboard/page.tsx:37-66,222-230`) | Render | **Remove the fake sparkline and the "Live Data" label now**; replace with real daily revenue/orders from `/api/orders` (or an honest "Not enough data yet" empty state). Chart line draws once | Integrity | 450 ms draw | Horizontal scroll ≥ 360 px | Data table fallback; RM: static | SVG, no chart library needed | M | Essential |
| KPI cards (`:150-213`) | Data loaded | Skeleton (not `"..."`); `AnimatedNumber` count-up ≤ 600 ms that **ends exactly on the API value**, skips if RM or tab hidden; trend arrow only when a real comparison period exists (today `ArrowUpRight` is hard-coded) | Liveliness without misrepresentation | ≤ 600 ms | 2-col grid | Final value in the DOM text for screen readers | — | S | Essential |
| Dashboard load error (`:121-122`) | fetch fails | Error card with Retry instead of silent zeros | Integrity | — | — | `role="alert"` | — | S | Essential |
| Save confirmations (33 × `alert()` in admin) | Save | Shared `SaveBar` (sticky, shows "Unsaved changes", Saving…, Saved ✓ with time, Error + Retry) + system Toast; adopt the `NotificationsWorkspace` toast pattern | Consistent feedback | 280 ms | Sticky bottom | `role="status"` / `alert` | — | M | Essential |
| Publish feedback (product/blog status) | Publish | Status pill morphs Draft → Published with check; "View on site" link appears | Confidence | 280 ms | — | Live region | — | S | High-value |
| Upload progress (8 pages call the upload API) | File chosen | Thumbnail preview immediately; **real** byte progress requires `XMLHttpRequest.upload.onprogress` (fetch has no upload progress), otherwise indeterminate "Uploading…"; success tick / error + Retry | Visibility of status | indeterminate / real % | Same | `aria-valuenow` only when real | — | M | High-value |
| Order status transition (`admin/orders/page.tsx:75-105`) | Status change | Optimistic pill cross-fade + toast (exists, `:205`, but its `animate-in` is a no-op); errors via toast not `alert()`; confirm side effects (today "Delivered" silently sets payment to Paid, `:85`) | Clarity, fewer mistakes | 180 ms | — | Live region | — | S | Essential |
| Notification config feedback (`NotificationsWorkspace.tsx:85-136`) | Save/toggle | Keep the typed toast; add per-toggle saving spinner and "Saved" tick | Consistency | 180 ms | — | — | — | S | High-value |
| Skeletons & empty/error illustrations (all admin lists) | Load / empty / fail | `ui/Skeleton` rows; dark-tone illustrations (#2, #9, offline) for empty and error | Polish, orientation | — | Tablet-usable | `aria-busy` | — | M | High-value |
| Sidebar (`AdminShell.tsx:98-99`) | Open | Keep the 300 ms slide; add focus trap on mobile | — | 300 ms | Drawer | Esc closes | — | S | Optional |

---

## 6. Backend dependencies & integrity rules

### 6.1 Integrity rules (non-negotiable)
1. **Celebrations and success states render only from a backend-confirmed response** (order object, approve response, save response). Never optimistic for money, orders or publishing.
2. **No fabricated progress**: no percentages, stage advances, ETAs, timestamps or "live" indicators unless the value comes from stored data or a provider event.
3. **Animated numbers land on the true value**, show the true value immediately under reduced motion or when the tab is hidden, are ≤ 600 ms, and screen readers get only the final value.
4. **Status copy matches the data model** (e.g. COD = "Payment pending", not "Completed").
5. **Decorative motion never hides essential information** (price, CTA, status, errors) and never delays it beyond 300 ms.
6. **Errors always offer a next step** (Retry, contact, or what to do), and payment errors after capture must never invite a second payment.

### 6.2 Data each experience needs

| Experience | Needs | Exists today | Gap / dependency | Interim (launch) behaviour |
|---|---|---|---|---|
| 6-stage tracking (F) | Statuses Placed, Confirmed, Packing, Shipped, Out for delivery, Delivered, Cancelled | `Order.status: "Processing" \| "Shipped" \| "Delivered" \| "Cancelled"` (`types/index.ts:107`); free-text `order_status` VARCHAR (`orders-store.ts:112`) | Enumerated lifecycle + transition rules (Roadmap Phase 3) | 4 truthful stages (Placed, Processing, Shipped, Delivered) + Cancelled |
| Stage timestamps | `order_status_history(order_id, status, changed_at, actor, note)` | Only `createdAt` / `date` (`types/index.ts:97-98`); updates overwrite the status (`orders-store.ts:201-235,350-363`) | History table (Phase 3) | Show the "Placed" time only |
| Delivery estimate / ETA | Carrier/AWB, pincode SLA or admin-entered dispatch date | **None** (no tracking/carrier fields; no ETA in code) | Shipping integration or admin field | Show no ETA |
| Out-for-delivery | Carrier webhook or manual admin status | None | Carrier integration | Stage not shown |
| `/order/[id]` confirmation & tracking | Route with signed token or owner check | None; success is component state (`CheckoutClient.tsx:177`); account matches orders by phone/email (S-10) | Phase 3 | In-page success + "View in My Account" link |
| Payment "confirming" recovery | Endpoint to query order/payment status by Razorpay order id; webhook creates the order | Webhook + verification exist (FEATURE_AUDIT #9); no client status endpoint | Phase 3 | Message: "Do not pay again" + support contact |
| Cart API error + retry (C) | Server cart / stock check on add | Cart is localStorage-only (`CartContext.tsx:97-110`); stock check is client-side from the product snapshot (`:136-143`) | Optional server cart (Phase 3) | Warning toast for out-of-stock; no network error state is possible |
| Qty cap at stock | Live stock per product | `product.stock` snapshot only | Server revalidation at cart/checkout | Cap at snapshot stock; server re-checks at order |
| AI generation progress (G) | Async job + status polling (or SSE) | Synchronous ~60 s request; statuses `pending/generating/generated/approved/rejected/failed` exist (`types/index.ts:179-185`) | Async job endpoint (Phase 4) | Indeterminate + elapsed time; no cancel |
| Upload progress (H) | XHR upload or chunked upload | `fetch` uploads | Client change only | Indeterminate |
| Dashboard trends / chart | Time-series aggregates (orders/revenue per day), comparison period | `ordData.stats.totalRevenue` only (`dashboard/page.tsx:111-113`) | Small aggregate endpoint | Remove the chart and trend arrows |
| Order email / SMS promise on success | Transactional email | None (FEATURE_AUDIT "Email") | Phase 3 | Don't promise it |
| Wishlist feedback across devices | Server wishlist | localStorage | Optional | Sync across tabs via the `storage` event (one hook) |

---

## 7. Recommended implementation sequence

Mapped to `IMPLEMENTATION_ROADMAP.md`. Phase 1 fixes are copy and data corrections and need no motion system.

| Phase | Motion / creative work | Depends on |
|---|---|---|
| **1 (now, low effort)** | Remove the fake dashboard sparkline, "Live Data" label and hard-coded up-arrows; fix success-stepper copy (COD); fix the account tracker (no "Packed" auto-tick, Cancelled state, no pulse on terminal states, remove "Track live shipments"); remove `AnimatedCursor` from `layout.tsx`; replace the Reviews rAF loop; stop the infinite Signature loops; add a pause/RM guard to the 3 autoplay carousels; AI panel `catch` + button in-flight states | — |
| **2 (design system)** | Install `motion`; tokens (§3.1) in CSS, Tailwind and `lib/motion.ts`; `MotionConfig reducedMotion="user"`; `ui/` Button (9 states), Toast (actions, exit, placement), Skeleton, StatusRow, ProgressSteps, AnimatedNumber; `loading.tsx` / `error.tsx` / `not-found.tsx`; illustration set (11 core + Cancelled + Error) as inline SVG components; card/heart/ATC/badge micro-interactions; cart drawer, remove + undo, qty/total tweens; checkout phase-labelled payment states and the post-capture recovery message; search loading/empty/error; PDP sticky ATC; hero placeholder + cross-fade; prune dead keyframes and `animate-in` classes | Phase 1; client approval of the illustration style and success colour |
| **3 (commerce)** | `/order/[id]` success page (check + parcel + confetti once + order number + Track CTA); status history → 6-stage tracker illustrations + timestamps; payment status endpoint → "confirming" recovery screen; optional server cart → cart API error/retry; admin order-status transitions + SaveBar replacing `alert()`; real dashboard aggregates → KPI count-up + chart draw | Phase 3 order lifecycle, history table |
| **4 (AI)** | Async job polling → phased StatusRow with elapsed time + cancel; before/after slider; approve fly-to-gallery; reject undo | Phase 4 async jobs |
| **Admin (alongside 2-4)** | Skeletons, dark-tone empty/error illustrations, XHR upload progress, publish feedback, notification toggles | Phase 2 primitives |
| **6 (QA)** | Playwright: reduced-motion project (`reducedMotion: 'reduce'`), visual snapshots of each state; Lighthouse CLS/TBT budgets; axe | All |

### 7.1 Creative acceptance checklist (measurable)

The owner's 10 questions were provided only in summary, so they are reconstructed here from the stated requirements and made testable.

| # | Question | Measurable check |
|---|---|---|
| 1 | Does every important interaction show its state? | For ATC, wishlist, qty, remove, apply coupon, place order, pay, save, publish, upload, generate, approve: each has idle/hover/pressed/loading/success/error (+ disabled where applicable) implemented with the shared `ui/` components. Checklist reviewed with a Storybook or screenshot matrix: 100 % coverage. |
| 2 | Is every success backed by the server? | Code review: every success/celebration renders from a response object; Playwright with a mocked 500 on `/api/orders` shows an error, never success. |
| 3 | Is any progress, ETA, percentage or timestamp invented? | grep finds no hard-coded chart data, `%` progress without a source, or ETA strings; the tracker test with each `status` value shows only the matching stages; 0 "live" labels without a data source. |
| 4 | Is motion consistent? | 100 % of durations/easings come from tokens (grep: no raw `duration-[0-9]` / `cubic-bezier` outside the token files); exits ≤ entrances. |
| 5 | Is reduced motion respected? | Playwright with `reducedMotion: 'reduce'`: no element has a running `transform` animation > 150 ms; no autoplay; no fly-to-cart/confetti; all content visible. |
| 6 | Does motion ever hide essential info? | With JS disabled and on first SSR paint: price, CTA, product image frame, status and errors are visible (no `opacity:0` on them). Hero LCP image is present in the HTML. |
| 7 | Does it stay fast on low-end mobile? | Lighthouse mobile (Moto G Power profile): CLS ≤ 0.05, TBT ≤ 200 ms, no long tasks from animation; Performance panel shows **0 persistent rAF loops** on idle pages; no animated `width/height/top/left/box-shadow` loops. |
| 8 | Does it feel distinctly Dr Beppy's? | All illustrations use only the §4 palette and stroke spec (design review sign-off); motifs (neem leaf, comb, bamboo, parcel seal) appear in ≥ 6 of the 11 illustrations; no third-party mascots or brand-identical patterns. |
| 9 | Is it accessible? | axe: 0 serious issues; every interactive element has a visible `focus-visible` ring; status changes announced (live-region test); carousels have pause controls (WCAG 2.2.2); touch targets ≥ 44 px for all controls in §5. |
| 10 | Is it light and maintainable? | Exactly one animation library (`motion`) in `package.json`; illustrations ≤ 4 kB each (SVGO); motion JS added to the first-load bundle ≤ 10 kB gz (analyzer); dead keyframes and `animate-in` classes removed. |

## Premium motion pass (2026-12-03)
Pure CSS (`src/app/globals.css`, "Premium motion layer"); no JavaScript touches server-rendered HTML.

- **Hero:** copy rises in sequence (`.hero-seq`), the photo drifts slowly (`.hero-kenburns`), and the spotlight card arrives, then floats (`.hero-float`).
- **Scroll reveals:** `data-reveal` and `data-reveal-stagger` use scroll-driven animations (`animation-timeline: view()`). Content is never hidden by script, and browsers without support show the page as is. Any `overflow-hidden` box that contains them is switched to `overflow: clip`, because a hidden-overflow box would become the "scroller" and nothing would animate.
- **Parallax:** `data-parallax` on the Brand Promise and Community banner backgrounds.
- **Product cards:** slow zoom plus a light sheen on hover (`.card-media`).
- **Buttons:** primary and dark buttons get a light sweep (`.btn-shine`).
- **Nav:** the underline grows from the centre (`.nav-underline`).
- **Offer strip:** endless marquee that pauses on hover or focus. The duplicate set is hidden from screen readers and keyboard focus.
- **Page changes:** an opacity-only fade on in-app navigation; the first load is never faded, so LCP is unaffected.
- **Reduced motion:** all of it sits inside `prefers-reduced-motion: no-preference`. With reduced motion the page is static and fully visible, and the marquee becomes a normal scroller.
- **Dropped:** the blur-up image fade. It needed JavaScript to mark loaded images, which conflicted with React hydration.
