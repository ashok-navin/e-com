import crypto from "crypto";
import { invalidateCatalog } from "@/lib/catalog-cache";
import { NextRequest, NextResponse } from "next/server";
import { finalizeOnlineOrder } from "@/lib/order-service";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";

/**
 * Razorpay webhook. Creates the order even when the customer closes the browser right after paying.
 * Setup (Razorpay Dashboard > Settings > Webhooks):
 *   URL    https://<your-domain>/api/razorpay-webhook
 *   Events payment.captured, order.paid
 *   Secret the same value as RAZORPAY_WEBHOOK_SECRET in the server environment
 */
export async function POST(req: NextRequest) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json({ success: false, error: "Webhook is not configured." }, { status: 503 });
  }

  const raw = await req.text();
  const signature = req.headers.get("x-razorpay-signature") || "";
  const expected = crypto.createHmac("sha256", secret).update(raw).digest("hex");

  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return NextResponse.json({ success: false, error: "Invalid signature." }, { status: 400 });
  }

  try {
    const event = JSON.parse(raw);
    const type: string = event.event || "";

    if (type === "payment.captured" || type === "order.paid") {
      const payment = event.payload?.payment?.entity;
      const orderId: string | undefined = payment?.order_id || event.payload?.order?.entity?.id;
      const paymentId: string | undefined = payment?.id;

      if (orderId && paymentId) {
        const order = await finalizeOnlineOrder(orderId, paymentId, payment?.method);
        if (!order) {
          log.warn("api.razorpay-webhook", { message: `[razorpay-webhook] No pending checkout found for ${orderId} (payment ${paymentId})` });
        }
      }
    }
  } catch (err: any) {
    log.error("api.razorpay-webhook", err.message, { message: "[razorpay-webhook] processing error" });
    // 500 makes Razorpay retry later
    return NextResponse.json({ success: false }, { status: 500 });
  }

  invalidateCatalog();
  return NextResponse.json({ success: true });
}
