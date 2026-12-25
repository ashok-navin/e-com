import { getCollection } from "./db";
import { log } from "./logger";
import { CHART_DAYS, DAY_MS, LOW_STOCK_LIMIT, STORE_TIME_ZONE, storeDateKey, storeDayStart, storeWeekStart } from "./store-calendar";
import { normalizeOrderStatus, normalizePaymentStatus, type OrderStatus, type PaymentStatus } from "./order-lifecycle";

export {
  STORE_TIME_ZONE,
  LOW_STOCK_LIMIT,
  CHART_DAYS,
  storeDayStart,
  storeWeekStart,
  storeDateKey,
} from "./store-calendar";

export const LOW_STOCK_LIST_SIZE = 8;
export const RECENT_ORDERS = 5;

export type Section<T> = ({ ok: true } & T) | { ok: false; reason: "forbidden" | "unavailable" };

export interface OrderFigures {
  today: { count: number; value: number };
  week: { count: number; value: number };
  toConfirm: number;
  codPending: { count: number; amount: number; deliveredCount: number; deliveredAmount: number };
  totals: { orders: number; value: number; paid: number };
  daily: { day: string; count: number; value: number }[];
  recent: { id: string; createdAt: string; total: number; status: OrderStatus; paymentStatus: PaymentStatus }[];
}

export interface LowStockFigures {
  limit: number;
  total: number;
  outOfStock: number;
  items: { id: string; name: string; sku?: string; stock: number }[];
}

export interface DashboardStats {
  generatedAt: string;
  timeZone: string;
  catalogue: { products: number; categories: number } | null;
  orders: Section<{ figures: OrderFigures }>;
  lowStock: Section<{ figures: LowStockFigures }>;
}

export async function getOrderFigures(now: Date = new Date()): Promise<OrderFigures> {
  const col = await getCollection("orders");
  if (!col) throw new Error("Database not configured.");

  const dayStart = storeDayStart(now).getTime();
  const weekStart = storeWeekStart(now).getTime();
  const chartStart = new Date(dayStart - (CHART_DAYS - 1) * DAY_MS);

  const docs = await col.find({ archivedAt: { $in: [null, undefined] } }).sort({ createdAt: -1 }).toArray();

  const today = { count: 0, value: 0 };
  const week = { count: 0, value: 0 };
  let toConfirm = 0;
  const codPending = { count: 0, amount: 0, deliveredCount: 0, deliveredAmount: 0 };
  const totals = { orders: 0, value: 0, paid: 0 };
  const dailyMap = new Map<string, { count: number; value: number }>();

  for (const d of docs) {
    const status = normalizeOrderStatus(d.status ?? d.order_status);
    const payStatus = normalizePaymentStatus(d.paymentStatus ?? d.payment_status);
    const total = Number(d.totalAmount ?? d.total_amount ?? 0);
    const createdMs = typeof d.createdAt === "number" ? d.createdAt : new Date(d.createdAt || d.created_at || Date.now()).getTime();
    const isCancelled = status === "cancelled";
    const isPlaced = status === "placed";
    const isDelivered = status === "delivered";
    const isCod = String(d.paymentMethod ?? d.payment_method ?? "").toLowerCase().includes("cash");
    const isPayPending = !["paid", "failed", "refund_pending", "refunded"].includes(payStatus);

    totals.orders += 1;
    if (!isCancelled) {
      totals.value += total;
      if (createdMs >= dayStart) {
        today.count += 1;
        today.value += total;
      }
      if (createdMs >= weekStart) {
        week.count += 1;
        week.value += total;
      }
      if (createdMs >= chartStart.getTime()) {
        const dayKey = storeDateKey(new Date(createdMs));
        const prev = dailyMap.get(dayKey) || { count: 0, value: 0 };
        dailyMap.set(dayKey, { count: prev.count + 1, value: prev.value + total });
      }
    }
    if (payStatus === "paid") totals.paid += total;
    if (isPlaced) toConfirm += 1;
    if (isCod && isPayPending && !isCancelled) {
      codPending.count += 1;
      codPending.amount += total;
      if (isDelivered) {
        codPending.deliveredCount += 1;
        codPending.deliveredAmount += total;
      }
    }
  }

  const daily = Array.from({ length: CHART_DAYS }, (_, i) => {
    const day = storeDateKey(new Date(chartStart.getTime() + i * DAY_MS));
    const hit = dailyMap.get(day);
    return { day, count: hit ? hit.count : 0, value: hit ? hit.value : 0 };
  });

  const recent = docs.slice(0, RECENT_ORDERS).map((x) => {
    const createdMs = typeof x.createdAt === "number" ? x.createdAt : new Date(x.createdAt || x.created_at || Date.now()).getTime();
    return {
      id: String(x.id),
      createdAt: new Date(createdMs).toISOString(),
      total: Number(x.totalAmount ?? x.total_amount ?? 0),
      status: normalizeOrderStatus(x.status ?? x.order_status),
      paymentStatus: normalizePaymentStatus(x.paymentStatus ?? x.payment_status),
    };
  });

  return { today, week, toConfirm, codPending, totals, daily, recent };
}

