import fs from "fs";
import path from "path";
import { getCollection } from "./db";
import { rethrowIfDatabaseRequired, jsonWritesAllowed } from "./data-mode";
import { log } from "./logger";

export interface ComboItem {
  id: string;
  title: string;
  slug: string;
  badge?: string;
  description: string;
  includedItems: string;
  price: number;
  mrp: number;
  image: string;
  images?: string[];
  inStock: boolean;
  status: "Published" | "Unpublished" | "active" | "draft";
  featured?: boolean;
  stock?: number;
  hsnCode?: string;
  benefits?: string[];
  updatedAt?: string;
}

export const DEFAULT_COMBOS: ComboItem[] = [];
const JSON_PATH = path.join(process.cwd(), "src", "data", "combos.json");

function readJsonCombos(): ComboItem[] {
  try {
    if (fs.existsSync(JSON_PATH)) {
      const raw = fs.readFileSync(JSON_PATH, "utf-8");
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (err) {
    log.error("combos-store", err, { message: "Error reading combos.json" });
  }
  return DEFAULT_COMBOS;
}

function writeJsonCombos(combos: ComboItem[]) {
  if (!jsonWritesAllowed()) return;
  try {
    const dir = path.dirname(JSON_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(JSON_PATH, JSON.stringify(combos, null, 2), "utf-8");
  } catch (err) {
    log.error("combos-store", err, { message: "Error writing combos.json" });
  }
}

export async function getCombosFromDb(onlyActive = false): Promise<ComboItem[]> {
  const col = await getCollection("product_combos");
  if (col) {
    try {
      const filter = onlyActive ? { status: { $in: ["Published", "active"] } } : {};
      const rows = await col.find(filter).sort({ featured: -1, updatedAt: -1 }).toArray();
      if (rows.length > 0) {
        return rows.map((r: any) => {
          const parsedImages = Array.isArray(r.images) ? r.images : r.image ? [r.image] : [];
          const parsedBenefits = Array.isArray(r.benefits)
            ? r.benefits
            : r.includedItems
            ? String(r.includedItems).split("+").map((s: string) => s.trim()).filter(Boolean)
            : [];
          const stockNum = r.stock !== undefined && r.stock !== null ? Number(r.stock) : 50;
          const statusNorm: "Published" | "Unpublished" =
            r.status === "Unpublished" || r.status === "draft" ? "Unpublished" : "Published";

          return {
            id: String(r.id),
            title: String(r.title),
            slug: String(r.slug),
            badge: r.badge || "",
            description: r.description || "",
            includedItems: r.includedItems || "",
            price: Number(r.price) || 0,
            mrp: Number(r.mrp) || 0,
            image: r.image || parsedImages[0] || "/images/buddy/prod-magic-box.png",
            images: parsedImages,
            inStock: stockNum > 0 && r.inStock !== false,
            stock: stockNum,
            hsnCode: r.hsnCode || "",
            benefits: parsedBenefits,
            status: statusNorm,
            featured: Boolean(r.featured),
            updatedAt: r.updatedAt || undefined,
          };
        });
      }

      const localCombos = readJsonCombos();
      for (const c of localCombos) {
        await col.updateOne({ id: c.id }, { $set: { ...c } }, { upsert: true });
      }
      return localCombos;
    } catch (err) {
      rethrowIfDatabaseRequired(err);
      log.error("combos-store", err, { message: "DB error fetching combos, falling back to JSON" });
    }
  }
  const fileCombos = readJsonCombos();
  return onlyActive ? fileCombos.filter((c) => c.status === "active" || c.status === "Published") : fileCombos;
}

export async function saveComboToDb(combo: ComboItem): Promise<ComboItem> {
  const comboImages =
    Array.isArray(combo.images) && combo.images.length > 0
      ? combo.images
      : combo.image
      ? [combo.image]
      : ["/images/buddy/prod-magic-box.png"];
  combo.image = comboImages[0];
  combo.images = comboImages;

  const stockNum = combo.stock !== undefined ? Math.max(0, Number(combo.stock)) : 50;
  combo.stock = stockNum;
  combo.inStock = stockNum > 0 && combo.inStock !== false;
  combo.status = combo.status === "Unpublished" || combo.status === "draft" ? "Unpublished" : "Published";
  combo.hsnCode = combo.hsnCode || "";
  combo.benefits = Array.isArray(combo.benefits)
    ? combo.benefits.map((b) => b.trim()).filter(Boolean)
    : combo.includedItems
    ? combo.includedItems.split("+").map((s) => s.trim()).filter(Boolean)
    : [];
  combo.featured = combo.status === "Published";
  combo.updatedAt = new Date().toISOString();

  const col = await getCollection("product_combos");
  if (col) {
    try {
      await col.updateOne({ id: combo.id }, { $set: { ...combo } }, { upsert: true });
    } catch (err) {
      rethrowIfDatabaseRequired(err);
      log.error("combos-store", err, { message: "DB error saving combo" });
    }
  }

  const all = readJsonCombos();
  const idx = all.findIndex((c) => c.id === combo.id);
  if (idx >= 0) all[idx] = combo;
  else all.unshift(combo);
  writeJsonCombos(all);
  return combo;
}

export async function deleteComboFromDb(id: string): Promise<boolean> {
  const col = await getCollection("product_combos");
  if (col) {
    try {
      await col.deleteOne({ id });
    } catch (err) {
      rethrowIfDatabaseRequired(err);
      log.error("combos-store", err, { message: "DB error deleting combo" });
    }
  }

  const all = readJsonCombos();
  writeJsonCombos(all.filter((c) => c.id !== id));
  return true;
}

export async function decrementComboStockInDb(comboIdOrSlugOrTitle: string, quantity: number): Promise<boolean> {
  const qty = Math.max(1, Number(quantity) || 1);
  const target = String(comboIdOrSlugOrTitle || "").trim();
  if (!target) return false;

  const col = await getCollection("product_combos");
  if (col) {
    try {
      const doc = await col.findOne({
        $or: [{ id: target }, { slug: target }, { title: { $regex: `^${target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" } }],
      });
      if (doc) {
        const nextStock = Math.max(0, Number(doc.stock ?? 50) - qty);
        await col.updateOne(
          { id: doc.id },
          { $set: { stock: nextStock, inStock: nextStock > 0, updatedAt: new Date().toISOString() } }
        );
      }
    } catch (err: any) {
      rethrowIfDatabaseRequired(err);
      log.error("combos-store", err.message, { message: "decrementComboStockInDb error" });
    }
  }

  try {
    const all = readJsonCombos();
    const idx = all.findIndex(
      (c) =>
        c.id === target ||
        c.slug === target ||
        c.title.toLowerCase().trim() === target.toLowerCase().trim()
    );
    if (idx >= 0) {
      const currentStock = all[idx].stock !== undefined ? all[idx].stock : 50;
      const newStock = Math.max(0, currentStock - qty);
      all[idx].stock = newStock;
      all[idx].inStock = newStock > 0;
      all[idx].updatedAt = new Date().toISOString();
      writeJsonCombos(all);
    }
  } catch (err) {
    log.error("combos-store", err, { message: "decrementComboStockInJson error" });
  }

  return true;
}
