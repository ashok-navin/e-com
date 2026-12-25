/**
 * Tracking-added emails, the review-request rule and customer reviews against PostgreSQL.
 * The mailer and the notification providers are mocked: nothing is ever sent.
 *
 *   TEST_DATABASE_URL=... npx vitest run src/__tests__/order-emails-reviews.db.test.ts
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const sendMail = vi.fn(async (..._a: unknown[]) => ({ success: true }));
vi.mock("../lib/mailer", () => ({ sendMail: (...a: unknown[]) => sendMail(...a) }));
vi.mock("../lib/rate-limit", () => ({ rateLimitAsync: async () => null }));
const sendWhatsAppTemplate = vi.fn();
vi.mock("../lib/notification-channels", async (orig) => ({
  ...(await orig<typeof import("../lib/notification-channels")>()),
  whatsAppStatus: () => ({ configured: true, missing: [], webhookConfigured: true, webhookMissing: [] }),
  webPushStatus: () => ({ configured: false, publicKey: "", missing: [] }),
  sendWhatsAppTemplate: (...a: unknown[]) => sendWhatsAppTemplate(...a),
}));

const URL = process.env.TEST_DATABASE_URL;
const d = URL ? describe : describe.skip;
const CUST = "rv-cust-1";
const flush = () => new Promise((r) => setTimeout(r, 50));

const READY_REVIEW = {
  categories: {
    review: { enabled: true, channels: ["whatsapp"], delayMinutes: 30, expiryHours: 72, whatsappTemplate: { name: "review_ask", language: "en", params: ["firstName", "productName", "link"] } },
  },
  quietHours: "none",
  caps: { perDay: 5, perWeek: 10 },
  maxAttempts: 3,
  backoffMinutes: 15,
};

d("Tracking emails, review requests and order reviews", () => {
  let svc: typeof import("../lib/order-service");
  let pricing: typeof import("../lib/pricing");
  let e: typeof import("../lib/notification-engine");
  let session: typeof import("../lib/session");
  let route: typeof import("../app/api/orders/review/route");
  let pool: NonNullable<ReturnType<typeof import("../lib/db").getDbPool>>;

  const shipping = { line1: "1 Test Street, Testville", landmark: "Near Test Park", city: "Chennai", state: "Tamil Nadu", pincode: "600001" };
  const customer = { fullName: "Rev Buyer", email: "rev-buyer@example.test", phone: "9000000777", address: "x", shipping };

  beforeAll(async () => {
    process.env.DATABASE_URL = URL;
    svc = await import("../lib/order-service");
    pricing = await import("../lib/pricing");
    e = await import("../lib/notification-engine");
    session = await import("../lib/session");
    route = await import("../app/api/orders/review/route");
    pool = (await import("../lib/db")).getDbPool()!;
    await pool.query("INSERT INTO shipping_settings (id, tier1_max_amount, tier1_delivery_fee, tier2_max_amount, tier2_delivery_fee, free_shipping_min_amount, updated_at) VALUES (1, 500, 50, 999, 30, 1000, NOW()) ON CONFLICT (id) DO UPDATE SET tier1_max_amount = 500, tier1_delivery_fee = 50, tier2_max_amount = 999, tier2_delivery_fee = 30, free_shipping_min_amount = 1000");
    await pool.query("UPDATE products SET stock = 100, in_stock = true WHERE id = 'db-prod-1'");
  });

  beforeEach(async () => {
    sendMail.mockClear();
    sendWhatsAppTemplate.mockReset().mockResolvedValue({ ok: true, httpStatus: 200, providerMessageId: "wamid.R1" });
    for (const t of ["notification_attempt", "notification_schedule", "communication_consent", "notification_preference"]) await pool.query(`DELETE FROM ${t}`);
    await pool.query("DELETE FROM reviews");
    await pool.query("DELETE FROM customers WHERE id = $1", [CUST]);
    await pool.query("INSERT INTO customers (id, name, email, phone) VALUES ($1, 'Rev Buyer', 'rev-buyer@example.test', '9000000777')", [CUST]);
    await e.updateEngineConfig({}, "test");
  });

  async function newOrder(status: "shipped" | "delivered" | "placed" = "placed") {
    const p = await pricing.priceCart([{ id: "db-prod-1", quantity: 1 }], undefined, customer.email);
    if (!p.ok) throw new Error(p.error);
    const { order } = await svc.createOrderFromPriced({ customer, priced: p, paymentMethod: "Cash on Delivery", paymentStatus: "pending", idempotencyKey: `rv-${Math.random()}` });
    if (status === "shipped" || status === "delivered") await svc.transitionOrder(order.id, { status: "shipped", actor: "t" });
    if (status === "delivered") await svc.transitionOrder(order.id, { status: "out_for_delivery", actor: "t" }).then(() => svc.transitionOrder(order.id, { status: "delivered", actor: "t" }));
    await flush();
    sendMail.mockClear();
    return order.id as string;
  }

  describe("tracking-added email", () => {
    it("emails once when details are added to a shipped order, again only when they change, and never fails the action", async () => {
      const id = await newOrder("shipped");
      await svc.transitionOrder(id, { shipment: { courierName: "Test Courier", trackingNumber: "AWB-1" }, actor: "t" });
      await flush();
      expect(sendMail).toHaveBeenCalledTimes(1);
      expect(sendMail.mock.calls[0][0]).toMatchObject({ to: "rev-buyer@example.test" });
      expect(String((sendMail.mock.calls[0][0] as any).html)).toContain("AWB-1");

      await svc.transitionOrder(id, { shipment: { courierName: "Test Courier", trackingNumber: "AWB-1" }, actor: "t" }); // same values
      await flush();
      expect(sendMail).toHaveBeenCalledTimes(1);

      await svc.transitionOrder(id, { shipment: { trackingNumber: "AWB-2" }, actor: "t" });
      await flush();
      expect(sendMail).toHaveBeenCalledTimes(2);

      sendMail.mockRejectedValueOnce(new Error("smtp exploded"));
      const after = await svc.transitionOrder(id, { shipment: { trackingUrl: "https://t.example.test/2" }, actor: "t" });
      await flush();
      expect(after.trackingUrl).toBe("https://t.example.test/2"); // the admin action still succeeded
    });

    it("sends no extra tracking email when details come with the status change (the status email carries them)", async () => {
      const id = await newOrder("placed");
      await svc.transitionOrder(id, { status: "shipped", shipment: { trackingNumber: "AWB-X" }, actor: "t" });
      await flush();
      expect(sendMail).toHaveBeenCalledTimes(1);
      expect(String((sendMail.mock.calls[0][0] as any).subject)).toContain("Shipped");
    });
  });

  describe("review request rule", () => {
    it("is off by default: delivery schedules nothing, even with consent", async () => {
      await e.recordConsent({ customerId: CUST, channel: "whatsapp", status: "granted", source: "account" });
      const id = await newOrder("delivered");
      expect((await pool.query("SELECT 1 FROM notification_schedule WHERE category = 'review'")).rowCount).toBe(0);
      expect(await e.onOrderDelivered({ id, customerId: CUST, items: [{ productId: "db-prod-1", name: "Comb" }] })).toEqual({ scheduled: 0 });
    });

    it("schedules nothing without consent, or with consent given under wording that does not mention reviews", async () => {
      await e.updateEngineConfig(READY_REVIEW, "test");
      const id = await newOrder("delivered");
      expect((await pool.query("SELECT 1 FROM notification_schedule")).rowCount).toBe(0);
      await e.recordConsent({ customerId: CUST, channel: "whatsapp", status: "granted", source: "account" });
      await pool.query("UPDATE communication_consent SET consent_text_version = '2026-12-01.1'"); // old wording: cart and viewed products only
      expect(await e.onOrderDelivered({ id, customerId: CUST, items: [{ productId: "db-prod-1", name: "Comb" }] })).toEqual({ scheduled: 0 });
    });

    it("with config and covering consent: schedules after the owner's delay, re-checks at send time, records the provider answer", async () => {
      await e.updateEngineConfig(READY_REVIEW, "test");
      await e.recordConsent({ customerId: CUST, channel: "whatsapp", status: "granted", source: "account" });
      const id = await newOrder("delivered");
      const rows = (await pool.query("SELECT * FROM notification_schedule WHERE category = 'review'")).rows;
      expect(rows).toHaveLength(1);
      expect(new Date(rows[0].due_at).getTime() - new Date(rows[0].created_at).getTime()).toBeGreaterThan(29 * 60_000);
      // same order again: no duplicate
      await e.onOrderDelivered({ id, customerId: CUST, items: [{ productId: "db-prod-1", name: "Comb" }] });
      expect((await pool.query("SELECT 1 FROM notification_schedule WHERE category = 'review'")).rowCount).toBe(1);

      const later = new Date(Date.now() + 31 * 60_000);
      const r = await e.processDueNotifications({ now: later });
      expect(r.accepted).toBe(1);
      const call = sendWhatsAppTemplate.mock.calls[0][0];
      expect(call.values[0]).toBe("Rev");
      expect(call.values[2]).toContain(`/order/${id}?t=`);
      const att = (await pool.query("SELECT outcome, provider_message_id, delivery_status FROM notification_attempt")).rows;
      expect(att).toEqual([{ outcome: "accepted", provider_message_id: "wamid.R1", delivery_status: null }]);
    });

    it("cancels at send time when consent was withdrawn, or the customer already reviewed", async () => {
      await e.updateEngineConfig(READY_REVIEW, "test");
      await e.recordConsent({ customerId: CUST, channel: "whatsapp", status: "granted", source: "account" });
      const id = await newOrder("delivered");
      await pool.query("INSERT INTO reviews (id, product_id, product_name, name, rating, comment, order_id) VALUES ('rv-x', 'db-prod-1', 'Comb', 'R', 5, 'ok', $1)", [id]);
      const r = await e.processDueNotifications({ now: new Date(Date.now() + 31 * 60_000) });
      expect(r).toMatchObject({ accepted: 0, cancelled: 1 });
      expect(sendWhatsAppTemplate).not.toHaveBeenCalled();
    });
  });

  describe("customer review submit", () => {
    const call = (body: unknown) =>
      route.POST(new NextRequest("http://localhost/api/orders/review", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } }));

    it("rejects a wrong or missing order token, accepts the right one once, and rejects a duplicate", async () => {
      const id = await newOrder("delivered");
      const t = session.orderAccessToken(id);
      const body = { id, productId: "db-prod-1", rating: 4, comment: "Lovely comb" };

      expect((await call({ ...body, t: "wrong" })).status).toBe(404);
      expect((await call({ ...body, t: session.orderAccessToken("some-other-order") })).status).toBe(404);
      expect((await call(body)).status).toBe(404);
      expect((await pool.query("SELECT 1 FROM reviews")).rowCount).toBe(0);

      const ok = await call({ ...body, t });
      expect(ok.status).toBe(200);
      const row = (await pool.query("SELECT status, order_id, product_id, name, is_verified, rating FROM reviews")).rows[0];
      expect(row).toMatchObject({ status: "pending", order_id: id, product_id: "db-prod-1", name: "Rev B.", is_verified: true, rating: 4 });

      expect((await call({ ...body, t })).status).toBe(409);
      expect((await pool.query("SELECT 1 FROM reviews")).rowCount).toBe(1);
    });

    it("rejects products not in the order, undelivered orders, and invalid ratings", async () => {
      const id = await newOrder("shipped");
      const t = session.orderAccessToken(id);
      expect((await call({ id, t, productId: "db-prod-1", rating: 5, comment: "early" })).status).toBe(409);
      const done = await newOrder("delivered");
      const t2 = session.orderAccessToken(done);
      expect((await call({ id: done, t: t2, productId: "not-in-order", rating: 5, comment: "x" })).status).toBe(400);
      expect((await call({ id: done, t: t2, productId: "db-prod-1", rating: 9, comment: "x" })).status).toBe(400);
      expect((await call({ id: done, t: t2, productId: "db-prod-1", rating: 5, comment: "   " })).status).toBe(400);
      expect((await pool.query("SELECT 1 FROM reviews")).rowCount).toBe(0);
    });

    it("the database itself refuses a second review for the same product and order", async () => {
      const ins = () => pool.query("INSERT INTO reviews (id, product_id, product_name, name, rating, comment, order_id) VALUES ($1, 'db-prod-1', 'C', 'R', 5, 'ok', 'ORD-U')", [`u-${Math.random()}`]);
      await ins();
      await expect(ins()).rejects.toMatchObject({ code: "23505" });
    });
  });
});
