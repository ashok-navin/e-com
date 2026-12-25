import { NextRequest, NextResponse } from "next/server";
import { getAdminSession, getCustomerSession, verifyOrderAccessToken } from "@/lib/session";
import { getOrderWithHistory } from "@/lib/order-service";
import { getCustomerByIdFromDb } from "@/lib/customers-store";
import { hasPermission } from "@/lib/permissions";
import { rateLimitAsync } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

// GET /api/orders/track?id=DB-...&t=<token>
// Customer view of one order with its customer-visible status history.
// Access: the signed token from the confirmation page / email, the owning customer's session, or staff.
export async function GET(req: NextRequest) {
  const limited = await rateLimitAsync(req, "order-track", 120, 10 * 60_000);
  if (limited) return limited;
  const { searchParams } = new URL(req.url);
  const id = (searchParams.get("id") || "").trim();
  if (!id) return NextResponse.json({ success: false, error: "Order number is required." }, { status: 400 });

  const order = await getOrderWithHistory(id, "customer");
  const notFound = NextResponse.json({ success: false, error: "We couldn't find that order." }, { status: 404 });
  if (!order) return notFound;

  let allowed = verifyOrderAccessToken(order.id, searchParams.get("t"));
  if (!allowed) {
    const customer = getCustomerSession(req);
    if (customer) {
      const record = await getCustomerByIdFromDb(customer.sub);
      const email = (record?.email || customer.email || "").toLowerCase();
      allowed = order.customerId === customer.sub || (!!email && order.customer.email.toLowerCase() === email);
    }
  }
  if (!allowed) {
    const admin = getAdminSession(req);
    allowed = Boolean(admin && hasPermission(admin.adminRole, "orders.view"));
  }
  // Same response as "not found" so order numbers cannot be probed
  if (!allowed) return notFound;

  return NextResponse.json({ success: true, order, fetchedAt: new Date().toISOString() });
}
