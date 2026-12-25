import fs from "fs";
import path from "path";
import { CustomerDetails } from "@/types";
import { PricedLine } from "./pricing";
import { getCollection } from "./db";
import { jsonWritesAllowed } from "./data-mode";
import { log } from "./logger";

const FILE = path.join(process.cwd(), "src", "data", "pending-checkouts.json");
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

export interface PendingCheckout {
  razorpayOrderId: string;
  customer: CustomerDetails;
  items: PricedLine[];
  subtotal: number;
  deliveryCharge: number;
  discount: number;
  couponCode?: string;
  total: number;
  paymentMethod: string;
  customerId?: string;
  isGift?: boolean;
  giftMessage?: string;
  createdAt: number;
  orderId?: string;
}

function load(): Record<string, PendingCheckout> {
  try {
    if (!fs.existsSync(FILE)) return {};
    const parsed = JSON.parse(fs.readFileSync(FILE, "utf-8"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function save(map: Record<string, PendingCheckout>): void {
  if (!jsonWritesAllowed()) return;
  try {
    const cutoff = Date.now() - KEEP_MS;
    for (const k of Object.keys(map)) {
      if (map[k].createdAt < cutoff) delete map[k];
    }
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(map, null, 2), "utf-8");
  } catch (err: any) {
    log.error("pending-checkouts", err.message, { message: "pending-checkouts save error" });
  }
}

export async function savePendingCheckout(entry: PendingCheckout): Promise<void> {
  const col = await getCollection("pending_checkouts");
  if (col) {
    await col.updateOne(
      { razorpayOrderId: entry.razorpayOrderId },
      { $set: { razorpayOrderId: entry.razorpayOrderId, payload: entry, createdAt: new Date(entry.createdAt) } },
      { upsert: true }
    );
    const cutoff = new Date(Date.now() - KEEP_MS);
    await col.deleteMany({ orderId: { $exists: false }, createdAt: { $lt: cutoff } });
    return;
  }
  const map = load();
  map[entry.razorpayOrderId] = entry;
  save(map);
}

export async function getPendingCheckout(razorpayOrderId: string): Promise<PendingCheckout | null> {
  const col = await getCollection("pending_checkouts");
  if (col) {
    const doc = await col.findOne({ razorpayOrderId });
    if (!doc || !doc.payload) return null;
    const payload = doc.payload as PendingCheckout;
    return { ...payload, orderId: (doc.orderId as string | undefined) || payload.orderId || undefined };
  }
  return load()[razorpayOrderId] || null;
}

export async function markPendingFulfilled(razorpayOrderId: string, orderId: string): Promise<void> {
  const col = await getCollection("pending_checkouts");
  if (col) {
    await col.updateOne({ razorpayOrderId }, { $set: { orderId, "payload.orderId": orderId } });
    return;
  }
  const map = load();
  if (map[razorpayOrderId]) {
    map[razorpayOrderId].orderId = orderId;
    save(map);
  }
}
