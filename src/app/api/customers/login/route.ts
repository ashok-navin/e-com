import { NextRequest, NextResponse } from "next/server";
import { verifyCustomerCredentialsInDb } from "@/lib/customers-store";
import { CUSTOMER_COOKIE, createToken, cookieOptions } from "@/lib/session";
import { rateLimitAsync, resetRateLimit } from "@/lib/rate-limit";
import { log } from "@/lib/logger";
import { syncCustomerToSupabaseAuth } from "@/lib/supabase/auth-sync";
import { CART_SID_COOKIE, mergeGuestCartIntoCustomer } from "@/lib/cart-store";
import { WISHLIST_SID_COOKIE, mergeGuestWishlistIntoCustomer } from "@/lib/wishlist-store";

export const dynamic = "force-dynamic";

// POST /api/customers/login -> Validate email/mobile and password, start a customer session
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const identifier = String(body.identifier || body.email || "").trim();
    const password = typeof body.password === "string" ? body.password : "";

    if (!identifier) {
      return NextResponse.json(
        { success: false, error: "Please enter your email address or mobile number." },
        { status: 400 }
      );
    }

    if (!password) {
      return NextResponse.json(
        { success: false, error: "Please enter your password." },
        { status: 400 }
      );
    }

    // 8 attempts per IP + account per 15 minutes
    const limited = await rateLimitAsync(req, "customer-login", 8, 15 * 60_000, identifier.toLowerCase());
    if (limited) return limited;

    const verification = await verifyCustomerCredentialsInDb(identifier, password);

    if (!verification.success || !verification.customer) {
      return NextResponse.json(
        { success: false, error: verification.error },
        { status: 401 }
      );
    }

    resetRateLimit(req, "customer-login", identifier.toLowerCase());

    await syncCustomerToSupabaseAuth({
      customer: verification.customer,
      plainPassword: password,
      signInSession: true,
    });
    await Promise.all([
      mergeGuestCartIntoCustomer(req.cookies.get(CART_SID_COOKIE)?.value, verification.customer.id),
      mergeGuestWishlistIntoCustomer(req.cookies.get(WISHLIST_SID_COOKIE)?.value, verification.customer.id),
    ]);

    const res = NextResponse.json({
      success: true,
      message: "Login successful!",
      customer: verification.customer,
    });
    res.cookies.set(
      CUSTOMER_COOKIE,
      createToken("customer", verification.customer.id, verification.customer.email),
      cookieOptions("customer")
    );
    return res;
  } catch (error: any) {
    log.error("api.customers.login", error, { message: "POST /api/customers/login error" });
    return NextResponse.json({ success: false, error: "Login failed. Please try again." }, { status: 500 });
  }
}
