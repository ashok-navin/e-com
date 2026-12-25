import fs from "fs";
import path from "path";
import { Product } from "@/types";
import { getCollection } from "./db";
import { rethrowIfDatabaseRequired, jsonWritesAllowed, isDatabaseConfigured } from "./data-mode";
import { log } from "./logger";
import { cleanTamilInput } from "./i18n/content";

const DATA_FILE = path.join(process.cwd(), "src", "data", "custom-products.json");

export function syncProductToPostgres(p: Product): void {
  getCollection("products")
    .then((col) => {
      if (!col) return;
      const now = new Date().toISOString();
      return col.updateOne({ id: p.id }, { $set: { ...p, updatedAt: now } }, { upsert: true });
    })
    .catch((err) => {
      log.error("products-store", err?.message || err, { message: "Failed to sync product to MongoDB" });
    });
}

export function mapDbRowToProduct(row: any): Product {
  let images: string[] = [];
  if (Array.isArray(row.images)) {
    images = row.images;
  } else if (typeof row.images === "string") {
    try {
      const parsed = JSON.parse(row.images);
      if (Array.isArray(parsed)) images = parsed;
      else if (typeof parsed === "string") images = [parsed];
    } catch {
      if (row.images.startsWith("/") || row.images.startsWith("http")) images = [row.images];
    }
  }
  if (images.length === 0 && row.image) images = [row.image];
  if (images.length === 0) images = ["/images/buddy/prod-bouquet.png"];

  const primaryImage = images[0] || row.image || "/images/buddy/prod-bouquet.png";
  const collectionTags: string[] = Array.isArray(row.collectionTags)
    ? row.collectionTags
    : Array.isArray(row.collection_tags)
    ? row.collection_tags
    : [];

  const archived = Boolean(row.archivedAt ?? row.archived_at) || row.status === "Archived";
  const mrpRaw = row.mrp ?? row.originalPrice ?? row.original_price;
  const parsedMrp = mrpRaw !== null && mrpRaw !== undefined && Number(mrpRaw) > 0 ? Number(mrpRaw) : undefined;
  const stockNum = Math.max(0, Number(row.stock) || 0);

  return {
    id: String(row.id),
    slug: String(row.slug || ""),
    name: String(row.name || "Untitled Product"),
    nameTa: row.nameTa ?? row.name_ta ?? undefined,
    descriptionTa: row.descriptionTa ?? row.description_ta ?? undefined,
    displayName: row.displayName ?? row.display_name ?? undefined,
    sku: row.sku || undefined,
    weight: row.weight || "Standard",
    price: Number(row.price) || 0,
    originalPrice: parsedMrp,
    mrp: parsedMrp,
    offerLabel: row.offerLabel ?? row.offer_label ?? undefined,
    offerBadge: row.offerBadge ?? row.offer_badge ?? undefined,
    image: primaryImage,
    images,
    category: row.category || row.category_name || "Bouquets",
    categorySlug: row.categorySlug || row.category_slug || "bouquets",
    collectionTags,
    rating: row.rating !== null && row.rating !== undefined ? Number(row.rating) : 0,
    reviewCount: Number(row.reviewCount ?? row.review_count) || 0,
    description: row.description || "",
    inStock: row.stock !== undefined && row.stock !== null ? stockNum > 0 : Boolean(row.inStock ?? row.in_stock),
    stock: stockNum,
    lowStockThreshold: row.lowStockThreshold ?? row.low_stock_threshold ?? 5,
    organicCert: row.organicCert ?? row.organic_cert ?? undefined,
    badge: row.badge || undefined,
    hsnCode: row.hsnCode ?? row.hsn_code ?? undefined,
    isFeatured: Boolean(row.isFeatured ?? row.is_featured),
    isGiftIdea: Boolean(row.isGiftIdea ?? row.is_gift_idea),
    benefits: Array.isArray(row.benefits) ? row.benefits : [],
    nutrition: row.nutrition || undefined,
    variants: Array.isArray(row.variants) ? row.variants : [],
    status: archived ? "Archived" : row.status || "Published",
    salesCountMode: (row.salesCountMode ?? row.sales_count_mode) === "manual" ? "manual" : "website",
    manualSalesCount: Number(row.manualSalesCount ?? row.manual_sales_count) || 0,
    metaTitle: row.metaTitle ?? row.meta_title ?? row.name ?? undefined,
    metaDescription: row.metaDescription ?? row.meta_description ?? row.description ?? undefined,
    wholesaleEligible: Boolean(row.wholesaleEligible ?? row.wholesale_eligible),
    wholesalePrice:
      (row.wholesalePrice ?? row.wholesale_price) !== null && (row.wholesalePrice ?? row.wholesale_price) !== undefined
        ? Number(row.wholesalePrice ?? row.wholesale_price)
        : undefined,
    minOrderQty: Number(row.minOrderQty ?? row.min_order_qty ?? 1),
    usageDurationDays:
      (row.usageDurationDays ?? row.usage_duration_days) !== null &&
      (row.usageDurationDays ?? row.usage_duration_days) !== undefined
        ? Number(row.usageDurationDays ?? row.usage_duration_days)
        : undefined,
    resaleReminderDaysBefore:
      (row.resaleReminderDaysBefore ?? row.resale_reminder_days_before) !== null &&
      (row.resaleReminderDaysBefore ?? row.resale_reminder_days_before) !== undefined
        ? Number(row.resaleReminderDaysBefore ?? row.resale_reminder_days_before)
        : undefined,
  };
}

