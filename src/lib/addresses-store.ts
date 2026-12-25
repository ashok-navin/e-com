import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { getCollection } from "./db";
import { jsonWritesAllowed, rethrowIfDatabaseRequired } from "./data-mode";
import { log } from "./logger";
import { ShippingAddress, composeAddress, validateShippingAddress } from "./indian-address";

export const MAX_ADDRESSES = 10;

export interface CustomerAddress {
  id: string;
  label?: string;
  fullName: string;
  phone: string;
  address: string;
  line1?: string;
  landmark?: string;
  city?: string;
  state?: string;
  pincode?: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AddressInput {
  label?: unknown;
  fullName?: unknown;
  phone?: unknown;
  line1?: unknown;
  landmark?: unknown;
  city?: unknown;
  state?: unknown;
  pincode?: unknown;
  isDefault?: unknown;
}

export class AddressError extends Error {
  code: "invalid" | "limit" | "not_found";
  constructor(code: "invalid" | "limit" | "not_found", message: string) {
    super(message);
    this.name = "AddressError";
    this.code = code;
  }
}

interface StoredAddress extends CustomerAddress {
  customerId: string;
}

const FILE = path.join(process.cwd(), "src", "data", "customer-addresses.json");

export function normalizePhone(raw: unknown): string {
  let digits = String(raw ?? "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return digits.length === 10 ? digits : "";
}

export function validateAddressInput(
  input: AddressInput
): { ok: true; value: { label?: string; fullName: string; phone: string; address: string } & ShippingAddress } | { ok: false; error: string } {
  const fullName = String(input.fullName ?? "").trim();
  const label = String(input.label ?? "").trim();
  const phone = normalizePhone(input.phone);
  if (!fullName) return { ok: false, error: "Please enter the recipient's full name." };
  if (fullName.length > 150) return { ok: false, error: "The name is too long (150 characters at most)." };
  if (!phone) return { ok: false, error: "Please enter a valid 10-digit mobile number." };
  const parts = validateShippingAddress(input);
  if (!parts.ok) return { ok: false, error: parts.error };
  if (label.length > 50) return { ok: false, error: "The label is too long (50 characters at most)." };
  return {
    ok: true,
    value: { label: label || undefined, fullName, phone, address: composeAddress(parts.value), ...parts.value, landmark: parts.value.landmark },
  };
}

function requireValid(input: AddressInput) {
  const v = validateAddressInput(input);
  if (!v.ok) throw new AddressError("invalid", v.error);
  return v.value;
}

function readFile(): StoredAddress[] {
  try {
    if (!fs.existsSync(FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(FILE, "utf-8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeFile(rows: StoredAddress[]): void {
  if (!jsonWritesAllowed()) {
    throw new Error("Saved addresses need the database when one is configured.");
  }
  fs.writeFileSync(FILE, JSON.stringify(rows, null, 2), "utf-8");
}

function strip(row: StoredAddress): CustomerAddress {
  const { customerId: _c, ...rest } = row;
  return rest;
}

function sortAddresses<T extends CustomerAddress>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

function fixDefaults(mine: StoredAddress[], preferId?: string): void {
  if (mine.length === 0) return;
  const preferred = preferId ? mine.find((a) => a.id === preferId) : undefined;
  const keep = preferred || mine.find((a) => a.isDefault) || sortAddresses(mine)[0];
  for (const a of mine) a.isDefault = a.id === keep.id;
}

function mapDoc(r: any): CustomerAddress {
  return {
    id: String(r.id),
    label: r.label || undefined,
    fullName: String(r.fullName || ""),
    phone: String(r.phone || ""),
    address: String(r.address || ""),
    line1: r.line1 || undefined,
    landmark: r.landmark || undefined,
    city: r.city || undefined,
    state: r.state || undefined,
    pincode: r.pincode || undefined,
    isDefault: Boolean(r.isDefault),
    createdAt: r.createdAt || new Date().toISOString(),
    updatedAt: r.updatedAt || new Date().toISOString(),
  };
}

async function normaliseDefaultCol(col: any, customerId: string, preferId?: string) {
  const rows = await col.find({ customerId }).sort({ isDefault: -1, updatedAt: -1, id: 1 }).toArray();
  if (rows.length === 0) return;
  const keep = (preferId && rows.find((r: any) => String(r.id) === preferId)) || rows.find((r: any) => r.isDefault) || rows[0];
  const keepId = String(keep.id);
  await col.updateMany({ customerId, id: { $ne: keepId }, isDefault: true }, { $set: { isDefault: false } });
  await col.updateOne({ customerId, id: keepId }, { $set: { isDefault: true } });
}

export async function listAddresses(customerId: string): Promise<CustomerAddress[]> {
  const col = await getCollection("customer_addresses");
  if (col) {
    try {
      const rows = await col.find({ customerId }).sort({ isDefault: -1, updatedAt: -1, id: 1 }).toArray();
      return rows.map(mapDoc);
    } catch (err) {
      rethrowIfDatabaseRequired(err);
      log.error("addresses-store", err, { message: "addresses-store listAddresses error" });
    }
  }
  return sortAddresses(readFile().filter((a) => a.customerId === customerId)).map(strip);
}

export async function createAddress(customerId: string, input: AddressInput): Promise<CustomerAddress> {
  const value = requireValid(input);
  const makeDefault = input.isDefault === true;
  const id = `addr-${randomUUID()}`;
  const now = new Date().toISOString();

  const col = await getCollection("customer_addresses");
  if (col) {
    try {
      const count = await col.countDocuments({ customerId });
      if (count >= MAX_ADDRESSES) {
        throw new AddressError("limit", `You can save up to ${MAX_ADDRESSES} addresses. Delete one to add another.`);
      }
      const doc = {
        id,
        customerId,
        label: value.label || null,
        fullName: value.fullName,
        phone: value.phone,
        address: value.address,
        line1: value.line1,
        landmark: value.landmark || null,
        city: value.city,
        state: value.state,
        pincode: value.pincode,
        isDefault: false,
        createdAt: now,
        updatedAt: now,
      };
      await col.insertOne(doc);
      await normaliseDefaultCol(col, customerId, makeDefault || count === 0 ? id : undefined);
      const saved = await col.findOne({ id, customerId });
      return mapDoc(saved || doc);
    } catch (err) {
      if (err instanceof AddressError) throw err;
      rethrowIfDatabaseRequired(err);
      log.error("addresses-store", err, { message: "addresses-store createAddress error" });
    }
  }

  const all = readFile();
  const mine = all.filter((a) => a.customerId === customerId);
  if (mine.length >= MAX_ADDRESSES) {
    throw new AddressError("limit", `You can save up to ${MAX_ADDRESSES} addresses. Delete one to add another.`);
  }
  const row: StoredAddress = { id, customerId, ...value, isDefault: false, createdAt: now, updatedAt: now };
  all.push(row);
  mine.push(row);
  fixDefaults(mine, makeDefault || mine.length === 1 ? id : undefined);
  writeFile(all);
  return strip(row);
}

export async function updateAddress(customerId: string, id: string, input: AddressInput): Promise<CustomerAddress> {
  const value = requireValid(input);
  const makeDefault = input.isDefault === true;
  const now = new Date().toISOString();

  const col = await getCollection("customer_addresses");
  if (col) {
    try {
      const res = await col.updateOne(
        { id, customerId },
        {
          $set: {
            label: value.label || null,
            fullName: value.fullName,
            phone: value.phone,
            address: value.address,
            line1: value.line1,
            landmark: value.landmark || null,
            city: value.city,
            state: value.state,
            pincode: value.pincode,
            updatedAt: now,
          },
        }
      );
      if (res.matchedCount === 0) throw new AddressError("not_found", "That address was not found.");
      await normaliseDefaultCol(col, customerId, makeDefault ? id : undefined);
      const saved = await col.findOne({ id, customerId });
      return mapDoc(saved);
    } catch (err) {
      if (err instanceof AddressError) throw err;
      rethrowIfDatabaseRequired(err);
      log.error("addresses-store", err, { message: "addresses-store updateAddress error" });
    }
  }

  const all = readFile();
  const row = all.find((a) => a.id === id && a.customerId === customerId);
  if (!row) throw new AddressError("not_found", "That address was not found.");
  row.label = value.label;
  row.fullName = value.fullName;
  row.phone = value.phone;
  row.address = value.address;
  row.line1 = value.line1;
  row.landmark = value.landmark;
  row.city = value.city;
  row.state = value.state;
  row.pincode = value.pincode;
  row.updatedAt = now;
  fixDefaults(all.filter((a) => a.customerId === customerId), makeDefault ? id : undefined);
  writeFile(all);
  return strip(row);
}

export async function setDefaultAddress(customerId: string, id: string): Promise<CustomerAddress> {
  const col = await getCollection("customer_addresses");
  if (col) {
    try {
      const found = await col.findOne({ id, customerId });
      if (!found) throw new AddressError("not_found", "That address was not found.");
      await normaliseDefaultCol(col, customerId, id);
      const after = await col.findOne({ id, customerId });
      return mapDoc(after);
    } catch (err) {
      if (err instanceof AddressError) throw err;
      rethrowIfDatabaseRequired(err);
      log.error("addresses-store", err, { message: "addresses-store setDefaultAddress error" });
    }
  }

  const all = readFile();
  const row = all.find((a) => a.id === id && a.customerId === customerId);
  if (!row) throw new AddressError("not_found", "That address was not found.");
  fixDefaults(all.filter((a) => a.customerId === customerId), id);
  writeFile(all);
  return strip(row);
}

export async function deleteAddress(customerId: string, id: string): Promise<void> {
  const col = await getCollection("customer_addresses");
  if (col) {
    try {
      const res = await col.deleteOne({ id, customerId });
      if (res.deletedCount === 0) throw new AddressError("not_found", "That address was not found.");
      await normaliseDefaultCol(col, customerId);
      return;
    } catch (err) {
      if (err instanceof AddressError) throw err;
      rethrowIfDatabaseRequired(err);
      log.error("addresses-store", err, { message: "addresses-store deleteAddress error" });
    }
  }

  const all = readFile();
  const idx = all.findIndex((a) => a.id === id && a.customerId === customerId);
  if (idx === -1) throw new AddressError("not_found", "That address was not found.");
  all.splice(idx, 1);
  fixDefaults(all.filter((a) => a.customerId === customerId));
  writeFile(all);
}
