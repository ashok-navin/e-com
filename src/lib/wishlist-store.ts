import crypto from "crypto";
import { getCollection } from "./db";
import { rethrowIfDatabaseRequired } from "./data-mode";
import { log } from "./logger";

export const WISHLIST_SID_COOKIE = "buddy_wishlist_sid";

export function newGuestWishlistToken(): string {
  return `wl_${crypto.randomBytes(24).toString("hex")}`;
}

function ownerFilter(customerId?: string, guestToken?: string) {
  if (customerId) return { customerId };
  if (guestToken) return { guestToken };
  return null;
}

export async function getWishlistIdsFromDb(customerId?: string, guestToken?: string): Promise<string[]> {
  const filter = ownerFilter(customerId, guestToken);
  const col = await getCollection("wishlists");
  if (!col || !filter) return [];

  try {
    const doc = await col.findOne(filter);
    return Array.isArray(doc?.productIds) ? doc.productIds.map(String) : [];
  } catch (err) {
    rethrowIfDatabaseRequired(err);
    log.error("wishlist-store", err, { message: "getWishlistIdsFromDb error" });
    return [];
  }
}

export async function replaceWishlistIdsInDb(params: {
  customerId?: string;
  guestToken?: string;
  productIds: string[];
}): Promise<string[]> {
  const filter = ownerFilter(params.customerId, params.guestToken);
  const col = await getCollection("wishlists");
  if (!col || !filter) return [];

  const uniqueIds = Array.from(new Set(params.productIds.filter((id) => typeof id === "string" && id.trim())));
  try {
    await col.updateOne(
      filter,
      { $set: { ...filter, productIds: uniqueIds, updatedAt: new Date().toISOString() } },
      { upsert: true }
    );
    return uniqueIds;
  } catch (err) {
    rethrowIfDatabaseRequired(err);
    log.error("wishlist-store", err, { message: "replaceWishlistIdsInDb error" });
    return [];
  }
}

export async function toggleWishlistIdInDb(params: {
  customerId?: string;
  guestToken?: string;
  productId: string;
}): Promise<{ ids: string[]; saved: boolean }> {
  const filter = ownerFilter(params.customerId, params.guestToken);
  const col = await getCollection("wishlists");
  if (!col || !filter) return { ids: [], saved: false };

  try {
    const existing = await getWishlistIdsFromDb(params.customerId, params.guestToken);
    const has = existing.includes(params.productId);
    const next = has ? existing.filter((id) => id !== params.productId) : [...existing, params.productId];
    await replaceWishlistIdsInDb({ ...params, productIds: next });
    return { ids: next, saved: !has };
  } catch (err) {
    rethrowIfDatabaseRequired(err);
    log.error("wishlist-store", err, { message: "toggleWishlistIdInDb error" });
    return { ids: [], saved: false };
  }
}

export async function mergeGuestWishlistIntoCustomer(guestToken: string | undefined, customerId: string): Promise<void> {
  const col = await getCollection("wishlists");
  if (!col || !guestToken || !customerId) return;

  try {
    const guestDoc = await col.findOne({ guestToken });
    const guestIds: string[] = Array.isArray(guestDoc?.productIds) ? guestDoc.productIds.map(String) : [];
    if (guestIds.length === 0) return;

    const custIds = await getWishlistIdsFromDb(customerId);
    const merged = Array.from(new Set([...custIds, ...guestIds]));
    await replaceWishlistIdsInDb({ customerId, productIds: merged });
    await col.deleteOne({ guestToken });
  } catch (err) {
    log.error("wishlist-store", err, { message: "mergeGuestWishlistIntoCustomer error" });
  }
}
