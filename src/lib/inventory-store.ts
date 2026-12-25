import { getCollection } from "./db";
import { isDatabaseConfigured } from "./data-mode";
import { getProductsFromDb, getProductByIdFromDb, updateProductInDb } from "./products-store";
import { getCombosFromDb, saveComboToDb } from "./combos-store";

export type InventoryItemKind = "product" | "combo";

export const ADJUSTMENT_REASONS = ["manual_adjustment", "correction", "return", "damaged", "initial"] as const;
export type AdjustmentReason = (typeof ADJUSTMENT_REASONS)[number];

export const MOVEMENT_REASON_LABEL: Record<string, string> = {
  order: "Order placed",
  cancel_restock: "Order cancelled (restocked)",
  manual_adjustment: "Manual adjustment",
  correction: "Stock count correction",
  return: "Customer return",
  damaged: "Damaged / written off",
  initial: "Initial stock",
};

export interface AdjustStockInput {
  kind: InventoryItemKind;
  id: string;
  change?: number;
  setTo?: number;
  reason: AdjustmentReason;
  note?: string;
  actor: string;
}

export interface AdjustStockResult {
  kind: InventoryItemKind;
  id: string;
  stockBefore: number;
  stockAfter: number;
  change: number;
  movementRecorded: boolean;
}

export class InventoryError extends Error {
  constructor(message: string, public code: "not_found" | "invalid" | "below_zero" | "untracked") {
    super(message);
    this.name = "InventoryError";
  }
}

export interface InventoryMovement {
  id: string;
  kind: InventoryItemKind;
  itemId: string;
  change: number;
  stockAfter: number | null;
  reason: string;
  reasonLabel: string;
  note?: string;
  orderId?: string;
  actor: string;
  createdAt: string;
}

export interface StockOverviewItem {
  kind: InventoryItemKind;
  id: string;
  name: string;
  slug: string;
  sku?: string;
  image?: string;
  category?: string;
  stock: number | null;
  lowStockThreshold: number;
  inStock: boolean;
  status: string;
  archived: boolean;
  level: "out" | "low" | "ok" | "untracked";
}

const DEFAULT_LOW_STOCK = 5;
const NOTE_MAX = 500;

export function movementHistoryAvailable(): boolean {
  return isDatabaseConfigured();
}

function validateInput(input: AdjustStockInput): void {
  if (input.kind !== "product" && input.kind !== "combo") {
    throw new InventoryError("Unknown item type.", "invalid");
  }
  if (!input.id || typeof input.id !== "string") throw new InventoryError("Item id is required.", "invalid");
  if (!(ADJUSTMENT_REASONS as readonly string[]).includes(input.reason)) {
    throw new InventoryError("Choose a reason for this stock change.", "invalid");
  }
  const hasChange = input.change !== undefined && input.change !== null;
  const hasSet = input.setTo !== undefined && input.setTo !== null;
  if (hasChange === hasSet) throw new InventoryError("Give either a change amount or a new stock level.", "invalid");
  if (hasChange && (!Number.isInteger(input.change) || input.change === 0)) {
    throw new InventoryError("The change must be a whole number other than 0.", "invalid");
  }
  if (hasSet && (!Number.isInteger(input.setTo) || (input.setTo as number) < 0)) {
    throw new InventoryError("The new stock level must be a whole number of 0 or more.", "invalid");
  }
}

function computeNext(current: number, input: AdjustStockInput, name: string): number {
  const next = input.setTo !== undefined && input.setTo !== null ? input.setTo : current + (input.change as number);
  if (next < 0) {
    throw new InventoryError(
      `Cannot remove ${Math.abs(input.change || 0)} of ${name}: only ${current} in stock.`,
      "below_zero"
    );
  }
  return next;
}

