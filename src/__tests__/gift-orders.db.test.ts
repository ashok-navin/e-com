/**
 * Gift options on orders (migration 018), against PostgreSQL: COD path, the pending-checkout (online) path,
 * guest checkout, and the product gift-idea tag. Runs only with TEST_DATABASE_URL (migrations applied).
 */
import { beforeAll, describe, expect, it } from "vitest";

const URL = process.env.TEST_DATABASE_URL;
const d = URL ? describe : describe.skip;

d("Gift orders and gift-idea products on PostgreSQL", () => {
  let svc: typeof import("../lib/order-service");
  let pricing: typeof import("../lib/pricing");
  let pending: typeof import("../lib/pending-checkouts");
  let products: typeof import("../lib/products-store");
  let pool: NonNullable<ReturnType<typeof import("../lib/db").getDbPool>>;

  const shipping = { line1: "1 Test Street, Testville", city: "Chennai", state: "Tamil Nadu", pincode: "600001" };
  const customer = { fullName: "Gift Buyer", email: "giftbuyer@example.test", phone: "9000000002", address: "x", shipping };

  beforeAll(async () => {
    process.env.DATABASE_URL = URL;
    svc = await import("../lib/order-service");
    pricing = await import("../lib/pricing");
    pending = await import("../lib/pending-checkouts");
    products = await import("../lib/products-store");
    pool = (await import("../lib/db")).getDbPool()!;
    await pool.query("INSERT INTO shipping_settings (id, tier1_max_amount, tier1_delivery_fee, tier2_max_amount, tier2_delivery_fee, free_shipping_min_amount, updated_at) VALUES (1, 500, 50, 999, 30, 1000, NOW()) ON CONFLICT (id) DO UPDATE SET tier1_max_amount = 500, tier1_delivery_fee = 50, tier2_max_amount = 999, tier2_delivery_fee = 30, free_shipping_min_amount = 1000");
    await pool.query("UPDATE products SET stock = 50, in_stock = true WHERE id IN ('db-prod-1','db-prod-4')");
  });

  async function priced(id = "db-prod-1") {
    const p = await pricing.priceCart([{ id, quantity: 1 }], undefined, customer.email);
    if (!p.ok) throw new Error(p.error);
    return p;
  }

  it("stores the gift flag and message on a guest COD order", async () => {
    const { order } = await svc.createOrderFromPriced({
      customer, priced: await priced(), paymentMethod: "Cash on Delivery", paymentStatus: "pending",
      isGift: true, giftMessage: "Happy birthday!\nLove, Asha", idempotencyKey: `gift-cod-${Date.now()}`,
    });
    expect(order.isGift).toBe(true);
    expect(order.giftMessage).toBe("Happy birthday!\nLove, Asha");
    const row = await pool.query("SELECT is_gift, gift_message, customer_id FROM orders WHERE id = $1", [order.id]);
    expect(row.rows[0].is_gift).toBe(true);
    expect(row.rows[0].gift_message).toBe("Happy birthday!\nLove, Asha");
  });

  it("a gift without a message has a null message; a normal order is not a gift", async () => {
    const g = await svc.createOrderFromPriced({
      customer, priced: await priced(), paymentMethod: "Cash on Delivery", paymentStatus: "pending", isGift: true, idempotencyKey: `gift-nomsg-${Date.now()}`,
    });
    expect(g.order.isGift).toBe(true);
    expect(g.order.giftMessage).toBeUndefined();
    const n = await svc.createOrderFromPriced({
      customer, priced: await priced(), paymentMethod: "Cash on Delivery", paymentStatus: "pending", giftMessage: "ignored", idempotencyKey: `gift-none-${Date.now()}`,
    });
    expect(n.order.isGift).toBe(false);
    expect(n.order.giftMessage).toBeUndefined();
    const row = await pool.query("SELECT gift_message FROM orders WHERE id = $1", [n.order.id]);
    expect(row.rows[0].gift_message).toBeNull();
  });

  it("carries the gift options through the pending checkout of an online payment", async () => {
    const p = await priced("db-prod-4");
    const rzpOrder = `order_gift_${Date.now()}`;
    await pending.savePendingCheckout({
      razorpayOrderId: rzpOrder, customer, items: p.items, subtotal: p.subtotal, deliveryCharge: p.deliveryCharge,
      discount: p.discount, total: p.total, paymentMethod: "Online (Razorpay)", isGift: true, giftMessage: "For you", createdAt: Date.now(),
    });
    const saved = await pending.getPendingCheckout(rzpOrder);
    expect(saved?.isGift).toBe(true);
    expect(saved?.giftMessage).toBe("For you");
    const order = await svc.finalizeOnlineOrder(rzpOrder, `pay_gift_${Date.now()}`, "upi");
    expect(order?.isGift).toBe(true);
    expect(order?.giftMessage).toBe("For you");
    const row = await pool.query("SELECT is_gift, gift_message FROM orders WHERE id = $1", [order!.id]);
    expect(row.rows[0]).toEqual({ is_gift: true, gift_message: "For you" });
  });

  it("customer-facing order reads keep the gift message", async () => {
    const { order } = await svc.createOrderFromPriced({
      customer, priced: await priced(), paymentMethod: "Cash on Delivery", paymentStatus: "pending", isGift: true, giftMessage: "Hi", idempotencyKey: `gift-read-${Date.now()}`,
    });
    const asCustomer = await svc.getOrderWithHistory(order.id, "customer");
    expect(asCustomer?.isGift).toBe(true);
    expect(asCustomer?.giftMessage).toBe("Hi");
  });

  it("products are not gift ideas by default and the tag can be set and cleared", async () => {
    const before = await pool.query("SELECT COUNT(*)::int AS n FROM products WHERE is_gift_idea");
    expect(before.rows[0].n).toBe(0);
    const updated = await products.updateProductInDb("db-prod-5", { isGiftIdea: true });
    expect(updated?.isGiftIdea).toBe(true);
    expect((await products.getProductByIdFromDb("db-prod-5"))?.isGiftIdea).toBe(true);
    const cleared = await products.updateProductInDb("db-prod-5", { isGiftIdea: false });
    expect(cleared?.isGiftIdea).toBe(false);
    // An update that does not mention the tag leaves it alone
    await products.updateProductInDb("db-prod-5", { isGiftIdea: true });
    const other = await products.updateProductInDb("db-prod-5", { description: "tagged stays" });
    expect(other?.isGiftIdea).toBe(true);
    await products.updateProductInDb("db-prod-5", { isGiftIdea: false });
  });
});
