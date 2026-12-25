import { NextRequest, NextResponse } from "next/server";
import { invalidateCatalog } from "@/lib/catalog-cache";
import { getOrdersFromDb } from "@/lib/orders-store";
import { getCustomerByIdFromDb } from "@/lib/customers-store";
import { getAdminSession, getCustomerSession, orderAccessToken } from "@/lib/session";
import { hasPermission } from "@/lib/permissions";
import { verifyRazorpaySignature } from "@/lib/razorpay";
import { parseCartLines, priceCart } from "@/lib/pricing";
import {
  OrderError,
  archiveOrder,
  createOrderFromPriced,
  finalizeOnlineOrder,
  getOrderWithHistory,
  getOrdersForCustomer,
  transitionOrder,
} from "@/lib/order-service";
import { ORDER_STATUSES, PAYMENT_STATUSES, OrderStatus, PaymentStatus } from "@/lib/order-lifecycle";
import { rateLimitAsync } from "@/lib/rate-limit";
import { validateCustomerDetails, validateGiftOptions } from "@/lib/validation";
import { validateShipmentInput, type ShipmentChange } from "@/lib/shipment";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";

function orderErrorResponse(err: unknown) {
  if (err instanceof OrderError) {
    const status = err.code === "not_found" ? 404 : err.code === "invalid_address" ? 400 : 409;
    return NextResponse.json({ success: false, error: err.message, code: err.code }, { status });
  }
  return null;
}

// GET /api/orders
//   ?mine=1          -> the signed-in customer's own orders (linked to the account or its email)
//   admin            -> all orders (?archived=1 includes archived), or one order with history (?id=)
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);

    if (searchParams.get("mine")) {
      const session = getCustomerSession(req);
      if (!session) {
        return NextResponse.json({ success: false, error: "Please log in to see your orders." }, { status: 401 });
      }
      const customer = await getCustomerByIdFromDb(session.sub);
      // Ownership: account id or the account's own email address (never phone numbers)
      const orders = await getOrdersForCustomer(session.sub, customer?.email || session.email);
      return NextResponse.json({
        success: true,
        orders: orders.map((o) => ({ ...o, accessToken: orderAccessToken(o.id) })),
      });
    }

    const admin = getAdminSession(req);
    if (!admin || !hasPermission(admin.adminRole, "orders.view")) {
      return NextResponse.json({ success: false, error: "Unauthorized." }, { status: 401 });
    }

    const id = searchParams.get("id");
    if (id) {
      const order = await getOrderWithHistory(id, "admin");
      if (!order) return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
      return NextResponse.json({ success: true, order });
    }

    const orders = await getOrdersFromDb({ includeArchived: searchParams.get("archived") === "1" });
    const live = orders.filter((o) => !o.archivedAt);
    const count = (s: OrderStatus) => live.filter((o) => o.status === s).length;
    const stats = {
      total: live.length,
      placed: count("placed"),
      confirmed: count("confirmed"),
      processing: count("processing"),
      shipped: count("shipped") + count("out_for_delivery"),
      delivered: count("delivered"),
      cancelled: count("cancelled"),
      /** Value of non-cancelled orders (includes unpaid COD orders) */
      orderValue: live.filter((o) => o.status !== "cancelled").reduce((sum, o) => sum + (o.totalAmount || 0), 0),
      /** Money actually received */
      paidRevenue: live.filter((o) => o.paymentStatus === "paid").reduce((sum, o) => sum + (o.totalAmount || 0), 0),
    };
    return NextResponse.json({ success: true, orders, stats });
  } catch (error) {
    log.error("api.orders", error, { message: "GET /api/orders error" });
    return NextResponse.json({ success: false, error: "Could not load orders." }, { status: 500 });
  }
}

