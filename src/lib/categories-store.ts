import fs from "fs";
import path from "path";
import { Category } from "@/types";
import { getAllProducts } from "@/lib/products-store";
import { getCollection } from "./db";
import { rethrowIfDatabaseRequired, jsonWritesAllowed } from "./data-mode";
import { log } from "./logger";
import { cleanTamilInput } from "./i18n/content";

const DATA_FILE = path.join(process.cwd(), "src", "data", "custom-categories.json");

export function mapDbRowToCategory(row: any): Category {
  return {
    id: String(row.id),
    slug: String(row.slug || ""),
    name: String(row.name || "Untitled Category"),
    nameTa: row.name_ta || undefined,
    descriptionTa: row.description_ta || undefined,
    image: row.image || "/images/buddy/prod-bouquet.png",
    bannerImage: row.banner_image || row.image || "/images/buddy/prod-bouquet.png",
    description: row.description || "",
    itemCount: row.live_count !== undefined ? Number(row.live_count) : Number(row.item_count) || 0,
    status: row.status || "Published",
    parentId: row.parent_id || null,
    collectionLabel: row.collection_label || undefined,
    displayOrder: row.display_order !== undefined && row.display_order !== null ? Number(row.display_order) : 0,
    menuVisible: row.menu_visible !== false,
    seoTitle: row.seo_title || undefined,
    seoDescription: row.seo_description || undefined,
  };
}

export async function getCategoriesFromDb(status?: string): Promise<Category[]> {
  const col = await getCollection("categories");
  if (col) {
    try {
      const [catDocs, prodCol] = await Promise.all([
        col.find({}).sort({ displayOrder: 1, display_order: 1, createdAt: 1, id: 1 }).toArray(),
        getCollection("products"),
      ]);
      const prodDocs = prodCol
        ? await prodCol
            .find({
              archivedAt: { $in: [null, undefined] },
              status: { $nin: ["Unpublished", "Archived"] },
            })
            .toArray()
        : [];

      const cats = catDocs.map((c) => {
        const slug = String(c.slug || "").toLowerCase().trim();
        const name = String(c.name || "").toLowerCase().trim();
        const liveCount = prodDocs.filter((p) => {
          const ps = String(p.categorySlug ?? p.category_slug ?? "").toLowerCase().trim();
          const pn = String(p.category ?? p.category_name ?? "").toLowerCase().trim();
          const tags = Array.isArray(p.collectionTags)
            ? p.collectionTags.map((t: unknown) => String(t).toLowerCase())
            : [];
          return ps === slug || pn === name || tags.includes(slug);
        }).length;
        return mapDbRowToCategory({ ...c, live_count: liveCount });
      });

      if (status === "published") {
        return cats.filter((c) => c.status !== "Unpublished" && c.status !== "Archived");
      }
      return cats;
    } catch (err: any) {
      rethrowIfDatabaseRequired(err);
      log.error("categories-store", err.message, { message: "Error fetching categories from DB" });
    }
  }
  return status === "published" ? getPublishedCategories() : getAllCategories();
}

export async function getCategoryByIdFromDb(id: string): Promise<Category | null> {
  const col = await getCollection("categories");
  if (col) {
    try {
      const doc = await col.findOne({ id });
      if (doc) return mapDbRowToCategory(doc);
      return null;
    } catch (err: any) {
      rethrowIfDatabaseRequired(err);
      log.error("categories-store", err.message, { message: "Error fetching category by id from DB" });
    }
  }
  return getAllCategories().find((c) => c.id === id) || null;
}

export async function getCategoryBySlugFromDb(slug: string): Promise<Category | null> {
  const clean = decodeURIComponent(slug).toLowerCase().trim();
  const col = await getCollection("categories");
  if (col) {
    try {
      const docs = await col.find({}).toArray();
      const hit = docs.find(
        (c) => String(c.slug || "").toLowerCase().trim() === clean || String(c.id || "").toLowerCase().trim() === clean
      );
      if (hit) return mapDbRowToCategory(hit);
    } catch (err: any) {
      rethrowIfDatabaseRequired(err);
      log.error("categories-store", err.message, { message: "Error fetching category by slug from DB" });
    }
  }
  return getCategoryBySlug(slug) || null;
}