export function isProductArchived(p: Pick<Product, "status">): boolean {
  return p.status === "Archived";
}

export function isProductPubliclyVisible(p: Pick<Product, "status">): boolean {
  return p.status !== "Unpublished" && p.status !== "Archived" && p.status !== "Draft";
}

export async function getProductsFromDb(status?: string): Promise<Product[]> {
  const col = await getCollection("products");
  if (col) {
    try {
      const rows = await col.find({}).sort({ isFeatured: -1, createdAt: -1, id: 1 }).toArray();
      const prods = rows.map(mapDbRowToProduct);
      if (status === "published") return prods.filter(isProductPubliclyVisible);
      if (status === "archived") return prods.filter(isProductArchived);
      return prods;
    } catch (err: any) {
      rethrowIfDatabaseRequired(err);
      log.error("products-store", err.message, { message: "Error fetching products from DB" });
    }
  }
  if (status === "archived") return getAllProducts().filter(isProductArchived);
  return status === "published" ? getPublishedProducts() : getAllProducts();
}

export async function getProductByIdFromDb(id: string): Promise<Product | null> {
  const col = await getCollection("products");
  if (col) {
    try {
      const doc = await col.findOne({ id });
      if (doc) return mapDbRowToProduct(doc);
      return null;
    } catch (err: any) {
      rethrowIfDatabaseRequired(err);
      log.error("products-store", err.message, { message: "Error fetching product by id from DB" });
    }
  }
  return getProductById(id) || null;
}

export async function getProductBySlugFromDb(
  slug: string,
  opts: { includeArchived?: boolean } = {}
): Promise<Product | null> {
  const found = await findProductBySlug(slug);
  if (found && !opts.includeArchived && isProductArchived(found)) return null;
  return found;
}

async function findProductBySlug(slug: string): Promise<Product | null> {
  const clean = decodeURIComponent(slug).toLowerCase().trim();
  const col = await getCollection("products");
  if (col) {
    try {
      const docs = await col.find({}).toArray();
      const hit = docs.find(
        (p) => String(p.slug || "").toLowerCase().trim() === clean || String(p.id || "").toLowerCase().trim() === clean
      );
      if (hit) return mapDbRowToProduct(hit);
    } catch (err: any) {
      rethrowIfDatabaseRequired(err);
      log.error("products-store", err.message, { message: "Error fetching product by slug from DB" });
    }
  }
  return getProductBySlug(slug) || null;
}

