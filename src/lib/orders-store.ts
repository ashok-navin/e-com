import fs from "fs";
import path from "path";
import { Order, OrderStatusEvent } from "@/types";
import { normalizeOrderStatus, normalizePaymentStatus } from "./order-lifecycle";
import { getCollection } from "./db";
import { rethrowIfDatabaseRequired, jsonWritesAllowed } from "./data-mode";
import { log } from "./logger";
import { ShippingAddress, shippingFromColumns } from "./indian-address";

const DATA_FILE = path.join(process.cwd(), "src", "data", "custom-orders.json");

export function mapDbRowToOrder(o: any, items: any[] = []): Order {
  // Orders placed before migration 011 have only the single-line text
  const shipping = shippingFromColumns({
    line1: o.shipping_line1,
    landmark: o.shipping_landmark,
    city: o.shipping_city,
    state: o.shipping_state,
    pincode: o.shipping_pincode,
  });
  return {
    id: String(o.id),
    date: String(o.order_date || o.created_at || ""),
    createdAt: new Date(o.created_at || Date.now()).getTime(),
    customer: {
      fullName: o.customer_name || "Guest Customer",
      email: o.customer_email || "guest@example.com",
      phone: o.customer_phone || "",
      address: o.shipping_address || "",
      ...(shipping ? { shipping } : {}),
    },
    items: items.map((it) => ({
      id: String(it.product_id || it.id || `item-${Date.now()}`),
      name: it.product_name,
      weight: it.weight || undefined,
      price: Number(it.price) || 0,
      quantity: Number(it.quantity) || 1,
      image: it.image || "/images/buddy/prod-bouquet.png",
    })),
    subtotal: Number(o.subtotal) || 0,
    deliveryCharge: Number(o.delivery_charge) || 0,
    discount: Number(o.discount) || 0,
    totalAmount: Number(o.total_amount) || 0,
    paymentMethod: o.payment_method || "Cash on Delivery",
    paymentStatus: normalizePaymentStatus(o.payment_status),
    status: normalizeOrderStatus(o.order_status),
    notes: o.notes || undefined,
    isGift: Boolean(o.is_gift),
    giftMessage: o.is_gift && o.gift_message ? String(o.gift_message) : undefined,
    customerId: o.customer_id || undefined,
    couponCode: o.coupon_code || undefined,
    razorpayPaymentId: o.razorpay_payment_id || undefined,
    archivedAt: o.archived_at ? new Date(o.archived_at).toISOString() : undefined,
    courierName: o.courier_name || undefined,
    trackingNumber: o.tracking_number || undefined,
    trackingUrl: o.tracking_url || undefined,
  };
}

export function mapHistoryRow(h: any): OrderStatusEvent {
  return {
    fromStatus: h.from_status ? normalizeOrderStatus(h.from_status) : undefined,
    toStatus: normalizeOrderStatus(h.to_status),
    paymentStatus: h.payment_status ? normalizePaymentStatus(h.payment_status) : undefined,
    note: h.note || undefined,
    actor: h.actor || "system",
    customerVisible: h.customer_visible !== false,
    noteVisible: h.note_visible === undefined ? h.customer_visible !== false : h.note_visible !== false,
    at: new Date(h.created_at).toISOString(),
  };
}

/** JSON orders written before Phase 3 used free-text statuses; normalise on read. */
function normalizeJsonOrder(o: Order): Order {
  return { ...o, status: normalizeOrderStatus(o.status), paymentStatus: normalizePaymentStatus(o.paymentStatus) };
}

/** All orders, newest first. Archived orders are excluded unless requested. */
export async function getOrdersFromDb(opts: { includeArchived?: boolean } = {}): Promise<Order[]> {
  const col = await getCollection("orders");
  if (col) {
    try {
      const filter = opts.includeArchived ? {} : { archivedAt: { $in: [null, undefined] } };
      const rows = await col.find(filter).sort({ createdAt: -1 }).toArray();
      return rows.map((row) => ({
        ...row,
        id: String(row.id),
        status: normalizeOrderStatus(row.status ?? row.order_status),
        paymentStatus: normalizePaymentStatus(row.paymentStatus ?? row.payment_status),
      })) as unknown as Order[];
    } catch (err: any) {
      rethrowIfDatabaseRequired(err);
      log.error("orders-store", err.message, { message: "Error fetching orders from DB" });
    }
  }
  return getAllOrders().filter((o) => opts.includeArchived || !o.archivedAt);
}

export async function getOrderByIdFromDb(id: string): Promise<Order | null> {
  const col = await getCollection("orders");
  if (col) {
    try {
      const cleanId = id.trim();
      const withoutHash = cleanId.replace(/^#/, "");
      const doc = await col.findOne({
        $or: [{ id: cleanId }, { id: withoutHash }, { id: `#${withoutHash}` }],
      });
      if (!doc) return null;
      return {
        ...doc,
        id: String(doc.id),
        status: normalizeOrderStatus(doc.status ?? doc.order_status),
        paymentStatus: normalizePaymentStatus(doc.paymentStatus ?? doc.payment_status),
      } as unknown as Order;
    } catch (err: any) {
      rethrowIfDatabaseRequired(err);
      log.error("orders-store", err.message, { message: "Error fetching order by ID from DB" });
    }
  }
  return getOrderById(id) || null;
}

export function getCustomOrders(): Order[] {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      fs.writeFileSync(DATA_FILE, "[]", "utf-8");
      return [];
    }
    const content = fs.readFileSync(DATA_FILE, "utf-8");
    return JSON.parse(content || "[]");
  } catch (err) {
    log.error("orders-store", err, { message: "Error reading orders DB" });
    return [];
  }
}

