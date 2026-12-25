import { NextRequest, NextResponse } from "next/server";
import { consumePasswordReset, isPasswordResetValid } from "@/lib/password-resets";
import { setCustomerPassword } from "@/lib/customers-store";
import { updateSupabasePasswordForCustomer } from "@/lib/supabase/auth-sync";
import { rateLimitAsync } from "@/lib/rate-limit";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";

// POST /api/customers/reset  { token, password } -> sets a new password using a valid reset token
export async function POST(req: NextRequest) {
  try {
    const limited = await rateLimitAsync(req, "customer-reset", 10, 60 * 60_000);
    if (limited) return limited;

    const body = await req.json();
    const token = String(body.token || "");
    const password = typeof body.password === "string" ? body.password : "";

    // { token, check: true } only tells the page whether to show the form
    if (body.check) {
      return NextResponse.json({ success: await isPasswordResetValid(token) });
    }

    if (password.length < 6) {
      return NextResponse.json(
        { success: false, error: "Password must be at least 6 characters long." },
        { status: 400 }
      );
    }

    const entry = await consumePasswordReset(token);
    if (!entry) {
      return NextResponse.json(
        { success: false, error: "This reset link is invalid or has expired. Please request a new one." },
        { status: 400 }
      );
    }

    const ok = await setCustomerPassword(entry.customerId, password);
    if (!ok) {
      return NextResponse.json({ success: false, error: "Account not found." }, { status: 404 });
    }
    await updateSupabasePasswordForCustomer(entry.customerId, password);

    return NextResponse.json({ success: true, message: "Password updated. You can now log in." });
  } catch (error: any) {
    log.error("api.customers.reset", error, { message: "POST /api/customers/reset error" });
    return NextResponse.json({ success: false, error: "Could not reset the password." }, { status: 500 });
  }
}
