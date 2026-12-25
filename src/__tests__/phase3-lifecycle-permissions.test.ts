import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import {
  allowedNextStatuses,
  canTransition,
  canTransitionPayment,
  initialStatusFor,
  normalizeOrderStatus,
  normalizePaymentStatus,
  restocksOnCancel,
} from "../lib/order-lifecycle";
import {
  ADMIN_ROLES,
  hasPermission,
  normalizeRole,
  requiredApiPermission,
  requiredPagePermission,
} from "../lib/permissions";
import { generateOrderId } from "../lib/order-service";

describe("Order lifecycle rules", () => {
  it("allows the forward journey and cancellation only before dispatch", () => {
    expect(canTransition("placed", "confirmed")).toBe(true);
    expect(canTransition("processing", "shipped")).toBe(true);
    expect(canTransition("shipped", "delivered")).toBe(true);
    expect(canTransition("placed", "cancelled")).toBe(true);
    expect(canTransition("shipped", "cancelled")).toBe(false);
    expect(canTransition("delivered", "processing")).toBe(false);
    expect(canTransition("cancelled", "placed")).toBe(false);
    expect(allowedNextStatuses("delivered")).toEqual([]);
  });

  it("restocks only when cancelling before dispatch", () => {
    expect(restocksOnCancel("placed")).toBe(true);
    expect(restocksOnCancel("processing")).toBe(true);
    expect(restocksOnCancel("shipped")).toBe(false);
  });

  it("guards payment transitions (no silent paid, refunds only after payment)", () => {
    expect(canTransitionPayment("pending", "paid")).toBe(true);
    expect(canTransitionPayment("pending", "refunded")).toBe(false);
    expect(canTransitionPayment("paid", "refund_pending")).toBe(true);
    expect(canTransitionPayment("refunded", "paid")).toBe(false);
  });

  it("starts verified online payments as confirmed and COD as placed", () => {
    expect(initialStatusFor("paid")).toBe("confirmed");
    expect(initialStatusFor("pending")).toBe("placed");
  });

  it("normalises legacy free-text statuses", () => {
    expect(normalizeOrderStatus("Processing")).toBe("processing");
    expect(normalizeOrderStatus("Shipped")).toBe("shipped");
    expect(normalizeOrderStatus("Out for delivery")).toBe("out_for_delivery");
    expect(normalizeOrderStatus("Canceled")).toBe("cancelled");
    expect(normalizePaymentStatus("Paid")).toBe("paid");
    expect(normalizePaymentStatus("weird")).toBe("pending");
  });

  it("generates readable, unique order numbers", () => {
    // 32^5 ≈ 33.5M numbers per day. 300 draws collide with ~0.1% probability, so allow one repeat;
    // a real collision is retried by createOrderInDb (orders_pkey), see orders.db.test.ts.
    const ids = new Set(Array.from({ length: 300 }, () => generateOrderId(new Date("2026-12-01T10:00:00Z"))));
    expect(ids.size).toBeGreaterThanOrEqual(299);
    for (const id of Array.from(ids).slice(0, 5)) expect(id).toMatch(/^DB-261201-[2-9A-HJ-NP-Z]{5}$/);
  });
});

describe("Admin roles & permissions", () => {
  it("gives every permission to the Owner only for user management", () => {
    expect(hasPermission("owner", "users.manage")).toBe(true);
    expect(hasPermission("admin", "users.manage")).toBe(false);
    expect(hasPermission("admin", "settings.manage")).toBe(true);
  });

  it("keeps least privilege for staff roles", () => {
    expect(hasPermission("order_staff", "orders.manage")).toBe(true);
    expect(hasPermission("order_staff", "catalog.manage")).toBe(false);
    expect(hasPermission("order_staff", "settings.manage")).toBe(false);
    expect(hasPermission("content_editor", "orders.view")).toBe(false);
    expect(hasPermission("content_editor", "ai.approve")).toBe(false);
    expect(hasPermission("manager", "ai.approve")).toBe(true);
    expect(hasPermission("manager", "customers.view")).toBe(false);
  });

  it("maps unknown roles to the least access and legacy super_admin to owner", () => {
    expect(normalizeRole("super_admin")).toBe("owner");
    expect(normalizeRole("hacker")).toBe("order_staff");
    expect(ADMIN_ROLES).toContain("owner");
  });

  it("maps API calls and pages to permissions", () => {
    expect(requiredApiPermission("/api/orders", "PUT")).toBe("orders.manage");
    expect(requiredApiPermission("/api/orders", "GET")).toBe("orders.view");
    expect(requiredApiPermission("/api/products", "POST")).toBe("catalog.manage");
    expect(requiredApiPermission("/api/products", "GET")).toBeNull();
    expect(requiredApiPermission("/api/admin/ai-studio/approve", "POST")).toBe("ai.approve");
    expect(requiredApiPermission("/api/admin/users", "GET")).toBe("users.manage");
    expect(requiredApiPermission("/api/admin/dashboard", "GET")).toBe("dashboard.view");
    expect(requiredApiPermission("/api/admin/nav-counts", "GET")).toBe("orders.view");
    expect(requiredPagePermission("/admin/settings")).toBe("settings.manage");
    expect(requiredPagePermission("/admin/products/edit/x")).toBe("catalog.manage");
    expect(requiredPagePermission("/admin/dashboard")).toBeNull();
  });
});

describe("Middleware enforces roles", () => {
  async function call(method: string, pathname: string, role?: string) {
    const { middleware } = await import("../middleware");
    const { createToken, ADMIN_COOKIE } = await import("../lib/session");
    const headers = new Headers();
    if (role) headers.set("cookie", `${ADMIN_COOKIE}=${createToken("admin", "staff@example.test", "staff@example.test", role as never)}`);
    return middleware(new NextRequest(new URL(pathname, "http://localhost"), { method, headers }));
  }

  it("returns 403 when the role lacks the permission", async () => {
    const res = await call("PUT", "/api/products", "order_staff");
    expect(res.status).toBe(403);
  });

  it("lets a permitted role through", async () => {
    const res = await call("PUT", "/api/orders", "order_staff");
    expect(res.status).not.toBe(401);
    expect(res.status).not.toBe(403);
  });

  it("guards the dashboard figures and the sidebar order count", async () => {
    expect((await call("GET", "/api/admin/dashboard", "content_editor")).status).not.toBe(403);
    expect((await call("GET", "/api/admin/nav-counts", "content_editor")).status).toBe(403);
    expect((await call("GET", "/api/admin/nav-counts", "order_staff")).status).not.toBe(403);
    expect((await call("GET", "/api/admin/nav-counts")).status).toBe(401);
  });

  it("redirects admin pages the role cannot open", async () => {
    const res = await call("GET", "/admin/settings", "content_editor");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toContain("/admin/dashboard?denied=1");
  });
});
