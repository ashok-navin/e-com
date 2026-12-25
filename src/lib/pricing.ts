import { getProductsFromDb } from "./products-store";
import { getCombosFromDb } from "./combos-store";
import { getStoreSettingsFromDb, calculateDeliveryCharge } from "./store-settings";
import { validateCouponInDb } from "./coupons-store";

/**
 * Server-side pricing. The browser only sends WHAT is in the cart (id, quantity, pack size);
 * every price, delivery fee and discount is recomputed here from the database.
 */

export interface CartLineInput {
  id: string;
  quantity: number;
  weight?: string;
}

export interface PricedLine {
  id: string;
  name: string;
  weight: string;
  price: number;
  image: string;
  quantity: number;
  lineTotal: number;
  categorySlug?: string;
  /** Which table the stock lives in (older saved checkouts may not have it) */
  kind?: "product" | "combo";
}

export type PriceResult =
  | {
      ok: true;
      items: PricedLine[];
      subtotal: number;
      deliveryCharge: number;
      discount: number;
      couponCode?: string;
      total: number;
    }
  | { ok: false; error: string };

/** Shown when an order can't be priced because delivery fees aren't confirmed yet */
export { DELIVERY_NOT_SET_UP } from "./delivery-rules";
import { DELIVERY_NOT_SET_UP } from "./delivery-rules";

const MAX_LINES = 50;
const MAX_QTY = 50;

export function parseCartLines(raw: unknown): CartLineInput[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_LINES) return null;
  const lines: CartLineInput[] = [];
  for (const r of raw) {
    const id = typeof r?.id === "string" ? r.id.trim().slice(0, 120) : "";
    const quantity = Math.floor(Number(r?.quantity));
    if (!id || !Number.isFinite(quantity) || quantity < 1 || quantity > MAX_QTY) return null;
    lines.push({
      id,
      quantity,
      weight: typeof r?.weight === "string" ? r.weight.trim().slice(0, 60) : undefined,
    });
  }
  return lines;
}

/** Resolves cart lines to real products/combos with real prices and stock checks. */
export async function resolveLines(
  lines: CartLineInput[]
): Promise<{ ok: true; items: PricedLine[] } | { ok: false; error: string }> {
  const [products, combos] = await Promise.all([getProductsFromDb("published"), getCombosFromDb(true)]);
  const items: PricedLine[] = [];

  for (const line of lines) {
    const product = products.find((p) => p.id === line.id || p.slug === line.id);
    if (product) {
      const out =
        product.inStock === false || (product.stock !== undefined && product.stock !== null && product.stock <= 0);
      if (out) return { ok: false, error: `${product.name} is currently out of stock.` };
      if (product.stock !== undefined && product.stock !== null && line.quantity > product.stock) {
        return { ok: false, error: `Only ${product.stock} of ${product.name} are available.` };
      }

      const weight = line.weight || product.weight || "Standard";
      const variant = product.variants?.find((v) => v.size === weight);
      const price = Number(variant?.price ?? product.price);
      if (!Number.isFinite(price) || price <= 0) {
        return { ok: false, error: `${product.name} is not available right now.` };
      }

      items.push({
        id: product.id,
        name: product.name,
        weight,
        price,
        image: product.image,
        quantity: line.quantity,
        lineTotal: price * line.quantity,
        categorySlug: product.categorySlug,
        kind: "product",
      });
      continue;
    }

    const combo = combos.find((c) => c.id === line.id || c.slug === line.id);
    if (combo) {
      const out = combo.inStock === false || (combo.stock !== undefined && combo.stock !== null && combo.stock <= 0);
      if (out) return { ok: false, error: `${combo.title} is currently out of stock.` };
      if (combo.stock !== undefined && combo.stock !== null && line.quantity > combo.stock) {
        return { ok: false, error: `Only ${combo.stock} of ${combo.title} are available.` };
      }
      const price = Number(combo.price);
      items.push({
        id: combo.id,
        name: combo.title,
        weight: line.weight || "Combo",
        price,
        image: combo.image,
        quantity: line.quantity,
        lineTotal: price * line.quantity,
        kind: "combo",
      });
      continue;
    }

    return { ok: false, error: "One of the items in your cart is no longer available. Please refresh your cart." };
  }

  return { ok: true, items };
}

/** Full server-side price for a cart: items, delivery fee, coupon discount and total (all in rupees). */
export async function priceCart(lines: CartLineInput[], couponCode?: string, customerEmail?: string): Promise<PriceResult> {
  const resolved = await resolveLines(lines);
  if (!resolved.ok) return resolved;

  const items = resolved.items;
  const subtotal = items.reduce((sum, l) => sum + l.lineTotal, 0);

  const settings = await getStoreSettingsFromDb();
  const deliveryCharge = calculateDeliveryCharge(subtotal, settings);
  if (deliveryCharge === null) {
    return { ok: false, error: DELIVERY_NOT_SET_UP };
  }

  let discount = 0;
  let appliedCode: string | undefined;
  const code = (couponCode || "").trim();
  if (code) {
    const result = await validateCouponInDb(
      code,
      subtotal,
      items.map((l) => ({ categorySlug: l.categorySlug, lineTotal: l.lineTotal })),
      customerEmail
    );
    if (!result.valid) {
      return { ok: false, error: result.error || "This coupon cannot be applied." };
    }
    discount = result.discount;
    appliedCode = result.coupon?.code || code.toUpperCase();
  }

  const total = Math.max(0, subtotal + deliveryCharge - discount);
  return { ok: true, items, subtotal, deliveryCharge, discount, couponCode: appliedCode, total };
}