export async function getToConfirmCount(): Promise<number> {
  const col = await getCollection("orders");
  if (!col) return 0;
  const docs = await col.find({ archivedAt: { $in: [null, undefined] } }, { projection: { status: 1, order_status: 1 } }).toArray();
  return docs.filter((d) => normalizeOrderStatus(d.status ?? d.order_status) === "placed").length;
}

export async function getLowStockFigures(): Promise<LowStockFigures> {
  const col = await getCollection("products");
  if (!col) throw new Error("Database not configured.");

  const docs = await col
    .find({
      archivedAt: { $in: [null, undefined] },
      status: { $nin: ["Unpublished", "Archived", "Draft"] },
      stock: { $lte: LOW_STOCK_LIMIT },
    })
    .sort({ stock: 1, name: 1 })
    .toArray();

  const outOfStock = docs.filter((p) => Number(p.stock) <= 0).length;
  return {
    limit: LOW_STOCK_LIMIT,
    total: docs.length,
    outOfStock,
    items: docs.slice(0, LOW_STOCK_LIST_SIZE).map((p) => ({
      id: String(p.id),
      name: String(p.name),
      ...(p.sku ? { sku: String(p.sku) } : {}),
      stock: Number(p.stock),
    })),
  };
}

export async function getDashboardStats(
  access: { orders: boolean; inventory: boolean },
  now: Date = new Date()
): Promise<DashboardStats> {
  const prodCol = await getCollection("products");
  const catCol = await getCollection("categories");
  const hasDb = Boolean(prodCol && catCol);

  const run = async <T>(
    allowed: boolean,
    key: string,
    fn: () => Promise<T>
  ): Promise<Section<{ figures: T }>> => {
    if (!allowed) return { ok: false, reason: "forbidden" };
    if (!hasDb) return { ok: false, reason: "unavailable" };
    try {
      return { ok: true, figures: await fn() };
    } catch (err) {
      log.error("dashboard-stats", err, { message: `Could not compute dashboard ${key}` });
      return { ok: false, reason: "unavailable" };
    }
  };

  const catalogueP =
    prodCol && catCol
      ? Promise.all([prodCol.countDocuments(), catCol.countDocuments()])
          .then(([products, categories]) => ({ products, categories }))
          .catch((err) => {
            log.error("dashboard-stats", err, { message: "Could not count products and categories" });
            return null;
          })
      : Promise.resolve(null);

  const [catalogue, orders, lowStock] = await Promise.all([
    catalogueP,
    run(access.orders, "order figures", () => getOrderFigures(now)),
    run(access.inventory, "low stock", () => getLowStockFigures()),
  ]);
  return { generatedAt: now.toISOString(), timeZone: STORE_TIME_ZONE, catalogue, orders, lowStock };
}
