import fs from "fs";
import path from "path";
import type { Product } from "@/types";
import { getCollection } from "./db";
import { rethrowIfDatabaseRequired, jsonWritesAllowed } from "./data-mode";
import { getProductByIdFromDb, isProductPubliclyVisible } from "./products-store";
import { log } from "./logger";

export interface SpotlightVariant {
  size: string;
  price: number;
  mrp?: number;
  isPopular?: boolean;
}

export interface SpotlightFeature {
  title: string;
  icon?: string;
}

export interface SpotlightProductData {
  enabled: boolean;
  /** The real catalogue product this spotlight sells (spotlight_product.product_id). */
  productId?: string | null;
  badge: string;
  title: string;
  description: string;
  image: string;
  rating?: number;
  reviewCount?: number;
  features: SpotlightFeature[];
  variants: SpotlightVariant[];
  trustBadges?: {
    securePackagingText: string;
    freshDeliveryText: string;
  };
  /**
   * Resolved on read, never stored: the linked product when it is published (not archived / unpublished).
   * Its id, prices and stock are what the storefront uses for Add to Cart.
   */
  linkedProduct?: Product | null;
  /** Resolved on read: a product is linked but is not currently available in the shop. */
  linkedProductUnavailable?: boolean;
}

/**
 * Prices shown in the spotlight always come from the linked product (its variants, or its base price).
 * Without an available linked product there is no price and no Add to Cart (the section shows "View in shop").
 */
export function variantsFromProduct(product: Product): SpotlightVariant[] {
  if (product.variants && product.variants.length > 0) {
    return product.variants
      .map((v, i) => ({
        size: v.size || product.weight || `Option ${i + 1}`,
        price: Number(v.price ?? product.price) || 0,
        mrp: v.mrp && Number(v.mrp) > Number(v.price ?? product.price) ? Number(v.mrp) : undefined,
        isPopular: i === 0,
      }))
      .filter((v) => v.price > 0);
  }
  const price = Number(product.price) || 0;
  if (price <= 0) return [];
  return [
    {
      size: product.weight || "Standard",
      price,
      mrp: product.mrp && Number(product.mrp) > price ? Number(product.mrp) : undefined,
      isPopular: true,
    },
  ];
}

/** Attaches the linked product (if available) and derives the displayed prices from it. */
export async function resolveSpotlightProduct(data: SpotlightProductData): Promise<SpotlightProductData> {
  const productId = data.productId ? String(data.productId) : "";
  if (!productId) {
    return { ...data, productId: null, linkedProduct: null, linkedProductUnavailable: false, variants: [] };
  }
  const product = await getProductByIdFromDb(productId);
  if (!product || !isProductPubliclyVisible(product)) {
    return { ...data, productId, linkedProduct: null, linkedProductUnavailable: true, variants: [] };
  }
  return {
    ...data,
    productId,
    title: data.title || product.displayName || product.name,
    description: data.description || product.description,
    image: data.image || product.image,
    linkedProduct: product,
    linkedProductUnavailable: false,
    variants: variantsFromProduct(product),
  };
}

const DATA_FILE = path.join(process.cwd(), "src", "data", "spotlight-product.json");

const DEFAULT_SPOTLIGHT: SpotlightProductData = {
  enabled: true,
  badge: "DAILY ECO ESSENTIALS",
  title: "Signature Magic Box",
  description:
    "Handcrafted multi-layer surprise magic box with custom photos, mini chocolates, and warm fairy lights.",
  image: "/images/buddy/prod-magic-box.png",
  rating: 0,
  reviewCount: 0,
  features: [
    { title: "Handcrafted Layers", icon: "sparkles" },
    { title: "Deep Combing", icon: "sparkles" },
    { title: "Coconut Oil Friendly", icon: "drop" },
  ],
  variants: [
    { size: "Standard (60% Intro Offer)", price: 380, isPopular: true },
  ],
  trustBadges: {
    securePackagingText: "Careful Packaging",
    freshDeliveryText: "Pan-India Dispatch",
  },
};

export function mapDbRowToSpotlight(row: any): SpotlightProductData {
  let features = DEFAULT_SPOTLIGHT.features;
  if (Array.isArray(row.features_json)) {
    features = row.features_json;
  } else if (typeof row.features_json === "string") {
    try {
      features = JSON.parse(row.features_json);
    } catch {}
  }

  let variants = DEFAULT_SPOTLIGHT.variants;
  if (Array.isArray(row.variants_json)) {
    variants = row.variants_json;
  } else if (typeof row.variants_json === "string") {
    try {
      variants = JSON.parse(row.variants_json);
    } catch {}
  }

  let trustBadges = DEFAULT_SPOTLIGHT.trustBadges;
  if (row.trust_badges_json && typeof row.trust_badges_json === "object") {
    trustBadges = row.trust_badges_json;
  } else if (typeof row.trust_badges_json === "string") {
    try {
      trustBadges = JSON.parse(row.trust_badges_json);
    } catch {}
  }

  return {
    enabled: row.enabled !== false,
    productId: row.product_id ? String(row.product_id) : null,
    badge: row.badge || "OUR SIGNATURE PRODUCT",
    title: row.title || "SIGNATURE MAGIC BOX",
    description: row.description || "",
    image: row.image || "/images/buddy/prod-magic-box.png",
    // Ratings come only from real reviews; never default to an invented score
    rating: Number(row.rating) || 0,
    reviewCount: Number(row.review_count) || 0,
    features,
    variants,
    trustBadges,
  };
}

