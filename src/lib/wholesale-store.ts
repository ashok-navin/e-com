import fs from "fs";
import path from "path";
import { WholesaleEnquiry } from "@/types";
import { getCollection } from "./db";
import { rethrowIfDatabaseRequired, jsonWritesAllowed } from "./data-mode";

export const QUANTITY_NOTE_MAX = 200;

const DATA_FILE = path.join(process.cwd(), "src", "data", "wholesale-enquiries.json");

function readFileList(): WholesaleEnquiry[] {
  try {
    if (!fs.existsSync(DATA_FILE)) return [];
    return JSON.parse(fs.readFileSync(DATA_FILE, "utf-8") || "[]");
  } catch {
    return [];
  }
}

function writeFileList(items: WholesaleEnquiry[]): void {
  if (!jsonWritesAllowed()) return;
  try {
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(items, null, 2), "utf-8");
  } catch {}
}

export async function getWholesaleEnquiriesFromDb(): Promise<WholesaleEnquiry[]> {
  const col = await getCollection("wholesale_enquiries");
  if (col) {
    try {
      const rows = await col.find({}).sort({ createdAt: -1 }).toArray();
      return rows.map((r) => ({
        id: String(r.id),
        name: String(r.name),
        email: String(r.email),
        phone: r.phone || undefined,
        company: r.company || undefined,
        country: r.country || undefined,
        productsInterested: r.productsInterested || undefined,
        quantityRange: r.quantityRange || undefined,
        quantityNote: r.quantityNote || undefined,
        sampleRequested: typeof r.sampleRequested === "boolean" ? r.sampleRequested : undefined,
        message: r.message || undefined,
        status: r.status || "New",
        createdAt: r.createdAt || new Date().toISOString(),
      }));
    } catch (dbErr) {
      rethrowIfDatabaseRequired(dbErr);
    }
  }
  return readFileList();
}

export async function addWholesaleEnquiryToDb(
  body: Omit<WholesaleEnquiry, "id" | "status" | "createdAt">
): Promise<WholesaleEnquiry> {
  const item: WholesaleEnquiry = {
    id: `wh-${Date.now()}`,
    name: body.name.trim(),
    email: body.email.trim(),
    phone: body.phone?.trim(),
    company: body.company?.trim(),
    country: body.country?.trim(),
    productsInterested: body.productsInterested?.trim(),
    quantityRange: body.quantityRange?.trim(),
    quantityNote: body.quantityNote?.trim().replace(/\s+/g, " ").slice(0, QUANTITY_NOTE_MAX) || undefined,
    sampleRequested: body.sampleRequested === true,
    message: body.message?.trim(),
    status: "New",
    createdAt: new Date().toISOString(),
  };

  const list = readFileList();
  list.unshift(item);
  writeFileList(list);

  const col = await getCollection("wholesale_enquiries");
  if (col) {
    try {
      await col.insertOne({ ...item });
    } catch (dbErr) {
      rethrowIfDatabaseRequired(dbErr);
    }
  }

  return item;
}

export async function updateWholesaleEnquiryStatusInDb(
  id: string,
  status: WholesaleEnquiry["status"]
): Promise<boolean> {
  const list = readFileList();
  const idx = list.findIndex((i) => i.id === id);
  if (idx >= 0) {
    list[idx].status = status;
    writeFileList(list);
  }
  const col = await getCollection("wholesale_enquiries");
  if (col) {
    try {
      const res = await col.updateOne({ id }, { $set: { status } });
      return res.matchedCount > 0 || idx >= 0;
    } catch (dbErr) {
      rethrowIfDatabaseRequired(dbErr);
    }
  }
  return idx >= 0;
}
