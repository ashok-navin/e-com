import fs from "fs";
import path from "path";
import { getCollection } from "./db";
import { jsonWritesAllowed } from "./data-mode";

export interface HighlightVideo {
  id: number;
  title: string;
  caption?: string;
  videoUrl: string;
  thumbnailUrl?: string;
  productSlug?: string;
  sortOrder: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface HighlightInput {
  title: string;
  caption?: string;
  videoUrl: string;
  thumbnailUrl?: string;
  productSlug?: string;
  isActive?: boolean;
}

type Row = Record<string, unknown>;
const JSON_PATH = path.join(process.cwd(), "src", "data", "highlights.json");

function mapDoc(r: Row): HighlightVideo {
  return {
    id: Number(r.id),
    title: String(r.title || "Highlight"),
    caption: r.caption ? String(r.caption) : undefined,
    videoUrl: String(r.videoUrl || ""),
    thumbnailUrl: r.thumbnailUrl ? String(r.thumbnailUrl) : undefined,
    productSlug: r.productSlug ? String(r.productSlug) : undefined,
    sortOrder: Number(r.sortOrder ?? 0),
    isActive: r.isActive !== false,
    createdAt: r.createdAt ? String(r.createdAt) : undefined,
    updatedAt: r.updatedAt ? String(r.updatedAt) : undefined,
  };
}

function readJson(): HighlightVideo[] {
  try {
    if (!fs.existsSync(JSON_PATH)) return [];
    const raw = JSON.parse(fs.readFileSync(JSON_PATH, "utf-8"));
    return Array.isArray(raw) ? raw.map(mapDoc) : [];
  } catch {
    return [];
  }
}

function writeJson(items: HighlightVideo[]): void {
  fs.mkdirSync(path.dirname(JSON_PATH), { recursive: true });
  fs.writeFileSync(JSON_PATH, JSON.stringify(items, null, 2));
}

export async function listHighlights(): Promise<HighlightVideo[]> {
  const col = await getCollection("highlights");
  if (col) {
    const rows = await col.find({}).sort({ sortOrder: 1, id: 1 }).toArray();
    return rows.map((r) => mapDoc(r as Row));
  }
  return jsonWritesAllowed() ? readJson().sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id) : [];
}

export async function getActiveHighlights(): Promise<HighlightVideo[]> {
  const col = await getCollection("highlights");
  if (col) {
    const rows = await col.find({ isActive: true }).sort({ sortOrder: 1, id: 1 }).toArray();
    return rows.map((r) => mapDoc(r as Row));
  }
  return jsonWritesAllowed()
    ? readJson()
        .filter((h) => h.isActive)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
    : [];
}

export async function createHighlight(input: HighlightInput, actor: string): Promise<HighlightVideo> {
  const now = new Date().toISOString();
  const col = await getCollection("highlights");
  if (col) {
    const top = await col.find({}).sort({ sortOrder: -1 }).limit(1).toArray();
    const maxIdDoc = await col.find({}).sort({ id: -1 }).limit(1).toArray();
    const nextOrder = top[0] ? Number(top[0].sortOrder ?? 0) + 1 : 0;
    const nextId = maxIdDoc[0] ? Number(maxIdDoc[0].id ?? 0) + 1 : 1;
    const doc: HighlightVideo & { updatedBy?: string } = {
      id: nextId,
      title: input.title,
      caption: input.caption || undefined,
      videoUrl: input.videoUrl,
      thumbnailUrl: input.thumbnailUrl || undefined,
      productSlug: input.productSlug || undefined,
      sortOrder: nextOrder,
      isActive: input.isActive !== false,
      createdAt: now,
      updatedAt: now,
      updatedBy: actor,
    };
    await col.insertOne(doc);
    return mapDoc(doc as unknown as Row);
  }

  if (!jsonWritesAllowed()) throw new Error("Highlights require a configured database.");
  const items = readJson();
  const nextId = items.reduce((m, i) => Math.max(m, i.id), 0) + 1;
  const nextOrder = items.reduce((m, i) => Math.max(m, i.sortOrder), -1) + 1;
  const created: HighlightVideo = {
    id: nextId,
    title: input.title,
    caption: input.caption || undefined,
    videoUrl: input.videoUrl,
    thumbnailUrl: input.thumbnailUrl || undefined,
    productSlug: input.productSlug || undefined,
    sortOrder: nextOrder,
    isActive: input.isActive !== false,
    createdAt: now,
    updatedAt: now,
  };
  items.push(created);
  writeJson(items);
  return created;
}

export async function updateHighlight(id: number, input: Partial<HighlightInput>, actor: string): Promise<HighlightVideo | null> {
  const now = new Date().toISOString();
  const col = await getCollection("highlights");
  if (col) {
    const patch: Record<string, unknown> = { updatedBy: actor, updatedAt: now };
    if (input.title !== undefined) patch.title = input.title;
    if (input.caption !== undefined) patch.caption = input.caption || undefined;
    if (input.videoUrl !== undefined) patch.videoUrl = input.videoUrl;
    if (input.thumbnailUrl !== undefined) patch.thumbnailUrl = input.thumbnailUrl || undefined;
    if (input.productSlug !== undefined) patch.productSlug = input.productSlug || undefined;
    if (input.isActive !== undefined) patch.isActive = input.isActive;

    const doc = await col.findOneAndUpdate(
      { id },
      { $set: patch },
      { returnDocument: "after" }
    );
    return doc ? mapDoc(doc as Row) : null;
  }

  if (!jsonWritesAllowed()) return null;
  const items = readJson();
  const idx = items.findIndex((i) => i.id === id);
  if (idx === -1) return null;
  items[idx] = { ...items[idx], ...input, updatedAt: now };
  writeJson(items);
  return items[idx];
}

export async function setHighlightActive(id: number, isActive: boolean, actor: string): Promise<boolean> {
  const res = await updateHighlight(id, { isActive }, actor);
  return res !== null;
}

export async function deleteHighlight(id: number): Promise<boolean> {
  const col = await getCollection("highlights");
  if (col) {
    const res = await col.deleteOne({ id });
    return res.deletedCount > 0;
  }
  if (!jsonWritesAllowed()) return false;
  const items = readJson();
  const next = items.filter((i) => i.id !== id);
  if (next.length === items.length) return false;
  writeJson(next);
  return true;
}

export async function reorderHighlights(ids: number[]): Promise<void> {
  const now = new Date().toISOString();
  const col = await getCollection("highlights");
  if (col) {
    await Promise.all(
      ids.map((id, idx) =>
        col.updateOne({ id }, { $set: { sortOrder: idx, updatedAt: now } })
      )
    );
    return;
  }
  if (!jsonWritesAllowed()) return;
  const items = readJson();
  const orderMap = new Map(ids.map((id, idx) => [id, idx]));
  for (const item of items) {
    const pos = orderMap.get(item.id);
    if (pos !== undefined) {
      item.sortOrder = pos;
      item.updatedAt = now;
    }
  }
  writeJson(items);
}
