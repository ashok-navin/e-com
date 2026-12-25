import { NextRequest, NextResponse } from "next/server";
import { getCustomerSession } from "@/lib/session";
import { isDatabaseConfigured } from "@/lib/data-mode";
import { rateLimitAsync } from "@/lib/rate-limit";
import {
  CART_SID_COOKIE,
  clearCartInDb,
  getCartFromDb,
  newGuestCartToken,
  replaceCartItemsInDb,
} from "@/lib/cart-store";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";

function resolveIdentity(req: NextRequest): { customerId?: string; guestToken?: string; needsCookie: boolean } {
  const session = getCustomerSession(req);
  if (session?.sub) {
    return { customerId: session.sub, needsCookie: false };
  }
  const existing = req.cookies.get(CART_SID_COOKIE)?.value?.trim();
  if (existing) {
    return { guestToken: existing, needsCookie: false };
  }
  return { guestToken: newGuestCartToken(), needsCookie: true };
}

function attachGuestCookie(res: NextResponse, guestToken: string | undefined, needsCookie: boolean) {
  if (needsCookie && guestToken) {
    res.cookies.set(CART_SID_COOKIE, guestToken, {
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
      return NextResponse.json({ success: true, persisted: false, items: [] });
    }
    const { customerId, guestToken } = resolveIdentity(req);
    const snapshot = await getCartFromDb(customerId, guestToken);
    return NextResponse.json({ success: true, persisted: true, items: snapshot.items });
  } catch (err) {
    log.error("api.cart", err, { message: "GET /api/cart error" });
    return NextResponse.json({ success: false, error: "Could not load cart." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const limited = await rateLimitAsync(req, "cart-write", 120, 60_000);
    if (limited) return limited;

    if (!isDatabaseConfigured()) {
      return NextResponse.json({ success: true, persisted: false });
    }

    const body = await req.json();
    const rawItems = Array.isArray(body?.items) ? body.items : [];
    const normalized = rawItems
      .map((it: any) => ({
        productId: String(it?.productId || it?.product?.id || it?.id || "").trim(),
        quantity: Math.max(1, Math.min(99, Math.floor(Number(it?.quantity) || 1))),
        selectedWeight: typeof it?.selectedWeight === "string" ? it.selectedWeight : undefined,
      }))
      .filter((it: { productId: string }) => Boolean(it.productId));

    const { customerId, guestToken, needsCookie } = resolveIdentity(req);
    const snapshot = await replaceCartItemsInDb({ customerId, guestToken, items: normalized });
    const res = NextResponse.json({ success: true, persisted: true, items: snapshot.items });
    attachGuestCookie(res, guestToken, needsCookie);
    return res;
  } catch (err) {
    log.error("api.cart", err, { message: "POST /api/cart error" });
    return NextResponse.json({ success: false, error: "Could not save cart." }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  return POST(req);
}

export async function DELETE(req: NextRequest) {
  try {
    const limited = await rateLimitAsync(req, "cart-delete", 60, 60_000);
    if (limited) return limited;

    if (!isDatabaseConfigured()) {
      return NextResponse.json({ success: true, persisted: false });
    }
    const { customerId, guestToken } = resolveIdentity(req);
    await clearCartInDb(customerId, guestToken);
    return NextResponse.json({ success: true, persisted: true, items: [] });
  } catch (err) {
    log.error("api.cart", err, { message: "DELETE /api/cart error" });
    return NextResponse.json({ success: false, error: "Could not clear cart." }, { status: 500 });
  }
}
