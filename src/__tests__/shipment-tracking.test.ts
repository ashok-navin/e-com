/**
 * Shipment tracking: validation / sanitising rules shared by the admin form and PUT /api/orders,
 * the shipped email block, and the permission rule on the write route.
 */
import { describe, expect, it } from "vitest";
import {
  applyShipmentChange,
  describeShipment,
  safeTrackingUrl,
  shipmentEditable,
  shipmentVisible,
  validateShipmentInput,
} from "../lib/shipment";
import { renderOrderEmail } from "../lib/order-emails";
import { hasPermission, requiredApiPermission } from "../lib/permissions";
import type { Order } from "../types";

function ok(raw: unknown) {
  const r = validateShipmentInput(raw);
  if (!r.ok) throw new Error(r.error);
  return r.shipment;
}
function err(raw: unknown): string {
  const r = validateShipmentInput(raw);
  if (r.ok) throw new Error("expected a validation error");
  return r.error;
}

describe("validateShipmentInput", () => {
  it("accepts free-text courier, tracking number and http(s) link, trimming whitespace", () => {
    expect(ok({ courierName: "  Test   Courier Co ", trackingNumber: " AWB-123/45 ", trackingUrl: " https://track.example.test/p?awb=AWB-123 " })).toEqual({
      courierName: "Test Courier Co",
      trackingNumber: "AWB-123/45",
      trackingUrl: "https://track.example.test/p?awb=AWB-123",
    });
    expect(ok({ trackingUrl: "http://track.example.test/x" }).trackingUrl).toBe("http://track.example.test/x");
  });

  it("treats every field as optional: missing keys are left alone, empty values clear", () => {
    expect(ok({})).toEqual({});
    expect(ok({ courierName: "", trackingNumber: "   ", trackingUrl: null })).toEqual({ courierName: null, trackingNumber: null, trackingUrl: null });
    expect(ok({ trackingNumber: "123" })).toEqual({ trackingNumber: "123" });
  });

  it("rejects links that are not plain http/https", () => {
    for (const bad of [
      "javascript:alert(1)",
      "JaVaScRiPt:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "ftp://track.example.test/x",
      "//track.example.test/x",
      "track.example.test/x",
      "https://user:pass@track.example.test/x",
      "https://track.example.test/x y",
      'https://track.example.test/"onmouseover="x',
      "https://track.example.test/<b>",
      `https://track.example.test/${"a".repeat(600)}`,
    ]) {
      expect(err({ trackingUrl: bad }), bad).toMatch(/Tracking link/);
      expect(safeTrackingUrl(bad), bad).toBeNull();
    }
  });

  it("strips control characters and rejects markup and over-long values", () => {
    expect(ok({ courierName: "Test\u0000 Courier\r\n\u200BCo" }).courierName).toBe("Test Courier Co");
    expect(err({ courierName: "<img src=x>" })).toMatch(/Courier name/);
    expect(err({ courierName: "x".repeat(81) })).toMatch(/too long/);
    expect(err({ trackingNumber: "x".repeat(61) })).toMatch(/too long/);
    expect(err({ trackingNumber: "AWB<script>" })).toMatch(/Tracking number/);
    expect(err({ trackingNumber: "AWB'; DROP TABLE orders;--" })).toMatch(/Tracking number/);
  });

  it("rejects values of the wrong type", () => {
    expect(err("AWB1")).toMatch(/not valid/);
    expect(err(["AWB1"])).toMatch(/not valid/);
    expect(err(null)).toMatch(/not valid/);
    expect(err({ courierName: 5 })).toMatch(/not valid/);
    expect(err({ trackingUrl: { href: "https://x.test" } })).toMatch(/not valid/);
  });
});

describe("shipment helpers", () => {
  it("is editable only while shipped or out for delivery, visible from dispatch onwards", () => {
    expect((["placed", "confirmed", "processing", "shipped", "out_for_delivery", "delivered", "cancelled"] as const).filter(shipmentEditable)).toEqual([
      "shipped",
      "out_for_delivery",
    ]);
    expect(shipmentVisible("delivered")).toBe(true);
    expect(shipmentVisible("processing")).toBe(false);
    expect(shipmentVisible("cancelled")).toBe(false);
  });

  it("detects real changes only", () => {
    const cur = { courierName: "A", trackingNumber: "1" };
    expect(applyShipmentChange(cur, {}).changed).toBe(false);
    expect(applyShipmentChange(cur, { courierName: "A", trackingNumber: "1", trackingUrl: null }).changed).toBe(false);
    const r = applyShipmentChange(cur, { trackingNumber: null, trackingUrl: "https://t.example.test/" });
    expect(r.changed).toBe(true);
    expect(r.next).toEqual({ courierName: "A", trackingNumber: undefined, trackingUrl: "https://t.example.test/" });
  });

  it("describes the details for the status history", () => {
    expect(describeShipment({ courierName: "A", trackingNumber: "1" })).toBe("Shipment details — Courier: A · Tracking number: 1");
    expect(describeShipment({})).toBe("Shipment details removed.");
  });
});

describe("shipped email", () => {
  const base: Order = {
    id: "DB-TEST-1",
    date: "",
    createdAt: 0,
    customer: { fullName: "Test Buyer", email: "buyer@example.test", phone: "9000000001", address: "1 Test Street" },
    items: [{ id: "p1", name: "Item", price: 100, quantity: 1, image: "" }],
    subtotal: 100,
    deliveryCharge: 0,
    discount: 0,
    totalAmount: 100,
    paymentMethod: "Cash on Delivery",
    paymentStatus: "pending",
    status: "shipped",
    history: [
      { toStatus: "placed", actor: "customer", customerVisible: true, at: "2026-01-01T00:00:00.000Z" },
      { fromStatus: "placed", toStatus: "shipped", actor: "staff", customerVisible: true, at: "2026-01-02T00:00:00.000Z" },
    ],
  } as Order;

  it("includes courier, tracking number and a safe Track shipment link", () => {
    const { html } = renderOrderEmail(
      { ...base, courierName: "Test <Courier>", trackingNumber: "AWB-1", trackingUrl: "https://track.example.test/p?a=1&b=2" },
      "shipped"
    );
    expect(html).toContain("Test &lt;Courier&gt;");
    expect(html).toContain("AWB-1");
    expect(html).toContain('<a href="https://track.example.test/p?a=1&amp;b=2" target="_blank" rel="noopener noreferrer"');
    expect(html).toContain("Track shipment");
  });

  it("shows nothing when no details were recorded, and never links an unsafe URL", () => {
    expect(renderOrderEmail(base, "shipped").html).not.toContain("Track shipment");
    expect(renderOrderEmail(base, "shipped").html).not.toContain("Courier");
    const unsafe = renderOrderEmail({ ...base, courierName: "A", trackingUrl: "javascript:alert(1)" }, "shipped").html;
    expect(unsafe).not.toContain("javascript:");
    expect(unsafe).not.toContain("Track shipment");
    // Not part of emails for stages before dispatch
    expect(renderOrderEmail({ ...base, courierName: "A" }, "confirmed").html).not.toContain("Courier");
  });
});

describe("permissions for shipment edits", () => {
  it("PUT /api/orders needs orders.manage, which view-only roles do not have", () => {
    expect(requiredApiPermission("/api/orders", "PUT")).toBe("orders.manage");
    expect(hasPermission("order_staff", "orders.manage")).toBe(true);
    expect(hasPermission("content_editor", "orders.manage")).toBe(false);
    expect(hasPermission("manager", "orders.manage")).toBe(false);
  });
});