export async function addCategoryToDb(data: Partial<Category>): Promise<Category> {
  const col = await getCollection("categories");
  const name = data.name?.trim() || "New Category";
  const slug =
    data.slug?.trim() ||
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  const id = data.id || `cat-${Date.now()}`;
  const image = data.image?.trim() || "/images/buddy/cat-bouquets.png";
  const bannerImage = data.bannerImage?.trim() || image;
  const description = data.description?.trim() || "";
  const status = data.status || "Published";
  const parentId = data.parentId || null;
  const collectionLabel = data.collectionLabel?.trim() || null;
  const displayOrder = data.displayOrder !== undefined ? Number(data.displayOrder) : 0;
  const menuVisible = data.menuVisible !== false;
  const seoTitle = data.seoTitle?.trim() || `${name} | Buddy Craftwork`;
  const seoDescription = data.seoDescription?.trim() || description;

  if (col) {
    try {
      const now = new Date().toISOString();
      const doc = {
        id,
        slug,
        name,
        image,
        banner_image: bannerImage,
        description,
        item_count: 0,
        status,
        parent_id: parentId,
        collection_label: collectionLabel,
        display_order: displayOrder,
        displayOrder,
        menu_visible: menuVisible,
        seo_title: seoTitle,
        seo_description: seoDescription,
        name_ta: data.nameTa !== undefined ? cleanTamilInput(data.nameTa) : null,
        description_ta: data.descriptionTa !== undefined ? cleanTamilInput(data.descriptionTa) : null,
        createdAt: now,
        updatedAt: now,
      };
      await col.insertOne(doc);
      try {
        addCategory({ ...data, id, slug, name, image, bannerImage, description, status });
      } catch {}
      return mapDbRowToCategory(doc);
    } catch (err: any) {
      rethrowIfDatabaseRequired(err);
      log.error("categories-store", err.message, { message: "Error adding category to DB" });
    }
  }
  return addCategory(data);
}

export async function updateCategoryInDb(id: string, updates: Partial<Category>): Promise<Category | null> {
  const col = await getCollection("categories");
  if (col) {
    try {
      const existing = await col.findOne({ id });
      if (!existing) return null;

      const setFields: Record<string, any> = {
        name: updates.name !== undefined ? updates.name.trim() : existing.name,
        slug: updates.slug !== undefined ? updates.slug.trim() : existing.slug,
        image: updates.image !== undefined ? updates.image.trim() : existing.image,
        banner_image: updates.bannerImage !== undefined ? updates.bannerImage.trim() : existing.banner_image,
        description: updates.description !== undefined ? updates.description.trim() : existing.description,
        status: updates.status || existing.status,
        parent_id: updates.parentId !== undefined ? updates.parentId || null : existing.parent_id,
        collection_label: updates.collectionLabel !== undefined ? updates.collectionLabel || null : existing.collection_label,
        display_order: updates.displayOrder !== undefined ? Number(updates.displayOrder) : Number(existing.display_order || 0),
        displayOrder: updates.displayOrder !== undefined ? Number(updates.displayOrder) : Number(existing.displayOrder || existing.display_order || 0),
        menu_visible: updates.menuVisible !== undefined ? Boolean(updates.menuVisible) : existing.menu_visible !== false,
        seo_title: updates.seoTitle !== undefined ? updates.seoTitle : existing.seo_title,
        seo_description: updates.seoDescription !== undefined ? updates.seoDescription : existing.seo_description,
        name_ta: updates.nameTa !== undefined ? cleanTamilInput(updates.nameTa) : existing.name_ta ?? null,
        description_ta: updates.descriptionTa !== undefined ? cleanTamilInput(updates.descriptionTa) : existing.description_ta ?? null,
        updatedAt: new Date().toISOString(),
      };
      const updated = await col.findOneAndUpdate({ id }, { $set: setFields }, { returnDocument: "after" });
      try {
        updateCategory(id, updates);
      } catch {}
      return mapDbRowToCategory(updated);
    } catch (err: any) {
      rethrowIfDatabaseRequired(err);
      log.error("categories-store", err.message, { message: "Error updating category in DB" });
    }
  }
  return updateCategory(id, updates);
}

export async function countProductsInCategory(categoryIdOrSlug: string): Promise<number> {
  const all = await getCategoriesFromDb();
  const cat = all.find((c) => c.id === categoryIdOrSlug || c.slug === categoryIdOrSlug);
  if (!cat) return 0;

  const col = await getCollection("products");
  if (col) {
    try {
      const prods = await col.find({}).toArray();
      const s = cat.slug.toLowerCase().trim();
      const n = cat.name.toLowerCase().trim();
      return prods.filter(
        (p) =>
          String(p.categorySlug ?? p.category_slug ?? "").toLowerCase().trim() === s ||
          String(p.category ?? p.category_name ?? "").toLowerCase().trim() === n
      ).length;
    } catch (dbErr) {
      rethrowIfDatabaseRequired(dbErr);
    }
  }

  return getAllProducts().filter(
    (p) =>
      p.categorySlug?.toLowerCase() === cat.slug.toLowerCase() ||
      p.category?.toLowerCase() === cat.name.toLowerCase()
  ).length;
}

export async function deleteCategoryFromDb(id: string): Promise<{ deleted: boolean; error?: string }> {
  const assignedCount = await countProductsInCategory(id);
  if (assignedCount > 0) {
    return {
      deleted: false,
      error: `Cannot delete category with ${assignedCount} assigned product(s). Archive/unpublish it or reassign products first.`,
    };
  }

  const col = await getCollection("categories");
  if (col) {
    try {
      const res = await col.deleteOne({ id });
      deleteCategory(id);
      return { deleted: res.deletedCount > 0 };
    } catch (err: any) {
      rethrowIfDatabaseRequired(err);
      log.error("categories-store", err.message, { message: "Error deleting category from DB" });
    }
  }
  return { deleted: deleteCategory(id) };
}

