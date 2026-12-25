/**
 * Coupon visibility (migration 013): the public coupon list (no login) shows only coupons the admin
 * marked "Show in cart offers (public)". Private codes still apply when typed in.
 *
 *   TEST_DATABASE_URL=postgres://user:pass@127.0.0.1:5433/postgres npx vitest run src/__tests__/coupon-visibility.db.test.ts
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { isCouponPubliclyListed, normalizeCouponInput, type Coupon } from "../lib/coupons-store";

describe("Coupon visibility rules", () => {
  const base: Coupon = { id: "c1", code: "VIPONLY", discountType: "fixed", discountValue: 50, status: "Active", createdAt: 0 };

  it("lists a coupon only when it is public and currently offered", () => {
    expect(isCouponPubliclyListed(base)).toBe(false); // flag missing = private
    expect(isCouponPubliclyListed({ ...base, isPublic: false })).toBe(false);
    expect(isCouponPubliclyListed({ ...base, isPublic: true })).toBe(true);
    expect(isCouponPubliclyListed({ ...base, isPublic: true, status: "Inactive" })).toBe(false);
    expect(isCouponPubliclyListed({ ...base, isPublic: true, expiresAt: "2001-01-01T00:00:00.000Z" })).toBe(false);
    expect(isCouponPubliclyListed({ ...base, isPublic: true, usageLimit: 1, usedCount: 1 })).toBe(false);
  });

  it("only an explicit true makes a coupon public", () => {
    expect(normalizeCouponInput({ isPublic: true }).isPublic).toBe(true);
    expect(normalizeCouponInput({ isPublic: "true" }).isPublic).toBe(true);
    expect(normalizeCouponInput({ isPublic: false }).isPublic).toBe(false);
    expect(normalizeCouponInput({ isPublic: 1 }).isPublic).toBe(false);
    expect(normalizeCouponInput({ isPublic: "yes" }).isPublic).toBe(false);
    expect("isPublic" in normalizeCouponInput({ code: "abc" })).toBe(false);
  });
});

const URL = process.env.TEST_DATABASE_URL;
const d = URL ? describe : describe.skip;

d("Coupon visibility on PostgreSQL", () => {
  let pool: NonNullable<ReturnType<typeof import("../lib/db").getDbPool>>;
  let route: typeof import("../app/api/coupons/route");
  let adminCookie: string;
  let editorCookie: string;

  const CODES = ["VISPRIVATE", "VISPUBLIC", "VISLEGACY", "VISDEFAULT"];
  const cleanup = () => pool.query("DELETE FROM coupons WHERE code = ANY($1)", [CODES]);

  const get = (query = "", cookie?: string) =>
    route.GET(new NextRequest(`http://localhost/api/coupons${query}`, { headers: cookie ? { cookie } : {} }));
  const send = (method: "POST" | "PUT", body: unknown, cookie?: string) =>
    new NextRequest("http://localhost/api/coupons", {
      method,
      headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body),
    });
  const publicCodes = async (cookie?: string): Promise<string[]> => {
    const res = await get("", cookie);
    expect(res.status).toBe(200);
    return (await res.json()).coupons.map((c: { code: string }) => c.code);
  };

  beforeAll(async () => {
    process.env.DATABASE_URL = URL;
    pool = (await import("../lib/db")).getDbPool()!;
    route = await import("../app/api/coupons/route");
    const session = await import("../lib/session");
    adminCookie = `${session.ADMIN_COOKIE}=${session.createToken("admin", "owner-1", "owner@example.test", "owner")}`;
    editorCookie = `${session.ADMIN_COOKIE}=${session.createToken("admin", "editor-1", "editor@example.test", "content_editor")}`;
    await cleanup();
    await pool.query("DELETE FROM rate_limit_hits WHERE bucket LIKE '%coupon-check%'");
  });

  afterAll(async () => {
    await cleanup();
  });

  it("a coupon row written without the flag (as before migration 013) is private", async () => {
    await pool.query(
      "INSERT INTO coupons (id, code, discount_type, discount_value, min_order_value, status) VALUES ('c-vis-legacy', 'VISLEGACY', 'fixed', 10, 0, 'Active')"
    );
    expect(await publicCodes()).not.toContain("VISLEGACY");
  });

  it("a coupon created without ticking the box is private; the admin still sees it", async () => {
    const res = await route.POST(send("POST", { code: "VISDEFAULT", discountType: "fixed", discountValue: 10 }, adminCookie));
    expect(res.status).toBe(201);
    expect((await res.json()).coupon.isPublic).toBe(false);
    expect(await publicCodes()).not.toContain("VISDEFAULT");

    const adminList = (await (await get("", adminCookie)).json()).coupons as Coupon[];
    expect(adminList.find((c) => c.code === "VISDEFAULT")?.isPublic).toBe(false);
  });

  it("a private coupon is not in the public list but still applies by code", async () => {
    const created = await route.POST(
      send("POST", { code: "VISPRIVATE", discountType: "fixed", discountValue: 25, isPublic: false }, adminCookie)
    );
    expect(created.status).toBe(201);

    // no login, and an admin without coupons.manage, both get the public view
    expect(await publicCodes()).not.toContain("VISPRIVATE");
    expect(await publicCodes(editorCookie)).not.toContain("VISPRIVATE");

    // cart / checkout: GET ?code=
    const check = await (await get("?code=visprivate&subtotal=500")).json();
    expect(check).toMatchObject({ valid: true, discount: 25 });
    expect(check.coupon.code).toBe("VISPRIVATE");

    // POST {action: "validate"}
    const post = await (await route.POST(send("POST", { action: "validate", code: "VISPRIVATE", subtotal: 500 }))).json();
    expect(post).toMatchObject({ valid: true, discount: 25 });

    // what order pricing (priceCart) calls when the order is created
    const { validateCouponInDb } = await import("../lib/coupons-store");
    expect(await validateCouponInDb("VISPRIVATE", 500, [{ categorySlug: "any", lineTotal: 500 }])).toMatchObject({
      valid: true,
      discount: 25,
    });
  });

  it("a public coupon is listed, without usage counts or limits", async () => {
    const created = await route.POST(
      send("POST", { code: "VISPUBLIC", discountType: "percentage", discountValue: 10, usageLimit: 5, isPublic: true }, adminCookie)
    );
    expect(created.status).toBe(201);
    expect((await created.json()).coupon.isPublic).toBe(true);

    const list = (await (await get()).json()).coupons as Record<string, unknown>[];
    const listed = list.find((c) => c.code === "VISPUBLIC");
    expect(listed).toBeTruthy();
    expect(listed).not.toHaveProperty("usageLimit");
    expect(listed).not.toHaveProperty("usedCount");
    // nothing private rides along
    for (const code of ["VISPRIVATE", "VISLEGACY", "VISDEFAULT"]) expect(list.map((c) => c.code)).not.toContain(code);
  });

  it("the flag can be switched on and off by editing, and other edits leave it alone", async () => {
    const id = (await pool.query("SELECT id FROM coupons WHERE code = 'VISPRIVATE'")).rows[0].id;

    let res = await route.PUT(send("PUT", { id, isPublic: true }, adminCookie));
    expect(res.status).toBe(200);
    expect(await publicCodes()).toContain("VISPRIVATE");

    // status toggle from the list sends only {id, status}: visibility must not change
    res = await route.PUT(send("PUT", { id, status: "Inactive" }, adminCookie));
    expect((await res.json()).coupon.isPublic).toBe(true);
    expect(await publicCodes()).not.toContain("VISPRIVATE"); // inactive = not offered
    await route.PUT(send("PUT", { id, status: "Active" }, adminCookie));
    expect(await publicCodes()).toContain("VISPRIVATE");

    res = await route.PUT(send("PUT", { id, isPublic: false }, adminCookie));
    expect((await res.json()).coupon.isPublic).toBe(false);
    expect(await publicCodes()).not.toContain("VISPRIVATE");
    expect(await (await get("?code=VISPRIVATE&subtotal=500")).json()).toMatchObject({ valid: true, discount: 25 });
  });
});
