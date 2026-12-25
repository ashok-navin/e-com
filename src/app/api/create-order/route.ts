import { NextRequest, NextResponse } from "next/server";
import { getRazorpayClient } from "@/lib/razorpay";
import { parseCartLines, priceCart } from "@/lib/pricing";
import { savePendingCheckout } from "@/lib/pending-checkouts";
import { validateCustomerDetails, validateGiftOptions } from "@/lib/validation";
import { rateLimitAsync } from "@/lib/rate-limit";
import { getCustomerSession } from "@/lib/session";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";

// POST /api/create-order
// Body: { customer, items:[{id,quantity,weight}], couponCode?, paymentMethod?, expectedTotal? }
// The amount is computed on the server from the database prices; the browser cannot choose it.
export async function POST(req: NextRequest) {
  try {
    const limited = await rateLimitAsync(req, "create-order", 20, 60 * 60_000);
    if (limited) return limited;

    const body = await req.json();

    const details = validateCustomerDetails(body.customer);
    if (!details.ok) {
      return NextResponse.json({ success: false, error: details.error }, { status: 400 });
    }

    const gift = validateGiftOptions(body.isGift, body.giftMessage);
    if (!gift.ok) return NextResponse.json({ success: false, error: gift.error }, { status: 400 });

    const lines = parseCartLines(body.items);
    if (!lines) {
      return NextResponse.json({ success: false, error: "Your cart is empty or invalid." }, { status: 400 });
    }

    const priced = await priceCart(
      lines,
      typeof body.couponCode === "string" ? body.couponCode : undefined,
      details.customer.email
    );
    if (!priced.ok) {
      return NextResponse.json({ success: false, error: priced.error }, { status: 400 });
    }

    // The price the shopper saw must match what we will charge
    const expected = Number(body.expectedTotal);
    if (Number.isFinite(expected) && Math.round(expected) !== Math.round(priced.total)) {
      return NextResponse.json(
        {
          success: false,
          error: `Prices were updated. The new total is ₹${priced.total}. Please review your cart and try again.`,
          total: priced.total,
        },
        { status: 409 }
      );
    }

    const amount = Math.round(priced.total * 100); // paise
    if (amount < 100) {
      return NextResponse.json(
        { success: false, error: "Amount must be at least ₹1 (100 paise)" },
        { status: 400 }
      );
    }

    const razorpay = getRazorpayClient();
    const order = await razorpay.orders.create({
      amount,
      currency: "INR",
      receipt: `rcpt_${Date.now()}`,
    });

    await savePendingCheckout({
      razorpayOrderId: order.id,
      customer: details.customer,
      items: priced.items,
      subtotal: priced.subtotal,
      deliveryCharge: priced.deliveryCharge,
      discount: priced.discount,
      couponCode: priced.couponCode,
      total: priced.total,
      paymentMethod: typeof body.paymentMethod === "string" ? body.paymentMethod.slice(0, 50) : "Online (Razorpay)",
      customerId: getCustomerSession(req)?.sub,
      ...(gift.isGift ? { isGift: true, giftMessage: gift.giftMessage ?? undefined } : {}),
      createdAt: Date.now(),
    });

    return NextResponse.json({
      success: true,
      order_id: order.id,
      amount: order.amount,
      currency: order.currency,
      total: priced.total,
      key_id: process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
    });
  } catch (error: any) {
    log.error("api.create-order", error, { message: "POST /api/create-order error" });
    if (error?.statusCode === 401) {
      return NextResponse.json(
        { success: false, error: "Payment gateway authentication failed. Please contact the store." },
        { status: 401 }
      );
    }
    return NextResponse.json(
      { success: false, error: error?.error?.description || "Could not start the payment. Please try again." },
      { status: 500 }
    );
  }
}