export function getCustomCategories(): Category[] {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      return [];
    }
    const content = fs.readFileSync(DATA_FILE, "utf-8");
    const list: Category[] = JSON.parse(content || "[]");
    return list.sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
  } catch (err) {
    log.error("categories-store", err, { message: "Error reading categories DB" });
    return [];
  }
}

export function saveCustomCategories(categories: Category[]): void {
  if (!jsonWritesAllowed()) return;
  try {
    const dir = path.dirname(DATA_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(DATA_FILE, JSON.stringify(categories, null, 2), "utf-8");
  } catch (err) {
    log.error("categories-store", err, { message: "Error saving categories" });
  }
}

function attachLiveItemCount(categories: Category[]): Category[] {
  try {
    const allProducts = getAllProducts().filter((p) => p.status !== "Unpublished" && p.status !== "Archived");
    return categories.map((c) => {
      const count = allProducts.filter(
        (p) =>
          p.categorySlug?.toLowerCase() === c.slug.toLowerCase() ||
          p.category?.toLowerCase() === c.name.toLowerCase() ||
          (Array.isArray(p.collectionTags) &&
            p.collectionTags.some((t) => t.toLowerCase() === c.slug.toLowerCase()))
      ).length;
      return { ...c, itemCount: count };
    });
  } catch {
    return categories;
  }
}

export function getAllCategories(): Category[] {
  const cats = getCustomCategories();
  return attachLiveItemCount(cats);
}

export function getPublishedCategories(): Category[] {
  const all = getAllCategories();
  return all.filter((c) => c.status !== "Unpublished" && c.status !== "Archived");
}

export function getCategoryBySlug(slug: string): Category | undefined {
  if (!slug) return undefined;
  const clean = decodeURIComponent(slug).toLowerCase().trim();
  const all = getAllCategories();
  return all.find((c) => c.slug?.toLowerCase().trim() === clean || c.id?.toLowerCase().trim() === clean);
}

export function addCategory(data: Partial<Category>): Category {
  const categories = getCustomCategories();
  const name = data.name?.trim() || "New Category";
  const slug =
    data.slug?.trim() ||
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

  const newCategory: Category = {
    id: data.id || `cat-${Date.now()}`,
    slug,
    name,
    image: data.image?.trim() || "/images/buddy/prod-bouquet.png",
    bannerImage: data.bannerImage?.trim() || data.image?.trim() || "/images/buddy/prod-bouquet.png",
    description: data.description?.trim() || "",
    nameTa: cleanTamilInput(data.nameTa) || undefined,
    descriptionTa: cleanTamilInput(data.descriptionTa) || undefined,
    itemCount: 0,
    status: data.status || "Published",
    parentId: data.parentId || null,
    collectionLabel: data.collectionLabel || undefined,
    displayOrder: data.displayOrder !== undefined ? Number(data.displayOrder) : categories.length + 1,
    menuVisible: data.menuVisible !== false,
    seoTitle: data.seoTitle || `${name} | Buddy Craftwork`,
    seoDescription: data.seoDescription || data.description || "",
  };

  categories.push(newCategory);
  saveCustomCategories(categories);
  return newCategory;
}

export function updateCategory(id: string, updates: Partial<Category>): Category | null {
  const categories = getCustomCategories();
  const index = categories.findIndex((c) => c.id === id);
  if (index === -1) return null;

  const existing = categories[index];
  const updated: Category = {
    ...existing,
    ...updates,
    name: updates.name?.trim() || existing.name,
    slug: updates.slug?.trim() || existing.slug,
    image: updates.image?.trim() || existing.image,
    bannerImage: updates.bannerImage !== undefined ? updates.bannerImage : existing.bannerImage,
    description: updates.description !== undefined ? updates.description.trim() : existing.description,
    nameTa: updates.nameTa !== undefined ? cleanTamilInput(updates.nameTa) || undefined : existing.nameTa,
    descriptionTa: updates.descriptionTa !== undefined ? cleanTamilInput(updates.descriptionTa) || undefined : existing.descriptionTa,
    status: updates.status || existing.status || "Published",
    parentId: updates.parentId !== undefined ? updates.parentId : existing.parentId,
    displayOrder: updates.displayOrder !== undefined ? Number(updates.displayOrder) : (existing.displayOrder ?? 0),
    menuVisible: updates.menuVisible !== undefined ? updates.menuVisible : (existing.menuVisible ?? true),
    seoTitle: updates.seoTitle !== undefined ? updates.seoTitle : existing.seoTitle,
    seoDescription: updates.seoDescription !== undefined ? updates.seoDescription : existing.seoDescription,
  };

  categories[index] = updated;
  saveCustomCategories(categories);
  return updated;
}

export function deleteCategory(id: string): boolean {
  const categories = getCustomCategories();
  const filtered = categories.filter((c) => c.id !== id);
  if (filtered.length !== categories.length) {
    saveCustomCategories(filtered);
    return true;
  }
  return false;
}