export function saveCustomOrders(orders: Order[]): void {
  if (!jsonWritesAllowed()) return;
  try {
    const dir = path.dirname(DATA_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(DATA_FILE, JSON.stringify(orders, null, 2), "utf-8");
  } catch (err) {
    log.error("orders-store", err, { message: "Error saving orders DB" });
  }
}

/** Alias used by the order service for the JSON (no database) mode. */
export function saveOrdersJson(orders: Order[]): void {
  saveCustomOrders(orders);
}

export function getAllOrders(): Order[] {
  const orders = getCustomOrders().map(normalizeJsonOrder);
  // Sort latest first
  return orders.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export function getOrderById(id: string): Order | undefined {
  const orders = getCustomOrders();
  const cleanId = id.trim().toLowerCase();
  return orders.find(
    (o) =>
      o.id.toLowerCase() === cleanId ||
      o.id.replace("#", "").toLowerCase() === cleanId.replace("#", "")
  );
}

function generateNextOrderId(orders: Order[]): string {
  let maxNum = 1000;
  for (const o of orders) {
    const numPart = parseInt(o.id.replace(/\D/g, ""), 10);
    if (!isNaN(numPart) && numPart > maxNum) {
      maxNum = numPart;
    }
  }
  return `#${maxNum + 1}`;
}

export function addOrder(data: Partial<Order>): Order {
  const orders = getCustomOrders();
  const nextId = generateNextOrderId(orders);
  const now = new Date();

  // Format date like "Oct 14, 2026, 12:35 PM"
  const formattedDate = now.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });

  const newOrder: Order = {
    id: data.id || nextId,
    date: data.date || formattedDate,
    createdAt: data.createdAt || now.getTime(),
    customer: {
      fullName: data.customer?.fullName?.trim() || "Guest Customer",
      email: data.customer?.email?.trim() || "guest@example.com",
      phone: data.customer?.phone?.trim() || "",
      address: data.customer?.address?.trim() || "",
    },
    items: data.items || [],
    subtotal: Number(data.subtotal) || 0,
    deliveryCharge: Number(data.deliveryCharge) || 0,
    discount: Number(data.discount) || 0,
    totalAmount: Number(data.totalAmount) || 0,
    paymentMethod: data.paymentMethod || "Cash on Delivery",
    paymentStatus: normalizePaymentStatus(data.paymentStatus),
    status: normalizeOrderStatus(data.status || "placed"),
    notes: data.notes?.trim() || "",
    customerId: data.customerId,
    couponCode: data.couponCode,
    razorpayPaymentId: data.razorpayPaymentId,
    history: data.history,
    ...((data as Order & { idempotencyKey?: string }).idempotencyKey
      ? { idempotencyKey: (data as Order & { idempotencyKey?: string }).idempotencyKey }
      : {}),
  };

  orders.unshift(newOrder);
  saveCustomOrders(orders);
  return newOrder;
}

/**
 * Returns a dictionary mapping productId / slug / lowercased productName
 * to the total count of purchased items from completed/processing orders.
 */
/** Units sold per product in the last `days` days (default 7), cancelled orders excluded. */
export async function getProductSalesCountMap(days = 7): Promise<Record<string, number>> {
  const map: Record<string, number> = {};
  const col = await getCollection("orders");
  const sinceMs = Date.now() - days * 24 * 60 * 60 * 1000;

  if (col) {
    try {
      const orders = await col.find({ createdAt: { $gte: sinceMs } }).toArray();
      for (const order of orders) {
        if (normalizeOrderStatus(order.status ?? order.order_status) === "cancelled") continue;
        if (Array.isArray(order.items)) {
          for (const item of order.items) {
            const qty = Number(item.quantity) || 1;
            if (item.id) map[String(item.id)] = (map[String(item.id)] || 0) + qty;
            if (item.name) {
              const cleanName = String(item.name).toLowerCase().trim();
              map[cleanName] = (map[cleanName] || 0) + qty;
            }
          }
        }
      }
      return map;
    } catch (err: any) {
      rethrowIfDatabaseRequired(err);
      log.warn("orders-store", { message: "Could not query orders for sales count map", error: err?.message });
    }
  }

  // Fallback to JSON orders file
  try {
    const orders = getAllOrders();
    for (const order of orders) {
      if (order.status === "cancelled" || (order.createdAt || 0) < sinceMs) continue;
      if (Array.isArray(order.items)) {
        for (const item of order.items) {
          const qty = Number(item.quantity) || 1;
          if (item.id) {
            map[item.id] = (map[item.id] || 0) + qty;
          }
          if (item.name) {
            const cleanName = item.name.toLowerCase().trim();
            map[cleanName] = (map[cleanName] || 0) + qty;
          }
        }
      }
    }
  } catch (err: any) {
    log.warn("orders-store", { message: "Could not read custom-orders.json for sales count map", error: err.message instanceof Error ? err.message.message : String(err.message) });
  }

  return map;
}

/**
 * The structured delivery address of the customer's most recent order that has one
 * (used to pre-fill checkout for a signed-in customer). Read-only.
 */
export async function getLastShippingAddress(customerId: string): Promise<ShippingAddress | null> {
  if (!customerId) return null;
  const col = await getCollection("orders");
  if (col) {
    try {
      const doc = await col.findOne(
        { customerId, "customer.shipping.pincode": { $exists: true, $ne: null } },
        { sort: { createdAt: -1 } }
      );
      return (doc?.customer?.shipping as ShippingAddress | undefined) || null;
    } catch (err) {
      rethrowIfDatabaseRequired(err);
      log.error("orders-store", err, { message: "orders-store getLastShippingAddress error" });
    }
  }
  const mine = getAllOrders()
    .filter((o) => o.customerId === customerId && o.customer?.shipping)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return mine[0]?.customer.shipping || null;
}