// POST /api/orders -> place an order.
//   Cash on Delivery: { customer, items:[{id,quantity,weight}], couponCode?, paymentMethod, idempotencyKey }
//   Online payment:   { razorpay:{ razorpay_order_id, razorpay_payment_id, razorpay_signature } }
// Prices, delivery fee and discount are ALWAYS recomputed on the server; totals sent by the browser are ignored.
// Retrying with the same idempotencyKey (COD) or payment id (online) returns the same order, never a duplicate.
export async function POST(req: NextRequest) {
  try {
    const limited = await rateLimitAsync(req, "place-order", 15, 60 * 60_000);
    if (limited) return limited;

    const body = await req.json();
    const customerSession = getCustomerSession(req);

    // ---------- Online payment ----------
    if (body.razorpay) {
      const rp = body.razorpay;
      if (!verifyRazorpaySignature(rp.razorpay_order_id, rp.razorpay_payment_id, rp.razorpay_signature)) {
        return NextResponse.json({ success: false, error: "Payment verification failed. Order not placed." }, { status: 400 });
      }
      const order = await finalizeOnlineOrder(rp.razorpay_order_id, rp.razorpay_payment_id);
      if (!order) {
        return NextResponse.json(
          { success: false, error: "We received your payment but could not find the checkout. Please contact support with your payment ID." },
          { status: 404 }
        );
      }
      invalidateCatalog();
      return NextResponse.json({ success: true, order, accessToken: orderAccessToken(order.id) }, { status: 201 });
    }

    // ---------- Cash on Delivery ----------
    const paymentMethod = String(body.paymentMethod || "Cash on Delivery");
    if (paymentMethod !== "Cash on Delivery") {
      return NextResponse.json({ success: false, error: "Online payments must be completed through the payment window." }, { status: 400 });
    }

    const details = validateCustomerDetails(body.customer);
    if (!details.ok) return NextResponse.json({ success: false, error: details.error }, { status: 400 });

    const gift = validateGiftOptions(body.isGift, body.giftMessage);
    if (!gift.ok) return NextResponse.json({ success: false, error: gift.error }, { status: 400 });

    const lines = parseCartLines(body.items);
    if (!lines) {
      return NextResponse.json({ success: false, error: "At least one valid item is required in the order." }, { status: 400 });
    }

    const priced = await priceCart(lines, typeof body.couponCode === "string" ? body.couponCode : undefined, details.customer.email);
    if (!priced.ok) return NextResponse.json({ success: false, error: priced.error }, { status: 400 });

    const key = typeof body.idempotencyKey === "string" ? body.idempotencyKey.trim().slice(0, 100) : "";
    const { order, created } = await createOrderFromPriced({
      customer: details.customer,
      customerId: customerSession?.sub,
      priced,
      paymentMethod: "Cash on Delivery",
      paymentStatus: "pending",
      isGift: gift.isGift,
      giftMessage: gift.giftMessage,
      idempotencyKey: key ? `cod:${key}` : undefined,
    });

    invalidateCatalog();
    return NextResponse.json({ success: true, order, created, accessToken: orderAccessToken(order.id) }, { status: created ? 201 : 200 });
  } catch (error) {
    const known = orderErrorResponse(error);
    if (known) return known;
    log.error("api.orders", error, { message: "POST /api/orders error" });
    return NextResponse.json({ success: false, error: "Could not place the order. Please try again." }, { status: 500 });
  }
}

// PUT /api/orders -> admin lifecycle change (permission "orders.manage", enforced by middleware)
//   { id, status?, paymentStatus?, note?, customerVisible? }  — invalid transitions return 409
//   { id, shipment: { courierName?, trackingNumber?, trackingUrl? } } — with status "shipped", or later on a
//     shipped / out-for-delivery order; "" clears a field; invalid values return 400
//   { id, archived: true|false }                               — archive / restore (no hard delete)
export async function PUT(req: NextRequest) {
  try {
    const admin = getAdminSession(req);
    const actor = admin?.email || admin?.sub || "admin";
    const body = await req.json();
    if (!body?.id) return NextResponse.json({ success: false, error: "Order ID is required" }, { status: 400 });

    if (typeof body.archived === "boolean") {
      const ok = await archiveOrder(String(body.id), actor, body.archived);
      if (!ok) return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
      invalidateCatalog();
      return NextResponse.json({ success: true, order: await getOrderWithHistory(String(body.id), "admin") });
    }

    const status = body.status && (ORDER_STATUSES as readonly string[]).includes(body.status) ? (body.status as OrderStatus) : undefined;
    const paymentStatus =
      body.paymentStatus && (PAYMENT_STATUSES as readonly string[]).includes(body.paymentStatus)
        ? (body.paymentStatus as PaymentStatus)
        : undefined;
    if ((body.status && !status) || (body.paymentStatus && !paymentStatus)) {
      return NextResponse.json({ success: false, error: "Unknown status value." }, { status: 400 });
    }

    let shipment: ShipmentChange | undefined;
    if (body.shipment !== undefined && body.shipment !== null) {
      const parsed = validateShipmentInput(body.shipment);
      if (!parsed.ok) return NextResponse.json({ success: false, error: parsed.error }, { status: 400 });
      shipment = parsed.shipment;
    }

    const order = await transitionOrder(String(body.id), {
      status,
      paymentStatus,
      shipment,
      note: typeof body.note === "string" ? body.note.slice(0, 1000) : undefined,
      customerVisible: body.customerVisible !== false,
      actor,
    });
    invalidateCatalog();
    return NextResponse.json({ success: true, order });
  } catch (error) {
    const known = orderErrorResponse(error);
    if (known) return known;
    log.error("api.orders", error, { message: "PUT /api/orders error" });
    return NextResponse.json({ success: false, error: "Could not update the order." }, { status: 500 });
  }
}

// DELETE /api/orders?id=... -> archives the order (orders are never hard-deleted; they are accounting records)
export async function DELETE(req: NextRequest) {
  const admin = getAdminSession(req);
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ success: false, error: "Order ID is required" }, { status: 400 });
  const ok = await archiveOrder(id, admin?.email || admin?.sub || "admin", true);
  if (!ok) return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
  invalidateCatalog();
  return NextResponse.json({ success: true, archived: true, message: "Order archived (kept for records)." });
}
