import { NextRequest, NextResponse } from "next/server";
import { getCustomerSession } from "@/lib/session";
import { isDatabaseConfigured } from "@/lib/data-mode";
import { rateLimitAsync } from "@/lib/rate-limit";
import {
  WISHLIST_SID_COOKIE,
  getWishlistIdsFromDb,
  newGuestWishlistToken,
  replaceWishlistIdsInDb,
  toggleWishlistIdInDb,
} from "@/lib/wishlist-store";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";

function resolveIdentity(req: NextRequest): { customerId?: string; guestToken?: string; needsCookie: boolean } {
  const session = getCustomerSession(req);
  if (session?.sub) {
    return { customerId: session.sub, needsCookie: false };
  }
  const existing = req.cookies.get(WISHLIST_SID_COOKIE)?.value?.trim();
  if (existing) {
    return { guestToken: existing, needsCookie: false };
  }
  return { guestToken: newGuestWishlistToken(), needsCookie: true };
}

function attachGuestCookie(res: NextResponse, guestToken: string | undefined, needsCookie: boolean) {
  if (needsCookie && guestToken) {
    res.cookies.set(WISHLIST_SID_COOKIE, guestToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
  }
}

export async function GET(req: NextRequest) {
  try {
    if (!isDatabaseConfigured()) {
      return NextResponse.json({ success: true, persisted: false, ids: [] });
    }
    const { customerId, guestToken } = resolveIdentity(req);
    const ids = await getWishlistIdsFromDb(customerId, guestToken);
    return NextResponse.json({ success: true, persisted: true, ids });
  } catch (err) {
    log.error("api.wishlist", err, { message: "GET /api/wishlist error" });
    return NextResponse.json({ success: false, error: "Could not load wishlist." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const limited = await rateLimitAsync(req, "wishlist-write", 120, 60_000);
    if (limited) return limited;

    if (!isDatabaseConfigured()) {
      return NextResponse.json({ success: true, persisted: false });
    }
    const body = await req.json();
    const { customerId, guestToken, needsCookie } = resolveIdentity(req);

    if (typeof body?.productId === "string" && body.productId.trim() && body.action === "toggle") {
      const result = await toggleWishlistIdInDb({
        customerId,
        guestToken,
        productId: body.productId.trim(),
      });
      const res = NextResponse.json({ success: true, persisted: true, ids: result.ids, saved: result.saved });
      attachGuestCookie(res, guestToken, needsCookie);
      return res;
    }

    const ids = Array.isArray(body?.ids) ? body.ids.filter((x: unknown): x is string => typeof x === "string") : [];
    const savedIds = await replaceWishlistIdsInDb({ customerId, guestToken, productIds: ids });
    const res = NextResponse.json({ success: true, persisted: true, ids: savedIds });
    attachGuestCookie(res, guestToken, needsCookie);
    return res;
  } catch (err) {
    log.error("api.wishlist", err, { message: "POST /api/wishlist error" });
    return NextResponse.json({ success: false, error: "Could not save wishlist." }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  return POST(req);
}

export async function DELETE(req: NextRequest) {
  try {
    const limited = await rateLimitAsync(req, "wishlist-delete", 60, 60_000);
    if (limited) return limited;

    if (!isDatabaseConfigured()) {
      return NextResponse.json({ success: true, persisted: false });
    }
    const { customerId, guestToken } = resolveIdentity(req);
    const savedIds = await replaceWishlistIdsInDb({ customerId, guestToken, productIds: [] });
    return NextResponse.json({ success: true, persisted: true, ids: savedIds });
  } catch (err) {
    log.error("api.wishlist", err, { message: "DELETE /api/wishlist error" });
    return NextResponse.json({ success: false, error: "Could not clear wishlist." }, { status: 500 });
  }
}
