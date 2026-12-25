import fs from "fs";
import path from "path";
import { getCollection } from "./db";
import { rethrowIfDatabaseRequired, jsonWritesAllowed } from "./data-mode";
import { log } from "./logger";

export interface ReviewItem {
  id: string;
  name: string;
  location?: string;
  rating: number;
  title?: string;
  comment: string;
  productName?: string;
  date: string;
  verified: boolean;
  status: "approved" | "pending";
}

const DATA_FILE = path.join(process.cwd(), "src", "data", "reviews.json");

export function mapDbRowToReview(row: any): ReviewItem {
  return {
    id: String(row.id),
    name: row.name || "Customer",
    rating: Number(row.rating) || 5,
    comment: row.comment || "",
    productName: row.product_name && row.product_name !== "Organic Farm Product" ? row.product_name : undefined,
    date: row.date_formatted || (row.created_at ? new Date(row.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "Just now"),
    verified: row.is_verified !== false,
    status: row.status === "pending" ? "pending" : "approved",
  };
}

export async function getReviewsFromDb(statusFilter?: string): Promise<ReviewItem[]> {
  try {
    const col = await getCollection("reviews");
    if (col) {
      const filter: Record<string, any> = {};
      if (statusFilter === "approved") {
        filter.status = "approved";
      } else if (statusFilter === "pending" || statusFilter === "hidden") {
        filter.status = { $ne: "approved" };
      } else if (statusFilter) {
        filter.status = statusFilter;
      }
      const rows = await col.find(filter).sort({ createdAt: -1 }).toArray();
      return rows.map(mapDbRowToReview);
    }
  } catch (err: any) {
    rethrowIfDatabaseRequired(err);
    log.error("reviews-store", err.message, { message: "reviews-store getReviewsFromDb error" });
  }
  return getReviews(statusFilter);
}

export async function getApprovedReviewsFromDb(): Promise<ReviewItem[]> {
  return getReviewsFromDb("approved");
}

export async function addReviewToDb(newRev: Omit<ReviewItem, "id" | "date"> & { date?: string }): Promise<ReviewItem> {
  const id = `rev-${Date.now()}`;
  const date = newRev.date || "Just now";
  const status = newRev.status || "approved";
  const verified = newRev.verified ?? true;
  const rating = Number(newRev.rating) || 5;
  const productName = newRev.productName && newRev.productName.trim() ? newRev.productName.trim() : "";

  try {
    const col = await getCollection("reviews");
    if (col) {
      await col.insertOne({
        id,
        product_name: productName,
        name: newRev.name,
        rating,
        comment: newRev.comment,
        is_verified: verified,
        status,
        date_formatted: date,
        createdAt: new Date().toISOString(),
      });
      return {
        id,
        name: newRev.name,
        rating,
        comment: newRev.comment,
        productName,
        date,
        verified,
        status,
        location: newRev.location,
        title: newRev.title,
      };
    }
  } catch (err: any) {
    rethrowIfDatabaseRequired(err);
    log.error("reviews-store", err.message, { message: "reviews-store addReviewToDb error" });
  }

  return addReview(newRev);
}

export async function updateReviewInDb(id: string, updates: Partial<ReviewItem>): Promise<ReviewItem | null> {
  try {
    const col = await getCollection("reviews");
    if (col) {
      const setFields: Record<string, any> = {};
      if (updates.name !== undefined) setFields.name = updates.name;
      if (updates.productName !== undefined) setFields.product_name = updates.productName;
      if (updates.rating !== undefined) setFields.rating = updates.rating;
      if (updates.comment !== undefined) setFields.comment = updates.comment;
      if (updates.verified !== undefined) setFields.is_verified = updates.verified;
      if (updates.status !== undefined) setFields.status = updates.status;
      if (updates.date !== undefined) setFields.date_formatted = updates.date;
      if (Object.keys(setFields).length > 0) {
        const doc = await col.findOneAndUpdate({ id }, { $set: setFields }, { returnDocument: "after" });
        if (doc) return mapDbRowToReview(doc);
      }
    }
  } catch (err: any) {
    rethrowIfDatabaseRequired(err);
    log.error("reviews-store", err.message, { message: "reviews-store updateReviewInDb error" });
  }

  return updateReview(id, updates);
}

export async function deleteReviewFromDb(id: string): Promise<boolean> {
  try {
    const col = await getCollection("reviews");
    if (col) {
      const res = await col.deleteOne({ id });
      return res.deletedCount > 0;
    }
  } catch (err: any) {
    rethrowIfDatabaseRequired(err);
    log.error("reviews-store", err.message, { message: "reviews-store deleteReviewFromDb error" });
  }

  return deleteReview(id);
}

// ================= Legacy File Helpers (Fallback Only) =================
export function getReviews(statusFilter?: string): ReviewItem[] {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      return [];
    }
    const raw = fs.readFileSync(DATA_FILE, "utf-8");
    let reviews: ReviewItem[] = JSON.parse(raw);
    if (statusFilter === "approved") {
      reviews = reviews.filter((r) => r.status === "approved");
    } else if (statusFilter === "pending" || statusFilter === "hidden") {
      reviews = reviews.filter((r) => r.status !== "approved");
    } else if (statusFilter) {
      reviews = reviews.filter((r) => r.status === statusFilter);
    }
    return reviews;
  } catch (error) {
    log.error("reviews-store", error, { message: "Failed to read reviews data" });
    return [];
  }
}