/** Stored spotlight settings, without resolving the linked product. */
async function readStoredSpotlight(): Promise<SpotlightProductData> {
  try {
    const col = await getCollection("spotlight_product");
    if (col) {
      const doc = await col.findOne({ id: 1 });
      if (doc) return mapDbRowToSpotlight(doc);
    }
  } catch (err: any) {
    rethrowIfDatabaseRequired(err);
    log.error("spotlight-store", err.message, { message: "spotlight-store getSpotlightProductFromDb error" });
  }

  return getSpotlightProduct();
}

/** Spotlight for display: stored settings + the linked product with its real prices and stock. */
export async function getSpotlightProductFromDb(): Promise<SpotlightProductData> {
  return resolveSpotlightProduct(await readStoredSpotlight());
}

/** Only the fields an admin may store. Prices are never stored from the form: they come from the product. */
function editableSpotlightFields(data: Partial<SpotlightProductData>): Partial<SpotlightProductData> {
  const out: Partial<SpotlightProductData> = {};
  if (data.enabled !== undefined) out.enabled = Boolean(data.enabled);
  if (data.productId !== undefined) out.productId = data.productId ? String(data.productId).trim() : null;
  if (data.badge !== undefined) out.badge = String(data.badge ?? "");
  if (data.title !== undefined) out.title = String(data.title ?? "");
  if (data.description !== undefined) out.description = String(data.description ?? "");
  if (data.image !== undefined) out.image = String(data.image ?? "");
  if (Array.isArray(data.features)) {
    out.features = data.features
      .map((f) => ({ title: String(f?.title ?? "").trim(), icon: f?.icon ? String(f.icon) : undefined }))
      .filter((f) => f.title);
  }
  if (data.trustBadges) out.trustBadges = data.trustBadges;
  return out;
}

export async function saveSpotlightProductToDb(rawData: Partial<SpotlightProductData>): Promise<SpotlightProductData> {
  const data = editableSpotlightFields(rawData);
  try {
    const col = await getCollection("spotlight_product");
    if (col) {
      const current = await readStoredSpotlight();
      const updated: SpotlightProductData = {
        ...current,
        ...data,
        features: data.features ?? current.features,
        variants: data.variants ?? current.variants,
        trustBadges: {
          securePackagingText:
            data.trustBadges?.securePackagingText ??
            current.trustBadges?.securePackagingText ??
            "Gift-Safe Packaging",
          freshDeliveryText:
            data.trustBadges?.freshDeliveryText ??
            current.trustBadges?.freshDeliveryText ??
            "Pan-India Dispatch",
        },
      };

      await col.updateOne(
        { id: 1 },
        {
          $set: {
            id: 1,
            enabled: updated.enabled,
            badge: updated.badge,
            title: updated.title,
            description: updated.description,
            image: updated.image,
            rating: updated.rating || 0,
            review_count: updated.reviewCount || 0,
            features_json: updated.features,
            variants_json: updated.variants,
            trust_badges_json: updated.trustBadges,
            product_id: updated.productId || null,
            updated_at: new Date().toISOString(),
          },
        },
        { upsert: true }
      );

      return resolveSpotlightProduct(updated);
    }
  } catch (err: any) {
    rethrowIfDatabaseRequired(err);
    log.error("spotlight-store", err.message, { message: "spotlight-store saveSpotlightProductToDb error" });
  }

  return resolveSpotlightProduct(saveSpotlightProduct(data));
}

// ================= Legacy File Helpers (Fallback Only) =================
export function getSpotlightProduct(): SpotlightProductData {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      return DEFAULT_SPOTLIGHT;
    }
    const content = fs.readFileSync(DATA_FILE, "utf-8");
    const parsed = JSON.parse(content || "{}");
    return { ...DEFAULT_SPOTLIGHT, ...parsed };
  } catch (err) {
    log.error("spotlight-store", err, { message: "Error reading spotlight data file" });
    return DEFAULT_SPOTLIGHT;
  }
}

export function saveSpotlightProduct(data: Partial<SpotlightProductData>): SpotlightProductData {
  if (!jsonWritesAllowed()) return { ...getSpotlightProduct(), ...data } as SpotlightProductData;
  try {
    const current = getSpotlightProduct();
    const updated: SpotlightProductData = {
      ...current,
      ...data,
      features: data.features ?? current.features,
      variants: data.variants ?? current.variants,
      trustBadges: {
        securePackagingText:
          data.trustBadges?.securePackagingText ??
          current.trustBadges?.securePackagingText ??
          "Secure Packaging",
        freshDeliveryText:
          data.trustBadges?.freshDeliveryText ??
          current.trustBadges?.freshDeliveryText ??
          "Fresh delivery",
      },
    };

    const dir = path.dirname(DATA_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const { linkedProduct: _lp, linkedProductUnavailable: _lu, ...toStore } = updated;
    fs.writeFileSync(DATA_FILE, JSON.stringify(toStore, null, 2), "utf-8");
    return updated;
  } catch (err) {
    log.error("spotlight-store", err, { message: "Error writing spotlight data file" });
    throw new Error("Failed to save spotlight product data");
  }
}
