import { NextRequest, NextResponse } from "next/server";
import { invalidateCatalog } from "@/lib/catalog-cache";
import {
  getReviewsFromDb,
  addReviewToDb,
  deleteReviewFromDb,
  updateReviewInDb,
} from "@/lib/reviews-store";
import { getAdminSession } from "@/lib/session";
import { rateLimitAsync } from "@/lib/rate-limit";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    // Visitors only ever see approved reviews; admins may filter by any status
    const status = getAdminSession(request) ? searchParams.get("status") || undefined : "approved";

    const reviews = await getReviewsFromDb(status);
    return NextResponse.json({ success: true, reviews });
  } catch (error: any) {
    log.error("api.reviews", error, { message: "GET /api/reviews error" });
    return NextResponse.json(
      { success: false, error: "Failed to fetch reviews" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const isAdmin = !!getAdminSession(request);

    if (!isAdmin) {
      // 5 reviews per IP per hour
      const limited = await rateLimitAsync(request, "review-submit", 5, 60 * 60_000);
      if (limited) return limited;
    }

    const body = await request.json();

    if (!body.name || !body.comment || typeof body.name !== "string" || typeof body.comment !== "string") {
      return NextResponse.json(
        { success: false, error: "Name and review comment are required" },
        { status: 400 }
      );
    }

    const created = await addReviewToDb({
      name: body.name.trim().slice(0, 100),
      location: body.location ? String(body.location).trim().slice(0, 100) : undefined,
      rating: Math.min(5, Math.max(1, Number(body.rating) || 5)),
      title: body.title ? String(body.title).trim().slice(0, 150) : undefined,
      comment: body.comment.trim().slice(0, 1000),
      productName: body.productName && String(body.productName).trim() ? String(body.productName).trim().slice(0, 150) : undefined,
      // Visitor reviews wait for admin approval and are never marked verified by the browser
      verified: isAdmin ? body.verified ?? true : false,
      status: isAdmin ? body.status || "approved" : "pending",
    });

    invalidateCatalog();
    return NextResponse.json({ success: true, review: created, pending: !isAdmin });
  } catch (error: any) {
    log.error("api.reviews", error, { message: "POST /api/reviews error" });
    return NextResponse.json(
      { success: false, error: "Failed to create review" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json(
        { success: false, error: "Review ID is required" },
        { status: 400 }
      );
    }

    const deleted = await deleteReviewFromDb(id);
    if (!deleted) {
      return NextResponse.json(
        { success: false, error: "Review not found" },
        { status: 404 }
      );
    }

    invalidateCatalog();
    return NextResponse.json({ success: true, message: "Review deleted successfully" });
  } catch (error: any) {
    log.error("api.reviews", error, { message: "DELETE /api/reviews error" });
    return NextResponse.json(
      { success: false, error: "Failed to delete review" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, ...updates } = body;

    if (!id) {
      return NextResponse.json(
        { success: false, error: "Review ID is required" },
        { status: 400 }
      );
    }

    const updated = await updateReviewInDb(id, updates);
    if (!updated) {
      return NextResponse.json(
        { success: false, error: "Review not found" },
        { status: 404 }
      );
    }

    invalidateCatalog();
    return NextResponse.json({ success: true, review: updated });
  } catch (error: any) {
    log.error("api.reviews", error, { message: "PATCH /api/reviews error" });
    return NextResponse.json(
      { success: false, error: "Failed to update review" },
      { status: 500 }
    );
  }
}