export async function adjustStock(input: AdjustStockInput): Promise<AdjustStockResult> {
  validateInput(input);
  const note = input.note ? String(input.note).trim().slice(0, NOTE_MAX) : null;
  const actor = (input.actor || "admin").slice(0, 191);
  const movCol = await getCollection("inventory_movements");

  if (movCol) {
    const colName = input.kind === "combo" ? "product_combos" : "products";
    const col = await getCollection(colName);
    if (!col) throw new InventoryError("Database not configured.", "not_found");

    const row = await col.findOne({ id: input.id });
    if (!row) throw new InventoryError("Item not found.", "not_found");
    const itemName = String(input.kind === "combo" ? row.title : row.name);
    if (row.stock === null && (input.setTo === undefined || input.setTo === null)) {
      throw new InventoryError(
        `${itemName} has no stock limit yet. Use "Set stock to" to start tracking it.`,
        "untracked"
      );
    }
    const before = row.stock === null || row.stock === undefined ? 0 : Math.max(0, Number(row.stock) || 0);
    const after = computeNext(before, input, itemName);
    const change = after - before;
    if (change === 0 && row.stock !== null) {
      return { kind: input.kind, id: input.id, stockBefore: before, stockAfter: after, change: 0, movementRecorded: false };
    }

    const now = new Date().toISOString();
    await col.updateOne(
      { id: input.id },
      { $set: { stock: after, inStock: after > 0, in_stock: after > 0, updatedAt: now } }
    );
    await movCol.insertOne({
      id: `mov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      itemKind: input.kind,
      itemId: input.id,
      change,
      stockAfter: after,
      reason: input.reason,
      note: note || undefined,
      actor,
      createdAt: now,
    });
    return { kind: input.kind, id: input.id, stockBefore: before, stockAfter: after, change, movementRecorded: true };
  }

  if (input.kind === "product") {
    const product = await getProductByIdFromDb(input.id);
    if (!product) throw new InventoryError("Item not found.", "not_found");
    const before = Math.max(0, Number(product.stock) || 0);
    const after = computeNext(before, input, product.name);
    if (after !== before) await updateProductInDb(input.id, { stock: after, inStock: after > 0 });
    return { kind: "product", id: input.id, stockBefore: before, stockAfter: after, change: after - before, movementRecorded: false };
  }

  const combo = (await getCombosFromDb()).find((c) => c.id === input.id);
  if (!combo) throw new InventoryError("Item not found.", "not_found");
  const before = Math.max(0, Number(combo.stock) || 0);
  const after = computeNext(before, input, combo.title);
  if (after !== before) await saveComboToDb({ ...combo, stock: after, inStock: after > 0 });
  return { kind: "combo", id: input.id, stockBefore: before, stockAfter: after, change: after - before, movementRecorded: false };
}

export async function recordInitialStock(
  kind: InventoryItemKind,
  id: string,
  stock: number,
  actor: string
): Promise<void> {
  const movCol = await getCollection("inventory_movements");
  if (!movCol || !(stock > 0)) return;
  await movCol.insertOne({
    id: `mov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    itemKind: kind,
    itemId: id,
    change: Math.floor(stock),
    stockAfter: Math.floor(stock),
    reason: "initial",
    note: "Opening stock when the item was created",
    actor: (actor || "admin").slice(0, 191),
    createdAt: new Date().toISOString(),
  });
}

function mapMovement(r: any): InventoryMovement {
  return {
    id: String(r.id),
    kind: r.itemKind === "combo" ? "combo" : "product",
    itemId: String(r.itemId),
    change: Number(r.change) || 0,
    stockAfter: r.stockAfter === null || r.stockAfter === undefined ? null : Number(r.stockAfter),
    reason: String(r.reason),
    reasonLabel: MOVEMENT_REASON_LABEL[r.reason] || String(r.reason),
    note: r.note || undefined,
    orderId: r.orderId || undefined,
    actor: r.actor || "system",
    createdAt: r.createdAt || new Date().toISOString(),
  };
}

export async function listMovements(
  opts: { kind?: InventoryItemKind; id?: string; limit?: number } = {}
): Promise<InventoryMovement[]> {
  const movCol = await getCollection("inventory_movements");
  if (!movCol) return [];
  const limit = Math.min(500, Math.max(1, Math.floor(Number(opts.limit) || 100)));
  const filter: Record<string, any> = {};
  if (opts.kind) filter.itemKind = opts.kind;
  if (opts.id) filter.itemId = opts.id;
  const rows = await movCol.find(filter).sort({ createdAt: -1 }).limit(limit).toArray();
  return rows.map(mapMovement);
}

function levelFor(stock: number | null, threshold: number): StockOverviewItem["level"] {
  if (stock === null) return "untracked";
  if (stock <= 0) return "out";
  if (stock <= threshold) return "low";
  return "ok";
}

export async function getStockOverview(): Promise<StockOverviewItem[]> {
  const [products, combos] = await Promise.all([getProductsFromDb(), getCombosFromDb()]);

  const items: StockOverviewItem[] = products.map((p) => {
    const stock = Math.max(0, Number(p.stock) || 0);
    const threshold = p.lowStockThreshold ?? DEFAULT_LOW_STOCK;
    return {
      kind: "product",
      id: p.id,
      name: p.displayName || p.name,
      slug: p.slug,
      sku: p.sku,
      image: p.image,
      category: p.category,
      stock,
      lowStockThreshold: threshold,
      inStock: stock > 0,
      status: p.status || "Published",
      archived: p.status === "Archived",
      level: levelFor(stock, threshold),
    };
  });

  for (const c of combos) {
    const stock = Math.max(0, Number(c.stock) || 0);
    items.push({
      kind: "combo",
      id: c.id,
      name: c.title,
      slug: c.slug,
      image: c.image,
      category: "Gift Combo",
      stock,
      lowStockThreshold: DEFAULT_LOW_STOCK,
      inStock: stock > 0,
      status: c.status === "Unpublished" || c.status === "draft" ? "Unpublished" : "Published",
      archived: false,
      level: levelFor(stock, DEFAULT_LOW_STOCK),
    });
  }
  return items;
}
