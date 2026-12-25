import crypto from "crypto";
import { getCollection } from "./db";
import { rethrowIfDatabaseRequired } from "./data-mode";
import { getProductsFromDb } from "./products-store";
import { getCombosFromDb } from "./combos-store";
import { log } from "./logger";
import type { CartItem, Product } from "@/types";

export const CART_SID_COOKIE = "buddy_cart_sid";

export interface CartSnapshot {
  cartId: string | null;
  items: CartItem[];
  couponCode?: string | null;
}

export function newGuestCartToken(): string {
  return `cart_${crypto.randomBytes(24).toString("hex")}`;
}

function ownerFilter(customerId?: string, guestToken?: string) {
  if (customerId) return { customerId, status: "active" };
  if (guestToken) return { guestToken, status: "active" };
  return null;
}

async function buildCatalogMap(): Promise<Map<string, Product>> {
  const [products, combos] = await Promise.all([getProductsFromDb(), getCombosFromDb()]);
  const byId = new Map<string, Product>();
  for (const p of products) byId.set(p.id, p);
  for (const c of combos) {
    byId.set(c.id, {
      id: c.id,
      slug: c.slug,
      name: c.title,
      weight: "Gift Bundle",
      price: c.price,
      mrp: c.mrp,
      image: c.image || "/images/buddy/prod-magic-box.png",
      category: "Gift Combos",
      categorySlug: "combos",
      rating: 0,
      reviewCount: 0,
      description: c.description || "",
      inStock: c.inStock !== false,
      stock: c.stock ?? 50,
      status: c.status || "Published",
    });
  }
  return byId;
}

export async function getCartFromDb(customerId?: string, guestToken?: string): Promise<CartSnapshot> {
  const filter = ownerFilter(customerId, guestToken);
  const col = await getCollection("carts");
  if (!col || !filter) return { cartId: null, items: [] };

  try {
    const doc = await col.findOne(filter);
    if (!doc) return { cartId: null, items: [] };
    const cartId = String(doc.id || doc._id);
    const storedLines: Array<{ productId: string; quantity: number; selectedWeight?: string }> = Array.isArray(doc.items)
      ? doc.items
      : [];
    if (storedLines.length === 0) {
      return { cartId, items: [], couponCode: doc.couponCode || null };
    }

    const byId = await buildCatalogMap();
    const items: CartItem[] = [];
    for (const line of storedLines) {
      const product = byId.get(String(line.productId));
      if (!product) continue;
      items.push({
        product,
        quantity: Math.max(1, Math.min(99, Number(line.quantity) || 1)),
        selectedWeight: line.selectedWeight || product.weight || undefined,
      });
    }
    return { cartId, items, couponCode: doc.couponCode || null };
  } catch (err) {
    rethrowIfDatabaseRequired(err);
    log.error("cart-store", err, { message: "getCartFromDb error" });
    return { cartId: null, items: [] };
  }
}

export async function replaceCartItemsInDb(params: {
  customerId?: string;
  guestToken?: string;
  items: Array<{ productId: string; quantity: number; selectedWeight?: string }>;
}): Promise<CartSnapshot> {
  const filter = ownerFilter(params.customerId, params.guestToken);
  const col = await getCollection("carts");
  if (!col || !filter) return { cartId: null, items: [] };

  try {
    const byId = await buildCatalogMap();
    const sanitized = params.items
      .filter((it) => byId.has(String(it.productId)))
      .map((it) => ({
        productId: String(it.productId),
        quantity: Math.max(1, Math.min(99, Math.floor(Number(it.quantity) || 1))),
        selectedWeight: it.selectedWeight || byId.get(String(it.productId))?.weight || undefined,
      }));

    await col.updateOne(
      filter,
      {
        $set: {
          ...filter,
          items: sanitized,
          updatedAt: new Date().toISOString(),
        },
        $setOnInsert: {
          id: `cart_${crypto.randomBytes(8).toString("hex")}`,
          createdAt: new Date().toISOString(),
        },
      },
      { upsert: true }
    );

    return getCartFromDb(params.customerId, params.guestToken);
  } catch (err) {
    rethrowIfDatabaseRequired(err);
    log.error("cart-store", err, { message: "replaceCartItemsInDb error" });
    return { cartId: null, items: [] };
  }
}

export async function clearCartInDb(customerId?: string, guestToken?: string): Promise<void> {
  const filter = ownerFilter(customerId, guestToken);
  const col = await getCollection("carts");
  if (!col || !filter) return;

  try {
    await col.updateOne(filter, { $set: { items: [], updatedAt: new Date().toISOString() } });
  } catch (err) {
    rethrowIfDatabaseRequired(err);
    log.error("cart-store", err, { message: "clearCartInDb error" });
  }
}

export async function mergeGuestCartIntoCustomer(guestToken: string | undefined, customerId: string): Promise<void> {
  const col = await getCollection("carts");
  if (!col || !guestToken || !customerId) return;

  try {
    const guestDoc = await col.findOne({ guestToken, status: "active" });
    const guestItems: Array<{ productId: string; quantity: number; selectedWeight?: string }> =
      Array.isArray(guestDoc?.items) ? guestDoc.items : [];
    if (guestItems.length === 0) return;

    const custDoc = await col.findOne({ customerId, status: "active" });
    const custItems: Array<{ productId: string; quantity: number; selectedWeight?: string }> =
      Array.isArray(custDoc?.items) ? custDoc.items : [];

    const merged = [...custItems];
    for (const g of guestItems) {
      const idx = merged.findIndex(
        (c) => c.productId === g.productId && (c.selectedWeight || "") === (g.selectedWeight || "")
      );
      if (idx >= 0) {
        merged[idx] = { ...merged[idx], quantity: Math.min(99, merged[idx].quantity + g.quantity) };
      } else {
        merged.push(g);
      }
    }

    await replaceCartItemsInDb({ customerId, items: merged });
    await col.deleteOne({ guestToken, status: "active" });
  } catch (err) {
    log.error("cart-store", err, { message: "mergeGuestCartIntoCustomer error" });
  }
}
