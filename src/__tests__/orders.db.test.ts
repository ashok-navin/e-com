/**
 * Database integration tests for the order service (Phase 3).
 * Runs only when TEST_DATABASE_URL points at a disposable PostgreSQL database that has the
 * migrations applied (npm run db:migrate). Skipped otherwise, so `npm test` stays database-free.
 *
 *   TEST_DATABASE_URL=postgres://user:pass@127.0.0.1:5433/postgres npx vitest run src/__tests__/orders.db.test.ts
 */
import { beforeAll, describe, expect, it, beforeEach } from "vitest";

const URL = process.env.TEST_DATABASE_URL;
const d = URL ? describe : describe.skip;

d("Order service on PostgreSQL", () => {
  let svc: typeof import("../lib/order-service");
  let pricing: typeof import("../lib/pricing");
  let pool: NonNullable<ReturnType<typeof import("../lib/db").getDbPool>>;

  const shipping = { line1: "1 Test Street, Testville", landmark: "Near Test Park", city: "Chennai", state: "Tamil Nadu", pincode: "600001" };
  const customer = { fullName: "Test Buyer", email: "buyer@example.test", phone: "9000000001", address: "ignored: composed by the service", shipping };

  beforeAll(async () => {
    process.env.DATABASE_URL = URL;
    svc = await import("../lib/order-service");
    pricing = await import("../lib/pricing");
    pool = (await import("../lib/db")).getDbPool()!;
    // Test-only delivery amounts (a new store has none, and checkout is refused until they're set)
    await pool.query("INSERT INTO shipping_settings (id, tier1_max_amount, tier1_delivery_fee, tier2_max_amount, tier2_delivery_fee, free_shipping_min_amount, updated_at) VALUES (1, 500, 50, 999, 30, 1000, NOW()) ON CONFLICT (id) DO UPDATE SET tier1_max_amount = 500, tier1_delivery_fee = 50, tier2_max_amount = 999, tier2_delivery_fee = 30, free_shipping_min_amount = 1000");
    await pool.query("UPDATE products SET stock = 1, in_stock = true WHERE id = 'db-prod-2'");
    await pool.query("UPDATE products SET stock = 10, in_stock = true WHERE id = 'db-prod-1'");
    await pool.query("DELETE FROM coupons WHERE code = 'ONCEONLY'");
    await pool.query(
      "INSERT INTO coupons (id, code, discount_type, discount_value, min_order_value, status, usage_limit) VALUES ('c-once', 'ONCEONLY', 'fixed', 10, 0, 'Active', 1)"
    );
  });

  async function priced(id: string, qty = 1, coupon?: string) {
    const p = await pricing.priceCart([{ id, quantity: qty }], coupon, customer.email);
    if (!p.ok) throw new Error(p.error);
    return p;
  }

  it("never oversells the last unit under concurrent checkouts", async () => {
    const p = await priced("db-prod-2");
    const results = await Promise.allSettled(
      [1, 2, 3].map((n) =>
        svc.createOrderFromPriced({ customer, priced: p, paymentMethod: "Cash on Delivery", paymentStatus: "pending", idempotencyKey: `race-${n}-${Date.now()}` })
      )
    );
    const ok = results.filter((r) => r.status === "fulfilled");
    expect(ok).toHaveLength(1);
    const stock = await pool.query("SELECT stock FROM products WHERE id = 'db-prod-2'");
    expect(stock.rows[0].stock).toBe(0);
    const moves = await pool.query("SELECT change, reason FROM inventory_movements WHERE item_id = 'db-prod-2' AND reason = 'order'");
    expect(moves.rows.length).toBeGreaterThanOrEqual(1);
  });

  it("returns the same order for a retried request (idempotency key)", async () => {
    const p = await priced("db-prod-1");
    const key = `retry-${Date.now()}`;
    const a = await svc.createOrderFromPriced({ customer, priced: p, paymentMethod: "Cash on Delivery", paymentStatus: "pending", idempotencyKey: key });
    const b = await svc.createOrderFromPriced({ customer, priced: p, paymentMethod: "Cash on Delivery", paymentStatus: "pending", idempotencyKey: key });
    expect(a.created).toBe(true);
    expect(b.created).toBe(false);
    expect(b.order.id).toBe(a.order.id);
    expect(a.order.status).toBe("placed");
    expect(a.order.history?.[0]?.toStatus).toBe("placed");
  });

  it("concurrent duplicate payment confirmations create one order", async () => {
    const p = await priced("db-prod-1");
    const key = `rzp:pay_${Date.now()}`;
    const results = await Promise.all(
      [1, 2].map(() =>
        svc.createOrderFromPriced({ customer, priced: p, paymentMethod: "UPI", paymentStatus: "paid", idempotencyKey: key, razorpayPaymentId: key.slice(4) })
      )
    );
    expect(results[0].order.id).toBe(results[1].order.id);
    expect(results.filter((r) => r.created)).toHaveLength(1);
    expect(results[0].order.status).toBe("confirmed");
  });

  it("enforces coupon usage limits inside the order transaction", async () => {
    const p1 = await priced("db-prod-1", 1, "ONCEONLY");
    await svc.createOrderFromPriced({ customer, priced: p1, paymentMethod: "Cash on Delivery", paymentStatus: "pending", idempotencyKey: `cpn-1-${Date.now()}` });
    // Priced before the limit was hit (as a stale browser would): the transaction must still refuse it
    await expect(
      svc.createOrderFromPriced({ customer: { ...customer, email: "other@example.test" }, priced: p1, paymentMethod: "Cash on Delivery", paymentStatus: "pending", idempotencyKey: `cpn-2-${Date.now()}` })
    ).rejects.toThrow(/no longer available/);
    // And pricing now rejects it up front
    const again = await pricing.priceCart([{ id: "db-prod-1", quantity: 1 }], "ONCEONLY", "third@example.test");
    expect(again.ok).toBe(false);
  });

  it("validates transitions, restocks on cancel and records history", async () => {
    const before = Number((await pool.query("SELECT stock FROM products WHERE id = 'db-prod-1'")).rows[0].stock);
    const p = await priced("db-prod-1", 2);
    const { order } = await svc.createOrderFromPriced({ customer, priced: p, paymentMethod: "Cash on Delivery", paymentStatus: "pending", idempotencyKey: `life-${Date.now()}` });
    expect(Number((await pool.query("SELECT stock FROM products WHERE id = 'db-prod-1'")).rows[0].stock)).toBe(before - 2);

    await expect(svc.transitionOrder(order.id, { status: "delivered", actor: "test" })).rejects.toThrow(/cannot move/);

    const cancelled = await svc.transitionOrder(order.id, { status: "cancelled", note: "Customer asked", actor: "test" });
    expect(cancelled.status).toBe("cancelled");
    expect(Number((await pool.query("SELECT stock FROM products WHERE id = 'db-prod-1'")).rows[0].stock)).toBe(before);
    expect(cancelled.history?.map((h) => h.toStatus)).toEqual(["placed", "cancelled"]);
    await expect(svc.transitionOrder(order.id, { status: "processing", actor: "test" })).rejects.toThrow(/cannot move/);
  });

  it("marks a refund as pending when a paid order is cancelled, and never auto-marks COD as paid", async () => {
    const p = await priced("db-prod-1");
    const paid = await svc.createOrderFromPriced({ customer, priced: p, paymentMethod: "UPI", paymentStatus: "paid", idempotencyKey: `rzp:pay_r${Date.now()}` });
    const c = await svc.transitionOrder(paid.order.id, { status: "cancelled", actor: "test" });
    expect(c.paymentStatus).toBe("refund_pending");

    const cod = await svc.createOrderFromPriced({ customer, priced: p, paymentMethod: "Cash on Delivery", paymentStatus: "pending", idempotencyKey: `cod-d-${Date.now()}` });
    const shipped = await svc.transitionOrder(cod.order.id, { status: "shipped", actor: "test" });
    const delivered = await svc.transitionOrder(shipped.id, { status: "delivered", actor: "test" });
    expect(delivered.paymentStatus).toBe("pending");
  });

  it("shows status changes to the customer but keeps internal notes private", async () => {
    const p = await priced("db-prod-1");
    const { order } = await svc.createOrderFromPriced({ customer, priced: p, paymentMethod: "Cash on Delivery", paymentStatus: "pending", idempotencyKey: `note-${Date.now()}` });
    await svc.transitionOrder(order.id, { status: "confirmed", note: "Called customer, wants evening delivery", customerVisible: false, actor: "staff@example.test" });
    await svc.transitionOrder(order.id, { status: "processing", note: "Packing today", actor: "staff@example.test" });
    const view = await svc.getOrderWithHistory(order.id, "customer");
    const stages = view!.history!.map((h) => h.toStatus);
    expect(stages).toEqual(["placed", "confirmed", "processing"]);
    expect(view!.history![1].note).toBeUndefined();
    expect(view!.history![2].note).toBe("Packing today");
    expect(view!.history!.every((h) => h.actor === "")).toBe(true);
    const admin = await svc.getOrderWithHistory(order.id, "admin");
    expect(admin!.history![1].note).toContain("evening");
  });

  it("records courier and tracking details when an order is marked shipped, with a history row", async () => {
    const p = await priced("db-prod-1");
    const { order } = await svc.createOrderFromPriced({ customer, priced: p, paymentMethod: "Cash on Delivery", paymentStatus: "pending", idempotencyKey: `ship-${Date.now()}` });
    expect(order.courierName).toBeUndefined();

    // Not before dispatch: nothing is written
    await expect(
      svc.transitionOrder(order.id, { shipment: { trackingNumber: "AWB-EARLY" }, actor: "staff@example.test" })
    ).rejects.toMatchObject({ code: "shipment_not_allowed" });
    await expect(
      svc.transitionOrder(order.id, { status: "confirmed", shipment: { courierName: "Test Courier" }, actor: "staff@example.test" })
    ).rejects.toMatchObject({ code: "shipment_not_allowed" });
    const untouched = (await pool.query("SELECT order_status, courier_name, tracking_number FROM orders WHERE id = $1", [order.id])).rows[0];
    expect(untouched).toEqual({ order_status: "placed", courier_name: null, tracking_number: null });

    const shipped = await svc.transitionOrder(order.id, {
      status: "shipped",
      note: "Internal: packed by R",
      customerVisible: false,
      shipment: { courierName: "Test Courier", trackingNumber: "AWB-0001", trackingUrl: "https://track.example.test/AWB-0001" },
      actor: "staff@example.test",
    });
    expect(shipped).toMatchObject({ status: "shipped", courierName: "Test Courier", trackingNumber: "AWB-0001", trackingUrl: "https://track.example.test/AWB-0001" });
    const row = (await pool.query("SELECT courier_name, tracking_number, tracking_url FROM orders WHERE id = $1", [order.id])).rows[0];
    expect(row).toEqual({ courier_name: "Test Courier", tracking_number: "AWB-0001", tracking_url: "https://track.example.test/AWB-0001" });

    const hist = shipped.history!;
    expect(hist.map((h) => h.toStatus)).toEqual(["placed", "shipped", "shipped"]);
    expect(hist[2]).toMatchObject({ fromStatus: "shipped", actor: "staff@example.test", customerVisible: true });
    expect(hist[2].note).toBe("Shipment details — Courier: Test Courier · Tracking number: AWB-0001 · Tracking link: https://track.example.test/AWB-0001");

    // The customer sees the details but not the internal note or the staff member
    const view = await svc.getOrderWithHistory(order.id, "customer");
    expect(view).toMatchObject({ courierName: "Test Courier", trackingNumber: "AWB-0001" });
    expect(view!.history![1].note).toBeUndefined();
    expect(view!.history!.every((h) => h.actor === "")).toBe(true);
  });

  it("lets staff edit or clear shipment details while shipped / out for delivery, and not after delivery", async () => {
    const p = await priced("db-prod-1");
    const { order } = await svc.createOrderFromPriced({ customer, priced: p, paymentMethod: "Cash on Delivery", paymentStatus: "pending", idempotencyKey: `ship-edit-${Date.now()}` });
    // Marking shipped without details still works (they are optional)
    const shipped = await svc.transitionOrder(order.id, { status: "shipped", actor: "test" });
    expect(shipped.trackingNumber).toBeUndefined();
    expect(shipped.history).toHaveLength(2);

    const added = await svc.transitionOrder(order.id, { shipment: { courierName: "Test Courier", trackingNumber: "AWB-1" }, actor: "test" });
    expect(added).toMatchObject({ status: "shipped", courierName: "Test Courier", trackingNumber: "AWB-1" });
    expect(added.history).toHaveLength(3);

    // Saving the same values again changes nothing and records nothing
    const same = await svc.transitionOrder(order.id, { shipment: { courierName: "Test Courier", trackingNumber: "AWB-1", trackingUrl: null }, actor: "test" });
    expect(same.history).toHaveLength(3);

    await svc.transitionOrder(order.id, { status: "out_for_delivery", actor: "test" });
    // Only the fields that were sent change
    const fixed = await svc.transitionOrder(order.id, { shipment: { trackingNumber: "AWB-2" }, actor: "test" });
    expect(fixed).toMatchObject({ status: "out_for_delivery", courierName: "Test Courier", trackingNumber: "AWB-2" });
    const cleared = await svc.transitionOrder(order.id, { shipment: { courierName: null }, actor: "test" });
    expect(cleared.courierName).toBeUndefined();
    expect(cleared.trackingNumber).toBe("AWB-2");
    expect(cleared.history!.at(-1)!.note).toBe("Shipment details — Tracking number: AWB-2");

    const delivered = await svc.transitionOrder(order.id, { status: "delivered", actor: "test" });
    expect(delivered.trackingNumber).toBe("AWB-2"); // kept as a record
    await expect(svc.transitionOrder(order.id, { shipment: { trackingNumber: "AWB-3" }, actor: "test" })).rejects.toMatchObject({ code: "shipment_not_allowed" });

    // Listed for the owning customer too
    const mine = await svc.getOrdersForCustomer("no-such-customer", customer.email);
    expect(mine.find((o) => o.id === order.id)).toMatchObject({ trackingNumber: "AWB-2" });
  });

  it("archives instead of deleting and hides archived orders from customers", async () => {
    const p = await priced("db-prod-1");
    const { order } = await svc.createOrderFromPriced({ customer, priced: p, paymentMethod: "Cash on Delivery", paymentStatus: "pending", idempotencyKey: `arch-${Date.now()}` });
    expect(await svc.archiveOrder(order.id, "test")).toBe(true);
    const still = await pool.query("SELECT archived_at FROM orders WHERE id = $1", [order.id]);
    expect(still.rows[0].archived_at).not.toBeNull();
    const mine = await svc.getOrdersForCustomer("nobody", customer.email);
    expect(mine.find((o) => o.id === order.id)).toBeUndefined();
  });

  it("retries with a new order number when the random one is already taken", async () => {
    const p = await priced("db-prod-1");
    const original = svc.orderIdSource.next;
    const taken = `DB-261201-TAKEN${Date.now() % 10}`.slice(0, 15);
    const draws: string[] = [];
    // The first two numbers drawn are identical, then normal random numbers again
    svc.orderIdSource.next = () => {
      const id = draws.length < 2 ? taken : original();
      draws.push(id);
      return id;
    };
    try {
      await pool.query("DELETE FROM orders WHERE id = $1", [taken]);
      const a = await svc.createOrderFromPriced({ customer, priced: p, paymentMethod: "Cash on Delivery", paymentStatus: "pending", idempotencyKey: `col-a-${Date.now()}` });
      const b = await svc.createOrderFromPriced({ customer, priced: p, paymentMethod: "Cash on Delivery", paymentStatus: "pending", idempotencyKey: `col-b-${Date.now()}` });
      expect(a.created && b.created).toBe(true);
      expect(a.order.id).toBe(taken);
      expect(draws).toHaveLength(3); // b drew the taken number, hit orders_pkey, and retried
      expect(b.order.id).toBe(draws[2]);
    } finally {
      svc.orderIdSource.next = original;
    }
  });

  describe("structured delivery address (migration 011)", () => {
    // These tests each place or attempt an order for db-prod-1; give them their own stock so they do
    // not depend on how many units the earlier tests in this file left behind.
    beforeEach(async () => {
      await pool.query("UPDATE products SET stock = 100, in_stock = true WHERE id = 'db-prod-1'");
    });

    const cod = (c: Record<string, unknown>, key: string, extra: Record<string, unknown> = {}) =>
      priced("db-prod-1").then((p) =>
        svc.createOrderFromPriced({ customer: c as any, priced: p, paymentMethod: "Cash on Delivery", paymentStatus: "pending", idempotencyKey: key, ...extra } as any)
      );

    it("stores the parts and the composed single line, and reads them back", async () => {
      const { order } = await cod(customer, `addr-ok-${Date.now()}`);
      const row = (await pool.query("SELECT shipping_address, shipping_line1, shipping_landmark, shipping_city, shipping_state, shipping_pincode FROM orders WHERE id = $1", [order.id])).rows[0];
      expect(row).toEqual({
        shipping_address: "1 Test Street, Testville, Near Test Park, Chennai, Tamil Nadu - 600001",
        shipping_line1: "1 Test Street, Testville",
        shipping_landmark: "Near Test Park",
        shipping_city: "Chennai",
        shipping_state: "Tamil Nadu",
        shipping_pincode: "600001",
      });
      expect(order.customer.address).toBe(row.shipping_address);
      expect(order.customer.shipping).toEqual(shipping);
      const again = await svc.getOrderWithHistory(order.id, "admin");
      expect(again?.customer.shipping).toEqual(shipping);
    });

    it.each([
      ["no structured address", { shipping: undefined }],
      ["a PIN code starting with 0", { shipping: { ...shipping, pincode: "012345" } }],
      ["a 5-digit PIN code", { shipping: { ...shipping, pincode: "60001" } }],
      ["an unknown state", { shipping: { ...shipping, state: "Atlantis" } }],
      ["no city", { shipping: { ...shipping, city: " " } }],
    ])("refuses an order with %s and writes nothing", async (_label, patch) => {
      const email = `bad-addr-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`;
      const before = (await pool.query("SELECT stock FROM products WHERE id = 'db-prod-1'")).rows[0].stock;
      await expect(cod({ ...customer, email, ...patch }, `addr-bad-${email}`)).rejects.toMatchObject({ name: "OrderError", code: "invalid_address" });
      expect((await pool.query("SELECT 1 FROM orders WHERE customer_email = $1", [email])).rowCount).toBe(0);
      expect((await pool.query("SELECT stock FROM products WHERE id = 'db-prod-1'")).rows[0].stock).toBe(before);
    });

    it("still creates the order for an already-captured payment whose checkout predates the structured fields", async () => {
      const pay = `pay_legacy_${Date.now()}`;
      const { order } = await cod({ ...customer, address: "1 Old Street, Chennai 600001", shipping: undefined }, `rzp:${pay}`, {
        paymentMethod: "Online (Razorpay)",
        paymentStatus: "paid",
        razorpayPaymentId: pay,
      });
      const row = (await pool.query("SELECT shipping_address, shipping_pincode FROM orders WHERE id = $1", [order.id])).rows[0];
      expect(row).toEqual({ shipping_address: "1 Old Street, Chennai 600001", shipping_pincode: null });
      expect(order.customer.shipping).toBeUndefined();
    });

    it("shows an order placed before the migration from its text address", async () => {
      const id = `DB-LEGACY-${Date.now().toString(36).toUpperCase()}`;
      await pool.query(
        "INSERT INTO orders (id, customer_name, customer_email, customer_phone, shipping_address, total_amount, payment_method, payment_status, order_status) VALUES ($1, 'Old Buyer', 'old@example.test', '9000000009', $2, 100, 'Cash on Delivery', 'pending', 'placed')",
        [id, "5 Old Road\nMadurai 625001"]
      );
      const order = await svc.getOrderWithHistory(id, "admin");
      expect(order?.customer.address).toBe("5 Old Road\nMadurai 625001");
      expect(order?.customer.shipping).toBeUndefined();
    });

    it("the database refuses a malformed PIN code even if code is bypassed", async () => {
      await expect(pool.query("UPDATE orders SET shipping_pincode = '01234' WHERE id = (SELECT id FROM orders LIMIT 1)")).rejects.toMatchObject({ code: "23514" });
    });
  });
});
