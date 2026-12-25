# Phase 5a report: consent-first notification engine

Date: 2026-12-01. Scope: the parts of roadmap Phase 5 that need no client approval. No real message was sent: providers were mocked in tests, and the visual check used dummy credentials with no scheduler running.

**Not in this pass (5b, needs client decisions):**
- The admin Notification Manager rebuild and the menu restructure to WhatsApp Product-Interest / Browser / Add-to-Cart / Repeated. This depends on the "Resale" decision.
- Repeat-purchase reminders.
- Guest cart tracking.
- An integration test against a provider sandbox.

## What was wrong before
- **Browser "campaigns" weren't real pushes.** They were a list the open page polled every 60 s, using a fake `browser-session:` endpoint, and each one was logged as a send.
- **Everything lived in `src/data/notifications-data.json`,** even with a database, alongside runtime `CREATE TABLE`.
- **No consent records existed,** so automatic WhatsApp reminders were held indefinitely.
- **No quiet hours, caps, expiry or backoff.** Intervals were made-up defaults (4 h / 60 min / 48 h).

## What exists now
**Data model** (`db/migrations/007_notification_engine.sql`, new tables only; the old tables are untouched):

| Table | Purpose |
|---|---|
| `communication_consent` | Append-only. Holds channel, purpose, granted/withdrawn, source (account / checkout / browser_prompt / whatsapp_stop / admin), consent-text version, contact and time. |
| `notification_preference` | Per-customer opt-out by reminder type. |
| `product_interest_event` | Product views. Recorded only while the customer has reminder consent. |
| `cart_abandonment_event` | Cart snapshot per customer, with a version number and cleared/converted flags. |
| `notification_schedule` | Unique `dedup_key`, due and expiry times, attempts, next attempt. Statuses: queued, sending, accepted, failed, cancelled, expired. |
| `notification_attempt` | Every provider call. `accepted` means the provider took the message; `delivery_status` comes only from provider receipts, and clicks are tracked. |
| `push_subscription` | Real Web Push subscriptions only (https endpoint plus keys). |
| `notification_engine_config` | Single row. **Everything starts unset.** |

**Rules** (`src/lib/notification-rules.ts`, pure and unit-tested). Immediately before each send, `decideDispatch` re-checks, in order:
1. Expiry
2. Consent
3. The customer's per-type opt-out
4. For cart reminders: purchase, cart cleared or cart changed
5. For product reminders: whether the product has been bought
6. Whether the reminder type is switched on and fully configured
7. Maximum attempts
8. Whether the provider is ready
9. Daily and weekly caps across all channels
10. Quiet hours, which are time-zone aware and can span midnight

`afterFailure` handles retries:
- Temporary errors (5xx, 429, timeouts) are retried with exponential backoff, capped at 24 h.
- Other 4xx responses are permanent and are not retried.
- A retry that would land after expiry is not attempted.

Web Push 404/410 responses mark the device expired.

**Engine** (`src/lib/notification-engine.ts`, PostgreSQL only):
- **Without a database, nothing is tracked or sent.**
- **Consent:** withdrawing it cancels everything queued at once, and withdrawing browser consent also revokes the customer's devices.
- **Cart:** any change cancels the old reminder and plans one for the new contents.
- **Orders:** placing an order converts the cart and cancels reminders for the products bought.
- **Workers:** each worker claims due rows with `FOR UPDATE SKIP LOCKED`, and a stale claim is released after 10 minutes. A test runs two workers in parallel and confirms exactly one send.

**Channels** (`src/lib/notification-channels.ts`), secrets only in the environment:
- **Web Push** via the `web-push` library (new dependency, 3.6.7, MPL-2.0; it adds none of the `npm audit` findings). Requires `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT`. The subject is the business contact and is never invented.
- **WhatsApp**: Meta Cloud API **approved templates only**, using `WHATSAPP_ACCESS_TOKEN` and `WHATSAPP_PHONE_ID`.
- **Webhook** `/api/webhooks/whatsapp`:
  - Meta's verify-token handshake.
  - `X-Hub-Signature-256` HMAC checked on the raw body.
  - Delivery receipts that only ever move forward (sent → delivered → read).
  - A **STOP** reply withdraws WhatsApp consent for every customer with that number.

**Customer side:**
- **Account → Profile → Reminders:**
  - WhatsApp and browser switches, showing the exact consent wording.
  - A choice of which reminder types to receive, limited to types that are actually running.
  - Off by default. Channels are only offered when they can really send.
- **Checkout:**
  - An unticked, optional WhatsApp opt-in, for signed-in customers only, and only when WhatsApp is available.
  - It is recorded with source `checkout` and never affects the order.
- **Browser prompt:** shown only when Web Push can send. It shows the consent wording and offers "Turn on" or "No thanks". The device is subscribed only after the click.
- **Click tracking:** notification clicks are recorded with a signed attempt id, and links are limited to same-site paths.
- **Tracking:** signed-in only. Product names come from the catalogue, never from the request.

**Admin API** (`/api/admin/notifications`):
- `GET` now includes `engine`: settings readiness per reminder type and channel (what's missing), provider status, queue and consent counts, and the latest schedules and attempts.
- `PUT {engineConfig}` saves settings. Switching a type off cancels its queue.
- **Run due** and **browser campaign** go through the engine. A campaign reaches only customers with consent and an active device.
- The old manual reminder now only builds a wa.me link for staff to send by hand; direct API sending without consent is refused.
- Manual "resale" is paused while a database is configured.

**Removed:** the JSON-file tracking functions, the fake campaign queue and polling delivery, and the old order hook. The legacy store no longer writes JSON when a database is configured.

## Verification
- `tsc`: clean.
- `lint`: 0 errors.
- `vitest` with `TEST_DATABASE_URL`: **172/172**, repeated.
  - 37 rule and route tests.
  - 15 engine database tests with mocked providers.
- `vitest` without a DB: 137 passed, 35 DB tests skipped.
- With a database configured, test files now run one at a time (`vitest.config.ts`), because they share one disposable database.
- `next build`: OK.
- Migrations 001–007 apply to an empty database.
- **Manual check on a disposable DB:**
  - The account switches recorded consent with its source.
  - Switching off cancelled the queued cart reminder.
  - The cart reminder took the product name from the catalogue, not from the browser.
  - The checkout opt-in appeared unticked.
  - The browser prompt showed the consent wording.
  - Add to cart still works.

## To go live (client decisions and setup)
1. **Settings** (Admin, now available through the API; the 5b UI will expose them):
   - Delays per reminder type
   - Expiry
   - The product-reminder repeat window
   - Quiet hours and time zone, or explicitly "none"
   - Daily and weekly caps
   - Maximum attempts
   - Retry delay
   - Browser wording
2. **WhatsApp:**
   - A Business account.
   - Template names, languages and variable order, approved in WhatsApp Manager.
   - `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_APP_SECRET` and `WHATSAPP_VERIFY_TOKEN`.
   - The webhook URL registered with Meta.
3. **Web Push:** VAPID keys and `VAPID_SUBJECT`, which is the confirmed support contact.
4. **Scheduler:** call `/api/cron/notifications` with `Bearer CRON_SECRET` every few minutes, for example with Vercel Cron.
5. **Pending decisions:**
   - Fate of the Resale workflow (Repeated Notifications).
   - Guest cart reminders (currently signed-in only).
   - Whether the consent wording needs legal review.
6. **Existing `npm audit` findings** (next, sharp, nodemailer, vitest; not from this phase) belong to Phase 6.