export async function addProductToDb(body: any, _opts: { client?: any } = {}): Promise<Product> {
  const col = await getCollection("products");
  const id = body.id || `prod-${Date.now()}`;
  const slug =
    body.slug ||
    (body.name || "new-product")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

  const categoryName = body.category || "Bouquets";
  const categorySlug = body.categorySlug || getCategorySlugByName(categoryName);
  const mainVariant = body.variants && body.variants.length > 0 ? body.variants[0] : null;
  const finalWeight = body.weight || mainVariant?.size || "Standard";
  const finalPrice = Number(body.price) || Number(mainVariant?.price) || 0;
  const finalMrp = body.mrp ? Number(body.mrp) : undefined;
  const fallbackImage = body.image || body.images?.[0] || "/images/buddy/prod-bouquet.png";
  const stockQty = body.stock !== undefined ? Math.max(0, Number(body.stock)) : 50;
  const inStockVal = stockQty > 0 && body.inStock !== false;
  const imagesArr =
    Array.isArray(body.images) && body.images.length > 0 ? body.images : body.image ? [body.image] : [fallbackImage];

  if (col) {
    const now = new Date().toISOString();
    const doc: Product & { createdAt: string; updatedAt: string } = {
      id,
      slug,
      name: body.name.trim(),
      nameTa: cleanTamilInput(body.nameTa) || undefined,
      descriptionTa: cleanTamilInput(body.descriptionTa) || undefined,
      displayName: body.displayName || undefined,
      sku: body.sku || undefined,
      weight: finalWeight,
      price: finalPrice,
      mrp: finalMrp,
      offerLabel: body.offerLabel || undefined,
      offerBadge: body.offerBadge || undefined,
      image: imagesArr[0] || fallbackImage,
      images: imagesArr,
      category: categoryName,
      categorySlug,
      collectionTags: Array.isArray(body.collectionTags) ? body.collectionTags : undefined,
      rating: Number(body.rating) || 0,
      reviewCount: Number(body.reviewCount) || 0,
      description: body.description || "",
      inStock: inStockVal,
      stock: stockQty,
      lowStockThreshold: body.lowStockThreshold !== undefined ? Number(body.lowStockThreshold) : 5,
      organicCert: body.organicCert || undefined,
      badge: body.badge || undefined,
      hsnCode: body.hsnCode || undefined,
      isFeatured: Boolean(body.isFeatured),
      isGiftIdea: body.isGiftIdea === true,
      benefits: Array.isArray(body.benefits) ? body.benefits : [],
      nutrition: body.nutrition || undefined,
      variants: Array.isArray(body.variants) ? body.variants : [],
      status: body.status || "Published",
      salesCountMode: body.salesCountMode === "manual" ? "manual" : "website",
      manualSalesCount: Number(body.manualSalesCount) || 0,
      metaTitle: body.metaTitle || body.name.trim(),
      metaDescription: body.metaDescription || body.description || "",
      wholesaleEligible: Boolean(body.wholesaleEligible),
      wholesalePrice: body.wholesalePrice !== undefined ? Number(body.wholesalePrice) : undefined,
      minOrderQty: body.minOrderQty !== undefined ? Number(body.minOrderQty) : 1,
      usageDurationDays: body.usageDurationDays !== undefined ? Number(body.usageDurationDays) : undefined,
      resaleReminderDaysBefore:
        body.resaleReminderDaysBefore !== undefined ? Number(body.resaleReminderDaysBefore) : undefined,
      createdAt: now,
      updatedAt: now,
    };
    await col.insertOne(doc);
    return mapDbRowToProduct(doc);
  }
  return addProduct(body);
}

export async function updateProductInDb(id: string, updates: Partial<Product>): Promise<Product | null> {
  const col = await getCollection("products");
  if (col) {
    try {
      const existing = await col.findOne({ id });
      if (!existing) return null;

      const setFields: Record<string, any> = { ...updates, updatedAt: new Date().toISOString() };
      if (updates.category && !updates.categorySlug) {
        setFields.categorySlug = getCategorySlugByName(updates.category);
      }
      if (updates.stock !== undefined) {
        const s = Math.max(0, Number(updates.stock));
        setFields.stock = s;
        setFields.inStock = s > 0 && updates.inStock !== false;
      }
      if (updates.nameTa !== undefined) setFields.nameTa = cleanTamilInput(updates.nameTa) || undefined;
      if (updates.descriptionTa !== undefined) setFields.descriptionTa = cleanTamilInput(updates.descriptionTa) || undefined;
      if (Array.isArray(updates.images) && updates.images.length > 0 && !updates.image) {
        setFields.image = updates.images[0];
      }

      const updated = await col.findOneAndUpdate({ id }, { $set: setFields }, { returnDocument: "after" });
      return updated ? mapDbRowToProduct(updated) : null;
    } catch (err: any) {
      rethrowIfDatabaseRequired(err);
      log.error("products-store", err.message, { message: "Error updating product in DB" });
    }
  }
  return updateProduct(id, updates);
}

