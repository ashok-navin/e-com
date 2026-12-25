import fs from "fs";
import path from "path";
import { optionalAmount } from "./delivery-rules";
import { getCollection } from "./db";
import { jsonWritesAllowed, rethrowIfDatabaseRequired } from "./data-mode";
import { log } from "./logger";

export interface StoreSettings {
  storeName: string;
  storeEmail: string;
  storePhone: string;
  storeAddress: string;
  shopTimings: string;
  // SMTP Email Server settings
  smtpHost?: string;
  smtpPort?: number;
  smtpUser?: string;
  smtpPass?: string;
  senderName?: string;
  // Delivery & shipping tiers. Empty until the client confirms them in Admin > Settings:
  // no fee is ever guessed, and orders are refused while delivery isn't set up.
  tier1MaxAmount?: number;     // orders up to this amount pay tier 1
  tier1DeliveryFee?: number;
  tier2MaxAmount?: number;
  tier2DeliveryFee?: number;   // orders above tier 1 (and below free shipping) pay tier 2
  freeShippingMinAmount?: number; // optional: orders at or above this ship free
  // Storefront lists only categories that have published products (default ON; direct URLs still work)
  hideEmptyCategories?: boolean;
}

const SETTINGS_FILE = path.join(process.cwd(), "src", "data", "store-settings.json");

const DEFAULT_SETTINGS: StoreSettings = {
  storeName: "Buddy Craftwork",
  storeEmail: "",
  storePhone: "",
  storeAddress: "",
  shopTimings: "",
  smtpHost: "smtp.gmail.com",
  smtpPort: 465,
  smtpUser: "",
  smtpPass: "",
  senderName: "Buddy Craftwork",
  hideEmptyCategories: true,
};

export { optionalAmount, isDeliveryConfigured, freeShippingMin, calculateDeliveryCharge } from "./delivery-rules";

export function mapDbRowToStoreSettings(row: any): StoreSettings {
  return {
    storeName: row.store_name || DEFAULT_SETTINGS.storeName,
    storeEmail: row.store_email || DEFAULT_SETTINGS.storeEmail,
    storePhone: row.store_phone || DEFAULT_SETTINGS.storePhone,
    storeAddress: row.store_address || DEFAULT_SETTINGS.storeAddress,
    shopTimings: row.shop_timings || DEFAULT_SETTINGS.shopTimings,
    smtpHost: row.smtp_host || DEFAULT_SETTINGS.smtpHost,
    smtpPort: row.smtp_port ? Number(row.smtp_port) : DEFAULT_SETTINGS.smtpPort,
    smtpUser: row.smtp_user || "",
    smtpPass: row.smtp_pass || "",
    senderName: row.sender_name || DEFAULT_SETTINGS.senderName,
    tier1MaxAmount: optionalAmount(row.tier1_max_amount),
    tier1DeliveryFee: optionalAmount(row.tier1_delivery_fee),
    tier2MaxAmount: optionalAmount(row.tier2_max_amount),
    tier2DeliveryFee: optionalAmount(row.tier2_delivery_fee),
    freeShippingMinAmount: optionalAmount(row.free_shipping_min_amount),
    hideEmptyCategories: row.hide_empty_categories !== false,
  };
}

export async function getStoreSettingsFromDb(): Promise<StoreSettings> {
  const fallback = getStoreSettings();
  try {
    const col = await getCollection("store_settings");
    if (col) {
      const doc = await col.findOne({ id: 1 });
      if (doc) {
        return mapDbRowToStoreSettings(doc);
      }
      return fallback;
    }
  } catch (err: any) {
    rethrowIfDatabaseRequired(err);
    log.error("store-settings", err.message, { message: "store-settings getStoreSettingsFromDb error" });
  }
  return fallback;
}

export async function updateStoreSettingsInDb(updates: Partial<StoreSettings>): Promise<StoreSettings> {
  const current = await getStoreSettingsFromDb();
  const s: StoreSettings = { ...current, ...updates };

  updateStoreSettings(s);

  try {
    const col = await getCollection("store_settings");
    if (col) {
      await col.updateOne(
        { id: 1 },
        {
          $set: {
            id: 1,
            store_name: s.storeName,
            store_email: s.storeEmail,
            store_phone: s.storePhone,
            store_address: s.storeAddress,
            shop_timings: s.shopTimings,
            smtp_host: s.smtpHost || "smtp.gmail.com",
            smtp_port: s.smtpPort || 465,
            smtp_user: s.smtpUser || null,
            smtp_pass: s.smtpPass || null,
            sender_name: s.senderName || "Buddy Craftwork",
            tier1_max_amount: optionalAmount(s.tier1MaxAmount) ?? null,
            tier1_delivery_fee: optionalAmount(s.tier1DeliveryFee) ?? null,
            tier2_max_amount: optionalAmount(s.tier2MaxAmount) ?? null,
            tier2_delivery_fee: optionalAmount(s.tier2DeliveryFee) ?? null,
            free_shipping_min_amount: optionalAmount(s.freeShippingMinAmount) ?? null,
            hide_empty_categories: s.hideEmptyCategories !== false,
            updated_at: new Date().toISOString(),
          },
        },
        { upsert: true }
      );
      return s;
    }
  } catch (err: any) {
    rethrowIfDatabaseRequired(err);
    log.error("store-settings", err.message, { message: "store-settings updateStoreSettingsInDb error" });
  }

  return s;
}

// ================= Legacy File Helpers (Fallback Only) =================
export function getStoreSettings(): StoreSettings {
  try {
    if (!fs.existsSync(SETTINGS_FILE)) {
      return DEFAULT_SETTINGS;
    }
    const raw = fs.readFileSync(SETTINGS_FILE, "utf-8");
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch (error) {
    log.error("store-settings", error, { message: "Failed to read store settings" });
    return DEFAULT_SETTINGS;
  }
}

export function updateStoreSettings(updates: Partial<StoreSettings>): StoreSettings {
  try {
    const current = getStoreSettings();
    const updated: StoreSettings = { ...current, ...updates };
    const dir = path.dirname(SETTINGS_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (jsonWritesAllowed()) {
      fs.writeFileSync(SETTINGS_FILE, JSON.stringify(updated, null, 2), "utf-8");
    }
    return updated;
  } catch (error) {
    log.error("store-settings", error, { message: "Failed to save store settings" });
    return getStoreSettings();
  }
}
