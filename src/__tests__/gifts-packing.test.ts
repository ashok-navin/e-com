import { describe, expect, it } from "vitest";
import { GIFT_MESSAGE_MAX, sanitizeGiftMessage, validateGiftOptions } from "../lib/validation";
import { computePriceBands, parsePriceRange, priceInRange, roundToCleanNumber } from "../lib/price-bands";
import { buildPackingSlip } from "../lib/packing-slip";
import { requiredPagePermission, hasPermission } from "../lib/permissions";
import type { Order } from "../types";

describe("gift options validation", () => {
  it("is not a gift unless explicitly true, and then drops any message", () => {
    expect(validateGiftOptions(undefined, "hello")).toEqual({ ok: true, isGift: false, giftMessage: null });
    expect(validateGiftOptions(false, "hello")).toEqual({ ok: true, isGift: false, giftMessage: null });
    expect(validateGiftOptions("yes", "hello")).toEqual({ ok: true, isGift: false, giftMessage: null });
  });

  it("accepts a gift with no message or a message of up to 200 characters", () => {
    expect(validateGiftOptions(true, undefined)).toEqual({ ok: true, isGift: true, giftMessage: null });
    expect(validateGiftOptions(true, "   ")).toEqual({ ok: true, isGift: true, giftMessage: null });
    const max = "a".repeat(GIFT_MESSAGE_MAX);
    expect(validateGiftOptions(true, max)).toEqual({ ok: true, isGift: true, giftMessage: max });
  });

  it("rejects a message over 200 characters or of the wrong type", () => {
    expect(validateGiftOptions(true, "a".repeat(GIFT_MESSAGE_MAX + 1)).ok).toBe(false);
    expect(validateGiftOptions(true, 42).ok).toBe(false);
    expect(validateGiftOptions(true, { x: 1 }).ok).toBe(false);
  });

  it("removes control characters, keeps line breaks, trims", () => {
    expect(sanitizeGiftMessage("  Happy\u0000 birthday\u0007!\r\n\r\n\r\n\r\nLove, A  ")).toBe("Happy birthday!\n\nLove, A");
  });

  it("keeps markup as plain text (it is escaped when rendered, never executed)", () => {
    const r = validateGiftOptions(true, "<script>alert(1)</script>");
    expect(r.ok && r.giftMessage).toBe("<script>alert(1)</script>");
  });
});

describe("price bands", () => {
  it("returns no bands for fewer than 2 products or a single price", () => {
    expect(computePriceBands([])).toEqual([]);
    expect(computePriceBands([99])).toEqual([]);
    expect(computePriceBands([99, 99, 99])).toEqual([]);
  });

  it("rounds cut points to clean numbers", () => {
    expect(roundToCleanNumber(340)).toBe(350);
    expect(roundToCleanNumber(87)).toBe(85);
    expect(roundToCleanNumber(1234)).toBe(1000);
    expect(roundToCleanNumber(12)).toBe(12);
  });

  it("covers every price exactly once and never returns an empty band", () => {
    const sets = [
      [99, 99, 99, 180, 380],
      [49, 79, 99, 149, 199, 249, 349, 499, 799, 1299, 2499],
      [120, 125],
      [10, 5000],
      [99, 99, 99, 99, 100],
    ];
    for (const prices of sets) {
      const bands = computePriceBands(prices);
      if (bands.length === 0) continue;
      expect(bands.length).toBeGreaterThanOrEqual(2);
      expect(bands.length).toBeLessThanOrEqual(4);
      for (const b of bands) {
        expect(b.count).toBeGreaterThan(0);
        expect(prices.filter((p) => priceInRange(p, b)).length).toBe(b.count);
      }
      expect(bands.reduce((n, b) => n + b.count, 0)).toBe(prices.length);
      expect(bands[bands.length - 1].max).toBeNull();
      // contiguous
      for (let i = 1; i < bands.length; i++) expect(bands[i].min).toBe(bands[i - 1].max);
    }
  });

  it("builds clean bands for a realistic spread", () => {
    const bands = computePriceBands([99, 99, 99, 180, 380, 450, 650, 900]);
    expect(bands.map((b) => b.min)).toEqual(expect.arrayContaining([0]));
    for (const b of bands.slice(1)) expect(b.min % 5).toBe(0);
  });

  it("parses the URL range safely", () => {
    expect(parsePriceRange("100", "300")).toEqual({ min: 100, max: 300 });
    expect(parsePriceRange(undefined, "300")).toEqual({ min: 0, max: 300 });
    expect(parsePriceRange("500", undefined)).toEqual({ min: 500, max: null });
    expect(parsePriceRange("abc", "-5")).toBeNull();
    expect(parsePriceRange("300", "100")).toBeNull();
    expect(parsePriceRange(undefined, undefined)).toBeNull();
    expect(parsePriceRange(["100", "x"], "200")).toEqual({ min: 100, max: 200 });
  });
});