export async function deleteProductFromDb(id: string): Promise<boolean> {
  const col = await getCollection("products");
  if (col) {
    try {
      const res = await col.deleteOne({ id });
      return res.deletedCount > 0;
    } catch (err: any) {
      rethrowIfDatabaseRequired(err);
      log.error("products-store", err.message, { message: "Error deleting product from DB" });
    }
  }
  return deleteProduct(id);
}

export const CATEGORY_MAP: Record<string, string> = {
  "Bouquets": "bouquets",
  "Gift Items & Chocolates": "gift-items-chocolates",
  "Keychains": "keychains",
  "Homemade Toys": "homemade-toys",
  "Proposal & Greeting Cards": "proposal-greeting-cards",
  "Magic Boxes": "magic-boxes",
};

const CATEGORIES_FILE = path.join(process.cwd(), "src", "data", "custom-categories.json");

export function getCategorySlugByName(name: string): string {
  try {
    if (fs.existsSync(CATEGORIES_FILE)) {
      const cats = JSON.parse(fs.readFileSync(CATEGORIES_FILE, "utf-8") || "[]");
      const found = cats.find((c: any) => c.name?.toLowerCase() === name.toLowerCase());
      if (found && found.slug) return found.slug;
    }
  } catch {}
  return (
    CATEGORY_MAP[name] ||
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
  );
}

export function getCustomProducts(): Product[] {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      fs.writeFileSync(DATA_FILE, "[]", "utf-8");
      return [];
    }
    const content = fs.readFileSync(DATA_FILE, "utf-8");
    return JSON.parse(content || "[]");
  } catch (err) {
    log.error("products-store", err, { message: "Error reading products DB" });
    return [];
  }
}

export function saveCustomProducts(products: Product[]): void {
  if (!jsonWritesAllowed()) return;
  try {
    const dir = path.dirname(DATA_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(products, null, 2), "utf-8");
  } catch (err) {
    log.error("products-store", err, { message: "Error saving products DB" });
  }
}

export function decrementProductStockInJson(target: string, quantity: number): void {
  try {
    const products = getCustomProducts();
    const clean = target.toLowerCase().trim();
    const p = products.find(
      (prod) =>
        prod.id.toLowerCase() === clean ||
        prod.slug.toLowerCase() === clean ||
        prod.name.toLowerCase() === clean
    );
    if (p) {
      p.stock = Math.max(0, (Number(p.stock) || 0) - quantity);
      p.inStock = p.stock > 0;
      saveCustomProducts(products);
    }
  } catch (err) {
    log.error("products-store", err, { message: "decrementProductStockInJson error" });
  }
}

