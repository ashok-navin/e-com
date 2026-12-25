import { NextRequest, NextResponse } from "next/server";
import { getPendingCheckout } from "@/lib/pending-checkouts";
import { orderAccessToken } from "@/lib/session";
import { rateLimitAsync } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

// GET /api/orders/status?razorpay_order_id=order_xxx
// Lets the checkout page recover when the payment was taken but its own confirmation call failed:
// the Razorpay webhook may still have created the order. Needs the (unguessable) Razorpay order id.
export async function GET(req: NextRequest) {
  const limited = await rateLimitAsync(req, "order-status", 60, 10 * 60_000);
  if (limited) return limited;
  const rzpOrderId = new URL(req.url).searchParams.get("razorpay_order_id") || "";
  if (!/^order_[A-Za-z0-9]{6,40}$/.test(rzpOrderId)) {
    return NextResponse.json({ success: false, error: "Invalid payment reference." }, { status: 400 });
  }
  const pending = await getPendingCheckout(rzpOrderId);
  if (!pending) return NextResponse.json({ success: true, state: "unknown" });
  if (pending.orderId) {
    return NextResponse.json({
      success: true,
      state: "confirmed",
      orderId: pending.orderId,
      accessToken: orderAccessToken(pending.orderId),
    });
  }
  return NextResponse.json({ success: true, state: "awaiting_confirmation" });
}
