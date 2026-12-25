import { NextRequest, NextResponse } from "next/server";
import {
  getAllCouponsFromDb,
  addCouponToDb,
  updateCouponInDb,
  deleteCouponFromDb,
  validateCouponInDb,
  toPublicCoupon,
  isCouponPubliclyListed,
  getCouponRedemptionCount,
} from "@/lib/coupons-store";
import { parseCartLines, resolveLines } from "@/lib/pricing";
import { getAdminSession } from "@/lib/session";
import { hasPermission } from "@/lib/permissions";
import { rateLimitAsync } from "@/lib/rate-limit";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** Shape of a validation result sent to the browser: never includes usage counts or limits. */
function publicValidation(result: Awaited<ReturnType<typeof validateCouponInDb>>) {
  return {
    success: result.valid,
    valid: result.valid,
    discount: result.discount,
    coupon: result.coupon ? toPublicCoupon(result.coupon) : undefined,
    error: result.error,
  };
}

/**
 * Validates a coupon against a cart. When `items` ("id:qty:weight,id:qty,...") is supplied the discount is computed
 * from real server prices (and category rules apply); otherwise only the given subtotal is used.
 */
async function validateForCart(code: string, subtotal: number, itemsParam: string | null | undefined) {
  if (itemsParam) {
    const lines = parseCartLines(
      itemsParam
        .split(",")
        .map((part) => {
          const [id, qty, ...weight] = part.split(":");
          return {
            id: safeDecode(id || ""),
            quantity: Number(qty),
            weight: weight.length ? safeDecode(weight.join(":")) : undefined,
          };
        })
    );
    if (lines) {
      const resolved = await resolveLines(lines);
      if (resolved.ok) {
        const realSubtotal = resolved.items.reduce((sum, l) => sum + l.lineTotal, 0);
        return validateCouponInDb(
          code,
          realSubtotal,
          resolved.items.map((l) => ({ categorySlug: l.categorySlug, lineTotal: l.lineTotal }))
        );
      }
    }
  }
  return validateCouponInDb(code, subtotal);
}

/** Admins with coupons.manage see full coupon records (usage counts, limits); everyone else gets the public view. */
function isCouponAdmin(req: NextRequest): boolean {
  const admin = getAdminSession(req);
  return Boolean(admin && hasPermission(admin.adminRole, "coupons.manage"));
}

// GET /api/coupons?code=...&subtotal=...&items=... -> validate a code (public)
// GET /api/coupons -> shoppers: coupons marked public and currently on offer (public fields only); coupon admins: everything
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const code = searchParams.get("code");
    const subtotalStr = searchParams.get("subtotal");

    if (code) {
      const limited = await rateLimitAsync(req, "coupon-check", 60, 10 * 60_000);
      if (limited) return limited;

      const subtotal = subtotalStr ? Number(subtotalStr) : 0;
      const result = await validateForCart(code, subtotal, searchParams.get("items"));
      return NextResponse.json(publicValidation(result));
    }

    const all = await getAllCouponsFromDb();
    if (isCouponAdmin(req)) {
      return NextResponse.json({ success: true, coupons: all });
    }
    // Private codes (isPublic false) still apply when typed in, but are never listed here
    const coupons = all.filter((c) => isCouponPubliclyListed(c)).map(toPublicCoupon);
    return NextResponse.json({ success: true, coupons });
  } catch (error: any) {
    log.error("api.coupons", error, { message: "GET /api/coupons error" });
    return NextResponse.json({ success: false, error: "Could not check the coupon." }, { status: 500 });
  }
}

// POST /api/coupons -> validate a coupon (public, action "validate") OR create a coupon (admin)
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    if (body.action === "validate") {
      const limited = await rateLimitAsync(req, "coupon-check", 60, 10 * 60_000);
      if (limited) return limited;
      const result = await validateCouponInDb(body.code, Number(body.subtotal) || 0);
      return NextResponse.json(publicValidation(result));
    }

    if (!isCouponAdmin(req)) {
      return NextResponse.json({ success: false, error: "Unauthorized." }, { status: 401 });
    }

    // usedCount is maintained by the order service only; normalizeCouponInput drops it
    const result = await addCouponToDb(body);
    if (!result.success) {
      return NextResponse.json({ success: false, error: result.error }, { status: 400 });
    }
    return NextResponse.json({ success: true, coupon: result.coupon }, { status: 201 });
  } catch (error: any) {
    log.error("api.coupons", error, { message: "POST /api/coupons error" });
    return NextResponse.json({ success: false, error: "Could not save the coupon." }, { status: 500 });
  }
}

// PUT /api/coupons {id, ...fields} -> update coupon details or status (middleware requires coupons.manage)
export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    if (!body.id) {
      return NextResponse.json({ success: false, error: "Coupon ID is required." }, { status: 400 });
    }

    const result = await updateCouponInDb(String(body.id), body);
    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error || "Could not update the coupon." },
        { status: result.notFound ? 404 : 400 }
      );
    }
    return NextResponse.json({ success: true, coupon: result.coupon });
  } catch (error: any) {
    log.error("api.coupons", error, { message: "PUT /api/coupons error" });
    return NextResponse.json({ success: false, error: "Could not update the coupon." }, { status: 500 });
  }
}

// DELETE /api/coupons?id=... -> delete a coupon that was never used (otherwise 409: deactivate instead)
export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ success: false, error: "Coupon ID is required." }, { status: 400 });
    }

    const result = await deleteCouponFromDb(id);
    if (!result.deleted) {
      const status = result.code === "has_redemptions" ? 409 : 404;
      const redemptions = result.code === "has_redemptions" ? await getCouponRedemptionCount(id) : undefined;
      return NextResponse.json({ success: false, error: result.error, code: result.code, redemptions }, { status });
    }

    return NextResponse.json({ success: true, message: "Coupon deleted." });
  } catch (error: any) {
    log.error("api.coupons", error, { message: "DELETE /api/coupons error" });
    return NextResponse.json({ success: false, error: "Could not delete the coupon." }, { status: 500 });
  }
}
