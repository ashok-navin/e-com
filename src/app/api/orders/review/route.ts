import { NextRequest, NextResponse } from "next/server";
import { verifyOrderAccessToken } from "@/lib/session";
import { getOrderWithHistory } from "@/lib/order-service";
import { getReviewableItems, publicReviewerName, submitOrderReview } from "@/lib/reviews-store";
import { rateLimitAsync } from "@/lib/rate-limit";
import { invalidateCatalog } from "@/lib/catalog-cache";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";

// Customer reviews written from the order page. Access: the signed order token only
// (the same one the confirmation page and emails carry). Reviews are stored as "pending" for admin moderation.
const NOT_FOUND = () => NextResponse.json({ success: false, error: "We couldn't find that order." }, { status: 404 });

// GET /api/orders/review?id=...&t=<token>  ->  which products of a delivered order can be reviewed
export async function GET(req: NextRequest) {
  const limited = await rateLimitAsync(req, "order-review-read", 120, 10 * 60_000);
  if (limited) return limited;
  const { searchParams } = new URL(req.url);
  const id = (searchParams.get("id") || "").trim();
  if (!id || !verifyOrderAccessToken(id, searchParams.get("t"))) return NOT_FOUND();
  const state = await getReviewableItems(id);
  if (!state) return NOT_FOUND();
  return NextResponse.json({ success: true, delivered: state.delivered, items: state.delivered ? state.items : [] });
}

// POST /api/orders/review  { id, t, productId, rating, comment }
export async function POST(req: NextRequest) {
  const limited = await rateLimitAsync(req, "order-review-submit", 20, 60 * 60_000);
  if (limited) return limited;
  try {
    const body = await req.json().catch(() => null);
    const id = typeof body?.id === "string" ? body.id.trim() : "";
    if (!id || !verifyOrderAccessToken(id, typeof body?.t === "string" ? body.t : null)) return NOT_FOUND();
    const order = await getOrderWithHistory(id, "customer");
    if (!order) return NOT_FOUND();

    const result = await submitOrderReview({
      orderId: order.id,
      productId: typeof body.productId === "string" ? body.productId : "",
      rating: Number(body.rating),
      comment: typeof body.comment === "string" ? body.comment : "",
      reviewerName: publicReviewerName(order.customer?.fullName),
    });
    if (!result.ok) {
      const map = {
        not_found: [404, "We couldn't find that order."],
        not_delivered: [409, "You can review products once your order is delivered."],
        not_in_order: [400, "That product is not part of this order."],
        duplicate: [409, "You have already reviewed this product for this order."],
        invalid: [400, "Please choose a rating from 1 to 5 and write a few words."],
      } as const;
      const [status, error] = map[result.error];
      return NextResponse.json({ success: false, error }, { status });
    }
    invalidateCatalog();
    return NextResponse.json({ success: true, pending: true, message: "Thank you! Your review will appear after it is checked." });
  } catch (error: any) {
    log.error("api.orders.review", error, { message: "POST /api/orders/review error" });
    return NextResponse.json({ success: false, error: "Could not save your review." }, { status: 500 });
  }
}