export function getApprovedReviews(): ReviewItem[] {
  return getReviews("approved");
}

export function saveReviews(reviews: ReviewItem[]): boolean {
  if (!jsonWritesAllowed()) return true; // database is the store; nothing to write locally
  try {
    const dir = path.dirname(DATA_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(DATA_FILE, JSON.stringify(reviews, null, 2), "utf-8");
    return true;
  } catch (error) {
    log.error("reviews-store", error, { message: "Failed to save reviews data" });
    return false;
  }
}

export function addReview(newRev: Omit<ReviewItem, "id" | "date"> & { date?: string }): ReviewItem {
  const reviews = getReviews();
  const id = `rev-${Date.now()}`;
  const date = newRev.date || "Just now";
  const item: ReviewItem = {
    ...newRev,
    id,
    date,
    verified: newRev.verified ?? true,
    status: newRev.status ?? "approved",
  };
  reviews.unshift(item);
  saveReviews(reviews);
  return item;
}

export function deleteReview(id: string): boolean {
  const reviews = getReviews();
  const filtered = reviews.filter((r) => r.id !== id);
  if (filtered.length === reviews.length) return false;
  return saveReviews(filtered);
}

export function updateReview(id: string, updates: Partial<ReviewItem>): ReviewItem | null {
  const reviews = getReviews();
  const index = reviews.findIndex((r) => r.id === id);
  if (index === -1) return null;
  reviews[index] = { ...reviews[index], ...updates };
  saveReviews(reviews);
  return reviews[index];
}

/* ───────────── Reviews written from the customer's order page ───────────── */

export type OrderReviewError = "not_found" | "not_delivered" | "not_in_order" | "duplicate" | "invalid";

/** "Priya Sharma" -> "Priya S." so a public review never shows a full name. */
export function publicReviewerName(fullName: string | null | undefined): string {
  const parts = String(fullName || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "Customer";
  const first = parts[0].slice(0, 40);
  return parts.length > 1 ? `${first} ${parts[parts.length - 1][0].toUpperCase()}.` : first;
}

/** Items of a delivered order that can still be reviewed (database only). */
export async function getReviewableItems(
  orderId: string
): Promise<{ delivered: boolean; items: Array<{ productId: string; name: string; reviewed: boolean }> } | null> {
  const ordCol = await getCollection("orders");
  const revCol = await getCollection("reviews");
  if (!ordCol || !revCol) return null;
  const order = await ordCol.findOne({ id: orderId });
  if (!order) return null;
  const existingReviews = await revCol.find({ orderId }).toArray();
  const reviewedIds = new Set(existingReviews.map((r) => String(r.productId || "")));
  const rawItems: Array<{ id?: string; name?: string }> = Array.isArray(order.items) ? order.items : [];
  const seen = new Set<string>();
  const items: Array<{ productId: string; name: string; reviewed: boolean }> = [];
  for (const it of rawItems) {
    const pid = String(it.id || "");
    if (!pid || seen.has(pid)) continue;
    seen.add(pid);
    items.push({ productId: pid, name: String(it.name || "Product"), reviewed: reviewedIds.has(pid) });
  }
  return {
    delivered: String(order.status ?? order.order_status ?? "").toLowerCase() === "delivered",
    items,
  };
}

export async function submitOrderReview(input: {
  orderId: string;
  productId: string;
  rating: number;
  comment: string;
  reviewerName: string;
}): Promise<{ ok: true; review: ReviewItem } | { ok: false; error: OrderReviewError }> {
  const revCol = await getCollection("reviews");
  if (!revCol) return { ok: false, error: "not_found" };
  const rating = Math.round(Number(input.rating));
  const comment = String(input.comment || "").trim().slice(0, 1000);
  if (!(rating >= 1 && rating <= 5) || !comment) return { ok: false, error: "invalid" };

  const state = await getReviewableItems(input.orderId);
  if (!state) return { ok: false, error: "not_found" };
  if (!state.delivered) return { ok: false, error: "not_delivered" };
  const item = state.items.find((i) => i.productId === input.productId);
  if (!item) return { ok: false, error: "not_in_order" };
  if (item.reviewed) return { ok: false, error: "duplicate" };

  const id = `rev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  await revCol.insertOne({
    id,
    productId: input.productId,
    product_name: item.name,
    name: input.reviewerName.slice(0, 100),
    rating,
    comment,
    is_verified: true,
    status: "pending",
    orderId: input.orderId,
    createdAt: new Date().toISOString(),
  });
  return {
    ok: true,
    review: { id, name: input.reviewerName, rating, comment, productName: item.name, date: "Just now", verified: true, status: "pending" },
  };
}
