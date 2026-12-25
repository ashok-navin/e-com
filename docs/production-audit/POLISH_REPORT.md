# Visual polish pass: order tracking and admin screens

Date: 2026-12-01. Scope: the customer order page and the admin screens added in Phase 3. No business logic, statuses, prices or data rules changed.

## Shared pieces (new)
- `src/components/ui/StatusTone.tsx` is one status colour language for storefront and admin:
  - Tones: neutral, acknowledged, progress, transit, success, warning, danger, all built from brand colours.
  - `TonePill` is a pill with a leading dot.
  - `ORDER_STATUS_TONE` and `PAYMENT_STATUS_TONE` map statuses to tones.
- `src/components/admin/ui/PageHeader.tsx` gives every admin page the same header: icon tile, eyebrow, serif title and description (`PageTitle` and `PageHeader`).
- `src/components/admin/ui/StatCard.tsx` is a metric card with an accent bar and an animated number. It shows "—" when there is no data, never a made-up 0, and can work as a filter button (`aria-pressed`).
- The admin `StatusPill`, `OrderStatusPill` and `PaymentStatusPill` now use the shared tones.

## Customer order page (`/order/[id]`)
- **Hero card:**
  - A tinted illustration for the current status: gold for in progress, green for delivered, red for cancelled.
  - Serif status headline, copy-order-number button, and a meta row with placed date, items, total and payment.
  - "Refresh status" with a "Last checked" time.
- **Delivery journey:**
  - Each stage has its own icon.
  - The current stage pops in with a spring, and the delivered node turns green.
  - The connector is thicker.
- **Cancelled orders:**
  - The journey card is hidden, because the hero already says the order was cancelled.
  - An unpaid cancelled order shows "No payment due" instead of "Payment pending", with no "Pay when your parcel arrives" line.
- **Items and side column:** items show 64px thumbnails with a ×qty badge. The side column has Delivering to, Payment, and a help card.
- **Motion:** cards rise in one after another. Under `prefers-reduced-motion` this is skipped, and status spinners keep working.

## Admin
- **Orders:**
  - Three money cards: order value, payments received and order count.
  - Six clickable pipeline cards that filter the list.
  - A charcoal Export CSV button.
- **Coupons:**
  - The table became ticket cards, each showing state, rules, date range, a usage bar and a per-customer limit.
  - Delete appears only for unused coupons.
  - Dates no longer show a stray "05:30 AM".
- **Users:**
  - Each row has an initials avatar.
  - Emails truncate instead of breaking mid-word, with the full email on hover.
  - Last sign-in moved under the email, so the table no longer scrolls sideways.
  - Status appears once, not as a dropdown plus a pill.
  - "Save changes" appears only when the row has unsaved edits.
- **Inventory, Users, Audit:** these use the shared header.
- **Sidebar:** shows the approved wordmark and "Admin console".

## Verification
- `tsc --noEmit`: clean.
- `npm run lint`: 0 errors. The warnings were already there before this pass.
- `vitest run` with `TEST_DATABASE_URL` set: 68/68 passed, including the PostgreSQL order-service tests.
- `next build`: compiled successfully.
- Checked by eye on a disposable database:
  - Desktop at 1440px: orders, coupons, users, and the order page in delivered, shipped, placed and cancelled states.
  - Mobile at 375px with reduced motion: no horizontal overflow.