export async function decrementProductStockInDb(
  productIdOrSlugOrName: string,
  quantity: number
): Promise<boolean> {
  const qty = Math.max(1, Number(quantity) || 1);
  const target = String(productIdOrSlugOrName || "").trim();
  if (!target) return false;

  const col = await getCollection("products");
  if (col) {
    try {
      const doc = await col.findOne({
        $or: [
          { id: target },
          { slug: target },
          { name: { $regex: `^${target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" } },
        ],
      });
      if (doc) {
        const nextStock = Math.max(0, Number(doc.stock ?? 50) - qty);
        await col.updateOne(
          { id: doc.id },
          { $set: { stock: nextStock, inStock: nextStock > 0, updatedAt: new Date().toISOString() } }
        );
        return true;
      }
    } catch (err: any) {
      rethrowIfDatabaseRequired(err);
      log.error("products-store", err.message, { message: "decrementProductStockInDb error" });
    }
  }

  decrementProductStockInJson(target, qty);
  return true;
}

export function getAllProducts(): Product[] {
  return getCustomProducts();
}

export function getPublishedProducts(): Product[] {
  return getAllProducts().filter((p) => p.status !== "Unpublished");
}

export function getProductBySlug(slug: string): Product | undefined {
  if (!slug) return undefined;
  const cleanSlug = decodeURIComponent(slug).toLowerCase().trim();
  return getAllProducts().find(
    (p) => p.slug?.toLowerCase().trim() === cleanSlug || p.id?.toLowerCase().trim() === cleanSlug
  );
}

export function getProductById(id: string): Product | undefined {
  return getAllProducts().find((p) => p.id === id);
}

export function getProductsByCategory(categorySlug: string): Product[] {
  if (!categorySlug) return [];
  const cleanCatSlug = decodeURIComponent(categorySlug).toLowerCase().trim();
  return getPublishedProducts().filter(
    (p) =>
      p.categorySlug?.toLowerCase().trim() === cleanCatSlug ||
      (Array.isArray(p.collectionTags) && p.collectionTags.some((t) => t.toLowerCase().trim() === cleanCatSlug))
  );
}

export function getFeaturedProducts(): Product[] {
  const published = getPublishedProducts();
  const featured = published.filter((p) => p.isFeatured);
  return featured.length > 0 ? featured : published.slice(0, 4);
}

export function addProduct(product: Partial<Product>): Product {
  const custom = getCustomProducts();
  const categoryName = product.category || "Bouquets";
  const categorySlug = product.categorySlug || getCategorySlugByName(categoryName);
  const fallbackImage = product.image || product.images?.[0] || "/images/buddy/prod-bouquet.png";
  const mainVariant = product.variants && product.variants.length > 0 ? product.variants[0] : null;
  const finalWeight = product.weight || mainVariant?.size || "Standard";
  const finalPrice = Number(product.price) || Number(mainVariant?.price) || 0;
  const finalMrp =
    product.mrp && Number(product.mrp) > 0
      ? Number(product.mrp)
      : mainVariant?.mrp && Number(mainVariant.mrp) > 0
      ? Number(mainVariant.mrp)
      : product.originalPrice && Number(product.originalPrice) > 0
      ? Number(product.originalPrice)
      : undefined;

  const newProduct: Product = {
    id: product.id || `bc-prod-${Date.now()}`,
    slug:
      product.slug ||
      (product.name || "new-product")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, ""),
    name: product.name || "Untitled Product",
    nameTa: cleanTamilInput(product.nameTa) || undefined,
    descriptionTa: cleanTamilInput(product.descriptionTa) || undefined,
    displayName: product.displayName ? String(product.displayName).trim() : undefined,
    sku: product.sku ? String(product.sku).trim() : undefined,
    weight: finalWeight,
    price: finalPrice,
    originalPrice: finalMrp,
    mrp: finalMrp,
    offerLabel: product.offerLabel ? String(product.offerLabel).trim() : undefined,
    offerBadge: product.offerBadge ? String(product.offerBadge).trim() : undefined,
    image: fallbackImage,
    images: product.images && product.images.length > 0 ? product.images : [fallbackImage],
    category: categoryName,
    categorySlug,
    collectionTags: Array.isArray(product.collectionTags) ? product.collectionTags : [],
    rating: product.rating !== undefined ? Number(product.rating) : 0,
    reviewCount: product.reviewCount || 0,
    description: product.description || "",
    inStock: product.inStock !== undefined ? product.inStock : Number(product.stock ?? 50) > 0,
    stock: product.stock !== undefined ? Number(product.stock) : 50,
    lowStockThreshold: product.lowStockThreshold !== undefined ? Number(product.lowStockThreshold) : 5,
    status: product.status || "Published",
    variants: product.variants || [],
    organicCert: product.organicCert || undefined,
    badge: product.badge || undefined,
    isFeatured: Boolean(product.isFeatured),
    isGiftIdea: Boolean(product.isGiftIdea),
    salesCountMode: product.salesCountMode || "website",
    manualSalesCount: product.manualSalesCount !== undefined ? Math.max(0, Number(product.manualSalesCount)) : 0,
    benefits: Array.isArray(product.benefits) ? product.benefits.map((b) => String(b).trim()).filter(Boolean) : [],
    shippingAmount: product.shippingAmount !== undefined ? Number(product.shippingAmount) : 40,
    hsnCode: product.hsnCode !== undefined ? String(product.hsnCode).trim() : "",
    nutrition: product.nutrition || undefined,
    metaTitle: product.metaTitle || product.name || undefined,
    metaDescription: product.metaDescription || product.description || undefined,
    wholesaleEligible: Boolean(product.wholesaleEligible),
    wholesalePrice: product.wholesalePrice !== undefined ? Number(product.wholesalePrice) : undefined,
    minOrderQty: product.minOrderQty !== undefined ? Number(product.minOrderQty) : 1,
    usageDurationDays:
      product.usageDurationDays !== undefined && Number(product.usageDurationDays) > 0
        ? Number(product.usageDurationDays)
        : undefined,
    resaleReminderDaysBefore:
      product.resaleReminderDaysBefore !== undefined ? Number(product.resaleReminderDaysBefore) : undefined,
  };

  custom.unshift(newProduct);
  saveCustomProducts(custom);
  syncProductToPostgres(newProduct);
  return newProduct;
}

export function updateProduct(id: string, updates: Partial<Product>): Product | null {
  const custom = getCustomProducts();
  const index = custom.findIndex((p) => p.id === id);
  if (index === -1) return null;

  const categoryName = updates.category;
  const categorySlug = categoryName ? updates.categorySlug || getCategorySlugByName(categoryName) : undefined;
  const mainVariant = updates.variants && updates.variants.length > 0 ? updates.variants[0] : null;
  const finalWeight = updates.weight || mainVariant?.size;
  const finalPrice =
    updates.price !== undefined ? Number(updates.price) : mainVariant?.price !== undefined ? Number(mainVariant.price) : undefined;
  const finalMrp =
    updates.mrp !== undefined ? Number(updates.mrp) : mainVariant?.mrp !== undefined ? Number(mainVariant.mrp) : undefined;

  const existing = custom[index];
  const updated: Product = {
    ...existing,
    ...updates,
    category: categoryName || existing.category,
    categorySlug: categorySlug || existing.categorySlug,
    weight: finalWeight || existing.weight,
    price: finalPrice !== undefined ? finalPrice : existing.price,
    originalPrice: updates.originalPrice !== undefined ? updates.originalPrice : existing.originalPrice,
    mrp: updates.mrp !== undefined ? updates.mrp : existing.mrp,
    displayName: updates.displayName !== undefined ? updates.displayName : existing.displayName,
    offerLabel: updates.offerLabel !== undefined ? updates.offerLabel : existing.offerLabel,
    offerBadge: updates.offerBadge !== undefined ? updates.offerBadge : existing.offerBadge,
    collectionTags: updates.collectionTags !== undefined ? updates.collectionTags : existing.collectionTags || [],
    sku: updates.sku !== undefined ? updates.sku : existing.sku,
    lowStockThreshold:
      updates.lowStockThreshold !== undefined ? Number(updates.lowStockThreshold) : existing.lowStockThreshold ?? 5,
    wholesaleEligible:
      updates.wholesaleEligible !== undefined ? Boolean(updates.wholesaleEligible) : existing.wholesaleEligible,
    wholesalePrice: updates.wholesalePrice !== undefined ? updates.wholesalePrice : existing.wholesalePrice,
    minOrderQty: updates.minOrderQty !== undefined ? updates.minOrderQty : existing.minOrderQty,
    usageDurationDays:
      updates.usageDurationDays !== undefined
        ? Number(updates.usageDurationDays) > 0
          ? Number(updates.usageDurationDays)
          : undefined
        : existing.usageDurationDays,
    resaleReminderDaysBefore:
      updates.resaleReminderDaysBefore !== undefined
        ? updates.resaleReminderDaysBefore
        : existing.resaleReminderDaysBefore,
    stock: updates.stock !== undefined ? Number(updates.stock) : existing.stock,
    inStock: updates.stock !== undefined ? Number(updates.stock) > 0 : existing.inStock,
    status:
      isProductArchived(existing) || updates.status === "Archived"
        ? existing.status || "Published"
        : updates.status || existing.status || "Published",
    variants: updates.variants || existing.variants || [],
    benefits:
      updates.benefits !== undefined
        ? Array.isArray(updates.benefits)
          ? updates.benefits.map((b) => String(b).trim()).filter(Boolean)
          : []
        : existing.benefits || [],
    images: updates.images || existing.images || [existing.image],
    image: updates.image || (updates.images && updates.images[0]) || existing.image,
    hsnCode: updates.hsnCode !== undefined ? String(updates.hsnCode).trim() : existing.hsnCode || "",
    isFeatured: updates.isFeatured !== undefined ? Boolean(updates.isFeatured) : Boolean(existing.isFeatured),
    isGiftIdea: updates.isGiftIdea !== undefined ? Boolean(updates.isGiftIdea) : Boolean(existing.isGiftIdea),
    salesCountMode: updates.salesCountMode !== undefined ? updates.salesCountMode : existing.salesCountMode || "website",
    manualSalesCount:
      updates.manualSalesCount !== undefined ? Math.max(0, Number(updates.manualSalesCount)) : existing.manualSalesCount || 0,
    metaTitle: updates.metaTitle !== undefined ? updates.metaTitle : existing.metaTitle,
    metaDescription: updates.metaDescription !== undefined ? updates.metaDescription : existing.metaDescription,
  };

  custom[index] = updated;
  saveCustomProducts(custom);
  syncProductToPostgres(updated);
  return updated;
}

export async function setProductArchived(id: string, archived: boolean): Promise<Product | null> {
  const col = await getCollection("products");
  if (col) {
    try {
      const now = new Date().toISOString();
      const updated = await col.findOneAndUpdate(
        { id },
        {
          $set: {
            status: archived ? "Archived" : "Unpublished",
            archivedAt: archived ? now : null,
            ...(archived ? { isFeatured: false } : {}),
            updatedAt: now,
          },
        },
        { returnDocument: "after" }
      );
      return updated ? mapDbRowToProduct(updated) : null;
    } catch (err: any) {
      rethrowIfDatabaseRequired(err);
      log.error("products-store", err.message, { message: "Error archiving product in DB" });
    }
  }
  const custom = getCustomProducts();
  const index = custom.findIndex((p) => p.id === id);
  if (index === -1) return null;
  const next: Product & { archivedAt?: string } = {
    ...custom[index],
    status: archived ? "Archived" : "Unpublished",
    isFeatured: archived ? false : custom[index].isFeatured,
    archivedAt: archived ? new Date().toISOString() : undefined,
  };
  custom[index] = next;
  saveCustomProducts(custom);
  return next;
}

export async function duplicateProduct(id: string): Promise<Product | null> {
  const source = await getProductByIdFromDb(id);
  if (!source) return null;
  const all = await getProductsFromDb();
  const existingSlugs = new Set(all.map((p) => p.slug.toLowerCase()));
  let slug = `${source.slug}-copy`;
  let n = 2;
  while (existingSlugs.has(slug.toLowerCase())) slug = `${source.slug}-copy-${n++}`;

  const draft: Partial<Product> = {
    id: `prod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    slug,
    name: `${source.name} (Copy)`,
    nameTa: source.nameTa,
    descriptionTa: source.descriptionTa,
    displayName: source.displayName ? `${source.displayName} (Copy)` : undefined,
    price: source.price,
    mrp: source.mrp,
    offerLabel: source.offerLabel,
    offerBadge: source.offerBadge,
    weight: source.weight,
    category: source.category,
    categorySlug: source.categorySlug,
    collectionTags: source.collectionTags ? [...source.collectionTags] : undefined,
    description: source.description,
    image: source.image,
    images: source.images ? [...source.images] : [source.image],
    stock: 0,
    inStock: false,
    lowStockThreshold: source.lowStockThreshold,
    status: "Unpublished",
    variants: (source.variants || []).map((v) => ({ size: v.size, price: v.price, mrp: v.mrp })),
    benefits: source.benefits ? [...source.benefits] : [],
    hsnCode: source.hsnCode,
    isFeatured: false,
    salesCountMode: "website",
    manualSalesCount: 0,
    metaTitle: source.metaTitle ? `${source.metaTitle} (copy)` : undefined,
    metaDescription: source.metaDescription,
    wholesaleEligible: source.wholesaleEligible,
    wholesalePrice: source.wholesalePrice,
    minOrderQty: source.minOrderQty,
    usageDurationDays: source.usageDurationDays,
    resaleReminderDaysBefore: source.resaleReminderDaysBefore,
  };

  const created = await addProductToDb({ ...draft, stock: 0 });
  if (!isDatabaseConfigured()) return created;
  return created;
}

export function deleteProduct(id: string): boolean {
  const custom = getCustomProducts();
  const filtered = custom.filter((p) => p.id !== id);
  if (filtered.length !== custom.length) {
    saveCustomProducts(filtered);
    deleteProductFromDb(id).catch(() => {});
    return true;
  }
  return false;
}