const baseOrder: Order = {
  id: "DB-261216-ABCDE",
  date: "16 Dec 2026, 10:00 am",
  createdAt: 0,
  customer: {
    fullName: "Asha Rao",
    email: "asha@example.test",
    phone: "9000000001",
    address: "1 Test Street, Chennai",
    shipping: { line1: "1 Test Street", city: "Chennai", state: "Tamil Nadu", pincode: "600001" },
  },
  items: [{ id: "p1", name: "Neem comb", price: 99, quantity: 2 }],
  subtotal: 198,
  deliveryCharge: 40,
  discount: 0,
  totalAmount: 238,
  paymentMethod: "Cash on Delivery",
  paymentStatus: "pending",
  status: "placed",
};

describe("packing slip data", () => {
  it("shows prices and the COD amount for a normal COD order", () => {
    const s = buildPackingSlip(baseOrder, null);
    expect(s.storeName).toBe("Dr Beppy's");
    expect(s.showPrices).toBe(true);
    expect(s.totals?.total).toBe(238);
    expect(s.codAmount).toBe(238);
    expect(s.totalPieces).toBe(2);
  });

  it("hides item prices and totals on a gift order but keeps the message", () => {
    const s = buildPackingSlip({ ...baseOrder, isGift: true, giftMessage: "Happy birthday" }, null);
    expect(s.showPrices).toBe(false);
    expect(s.totals).toBeNull();
    expect(s.giftMessage).toBe("Happy birthday");
  });

  it("has no collect amount for paid or cancelled orders", () => {
    expect(buildPackingSlip({ ...baseOrder, paymentMethod: "UPI", paymentStatus: "paid" }, null).codAmount).toBeNull();
    expect(buildPackingSlip({ ...baseOrder, status: "cancelled" }, null).codAmount).toBeNull();
    expect(buildPackingSlip({ ...baseOrder, paymentStatus: "paid" }, null).codAmount).toBeNull();
  });

  it("lists store contact details only when set in store settings", () => {
    expect(buildPackingSlip(baseOrder, { storePhone: "", storeEmail: " ", storeAddress: "" }).contactLines).toEqual([]);
    expect(buildPackingSlip(baseOrder, { storePhone: "044 1234", storeEmail: "", storeAddress: "" }).contactLines).toEqual(["044 1234"]);
  });
});

describe("packing slip page access", () => {
  it("needs orders.manage, so view-only roles are redirected", () => {
    expect(requiredPagePermission("/admin/orders/DB-261216-ABCDE/packing-slip")).toBe("orders.manage");
    expect(requiredPagePermission("/admin/orders/DB-261216-ABCDE/packing-slip/")).toBe("orders.manage");
    expect(requiredPagePermission("/admin/orders")).toBe("orders.view");
    expect(hasPermission("order_staff", "orders.manage")).toBe(true);
    expect(hasPermission("manager", "orders.manage")).toBe(false);
    expect(hasPermission("content_editor", "orders.manage")).toBe(false);
  });
});
