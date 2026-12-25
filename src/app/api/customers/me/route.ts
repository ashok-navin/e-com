import { NextRequest, NextResponse } from "next/server";
import { CUSTOMER_COOKIE, cookieOptions, createToken, getCustomerSession } from "@/lib/session";
import { getCustomerByIdFromDb, getCustomerByIdentifierFromDb, stripPassword } from "@/lib/customers-store";
import { getLastShippingAddress } from "@/lib/orders-store";
import { getSupabaseSessionCustomerEmail, syncCustomerProfileRow } from "@/lib/supabase/auth-sync";

export const dynamic = "force-dynamic";

// GET /api/customers/me -> the signed-in customer's own profile.
// Signed-out visitors get 200 { success: false, signedIn: false }: every storefront page asks this,
// and a 401 there logs a console error on each page view.
export async function GET(req: NextRequest) {
  const session = getCustomerSession(req);
  if (session) {
    const customer = await getCustomerByIdFromDb(session.sub);
    if (!customer) {
      return NextResponse.json({ success: false, error: "Account not found." }, { status: 404 });
    }
    // lastShipping: structured address of their latest order, so checkout can pre-fill the address fields
    const lastShipping = await getLastShippingAddress(customer.id).catch(() => null);
    return NextResponse.json({ success: true, customer: stripPassword(customer), lastShipping });
  }

  // Also resolve authenticated Supabase SSR sessions (e.g. after Supabase Auth sign-in)
  const supaUser = await getSupabaseSessionCustomerEmail();
  if (supaUser) {
    const customer = await getCustomerByIdentifierFromDb(supaUser.email);
    if (customer) {
      await syncCustomerProfileRow(customer, supaUser.authUserId);
      const res = NextResponse.json({ success: true, customer: stripPassword(customer) });
      res.cookies.set(CUSTOMER_COOKIE, createToken("customer", customer.id, customer.email), cookieOptions("customer"));
      return res;
    }
  }

  return NextResponse.json({ success: false, signedIn: false });
}
