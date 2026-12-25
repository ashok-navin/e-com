import fs from "fs";
import path from "path";
import { getCollection } from "./db";
import { rethrowIfDatabaseRequired, jsonWritesAllowed } from "./data-mode";
import { log } from "./logger";

export interface Coupon {
  id: string;
  code: string;
  description?: string;
  discountType: "fixed" | "percentage";
  discountValue: number;
  minOrderValue?: number;
  maxDiscount?: number;
  expiresAt?: string;
  /** Category slugs this coupon is limited to. Empty/undefined = applies to the whole cart. */
  applicableCategories?: string[];
  /** Not valid before this date (ISO) */
  startsAt?: string;
  /** Total redemptions allowed across all customers (undefined = unlimited) */
  usageLimit?: number;
  /** Redemptions allowed per customer email (undefined = unlimited) */
  perCustomerLimit?: number;
  /** Redemptions so far (orders placed with this coupon) */
  usedCount?: number;
  /**
   * Listed in the cart's "Available Offers" (public, no login). False/undefined = private: the code
   * still works when typed in, but is never advertised.
   */
  isPublic?: boolean;
  status: "Active" | "Inactive";
  createdAt: number;
}

/** Cart line used for category-restricted coupons. */
export interface CouponLine {
  categorySlug?: string;
  lineTotal: number;
}

/**
 * Pure coupon rule check, shared by the DB and file code paths.
 * `lines` is optional: without it a category-restricted coupon is checked against the whole subtotal.
 */
export function evaluateCoupon(
  coupon: Coupon,
  subtotal: number,
  lines?: CouponLine[]
): { valid: boolean; discount: number; coupon?: Coupon; error?: string } {
  if (coupon.status !== "Active") {
    return { valid: false, discount: 0, error: `Coupon '${coupon.code}' is no longer active.` };
  }

  if (coupon.startsAt) {
    const start = new Date(coupon.startsAt).getTime();
    if (!Number.isNaN(start) && start > Date.now()) {
      return { valid: false, discount: 0, error: `Coupon '${coupon.code}' is not active yet.` };
    }
  }

  if (coupon.usageLimit !== undefined && (coupon.usedCount || 0) >= coupon.usageLimit) {
    return { valid: false, discount: 0, error: `Coupon '${coupon.code}' has reached its usage limit.` };
  }

  if (coupon.expiresAt) {
    const exp = new Date(coupon.expiresAt).getTime();
    if (!Number.isNaN(exp) && exp < Date.now()) {
      return { valid: false, discount: 0, error: `Coupon '${coupon.code}' has expired.` };
    }
  }

  if (coupon.minOrderValue && subtotal < coupon.minOrderValue) {
    return {
      valid: false,
      discount: 0,
      error: `Coupon '${coupon.code}' requires a minimum order of ₹${coupon.minOrderValue} (Add ₹${Math.ceil(coupon.minOrderValue - subtotal)} more to apply).`,
    };
  }

  // Discount base: whole cart, or only the lines in the coupon's categories
  let base = subtotal;
  const scope = (coupon.applicableCategories || []).filter(Boolean);
  if (scope.length > 0 && lines) {
    base = lines
      .filter((l) => l.categorySlug && scope.includes(l.categorySlug))
      .reduce((sum, l) => sum + l.lineTotal, 0);
    if (base <= 0) {
      return {
        valid: false,
        discount: 0,
        error: `Coupon '${coupon.code}' is only valid on selected categories (${scope.map((c) => c.replace(/-/g, " ")).join(", ")}).`,
      };
    }
  }

  let discount = 0;
  if (coupon.discountType === "fixed") {
    discount = Math.min(base, coupon.discountValue);
  } else {
    discount = Math.round((base * coupon.discountValue) / 100);
    if (coupon.maxDiscount && discount > coupon.maxDiscount) discount = coupon.maxDiscount;
  }

  return { valid: true, discount, coupon };
}

const COUPONS_FILE = path.join(process.cwd(), "src", "data", "custom-coupons.json");

export function mapDbRowToCoupon(row: any): Coupon {
  return {
    id: String(row.id),
    code: String(row.code).toUpperCase(),
    description: row.description || "",
    discountType: row.discount_type === "percentage" ? "percentage" : "fixed",
    discountValue: Number(row.discount_value) || 0,
    minOrderValue: Number(row.min_order_value) || 0,
    maxDiscount: row.max_discount ? Number(row.max_discount) : undefined,
    expiresAt: row.expires_at || undefined,
    applicableCategories: row.applicable_categories
      ? String(row.applicable_categories).split(",").map((c: string) => c.trim()).filter(Boolean)
      : undefined,
    startsAt: row.starts_at ? new Date(row.starts_at).toISOString() : undefined,
    usageLimit: row.usage_limit !== null && row.usage_limit !== undefined ? Number(row.usage_limit) : undefined,
    perCustomerLimit:
      row.per_customer_limit !== null && row.per_customer_limit !== undefined ? Number(row.per_customer_limit) : undefined,
    usedCount: Number(row.used_count) || 0,
    isPublic: row.is_public === true,
    status: row.status === "Inactive" ? "Inactive" : "Active",
    createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
  };
}

// No coupons are built in: every coupon must be created by an admin (Admin > Coupons).
export const DEFAULT_FALLBACK_COUPONS: Coupon[] = [];

export async function getAllCouponsFromDb(): Promise<Coupon[]> {
  try {
    const col = await getCollection("coupons");
    if (col) {
      const rows = await col.find({}).sort({ created_at: -1 }).toArray();
      return rows.map(mapDbRowToCoupon);
    }
  } catch (err: any) {
    rethrowIfDatabaseRequired(err);
    log.error("coupons-store", err.message, { message: "coupons-store getAllCouponsFromDb error" });
  }
  return getAllCoupons();
}

/**
 * Admin-editable coupon fields. `null` clears an optional field (= no limit / no date).
 * `usedCount` is deliberately absent: it is maintained only by the order service.
 */
export interface CouponInput {
  code?: string;
  description?: string;
  discountType?: "fixed" | "percentage";
  discountValue?: number;
  minOrderValue?: number | null;
  maxDiscount?: number | null;
  startsAt?: string | null;
  expiresAt?: string | null;
  applicableCategories?: string[] | null;
  usageLimit?: number | null;
  perCustomerLimit?: number | null;
  /** Show in the cart's public offers list. Defaults to false (private) when a coupon is created. */
  isPublic?: boolean;
  status?: "Active" | "Inactive";
}

export const COUPON_CODE_PATTERN = /^[A-Z0-9]{3,30}$/;

function optionalNumber(v: unknown): number | null | undefined {
  if (v === undefined) return undefined;
  if (v === null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
}

function optionalDate(v: unknown): string | null | undefined {
  if (v === undefined) return undefined;
  if (v === null || v === "") return null;
  const t = new Date(String(v)).getTime();
  return Number.isNaN(t) ? "invalid" : new Date(t).toISOString();
}

/**
 * Normalises an admin payload into CouponInput, keeping only editable keys that were sent.
 * Unknown keys (id, usedCount, createdAt, …) are dropped.
 */
export function normalizeCouponInput(raw: any): CouponInput {
  const out: CouponInput = {};
  if (!raw || typeof raw !== "object") return out;
  if (raw.code !== undefined) out.code = String(raw.code || "").trim().toUpperCase();
  if (raw.description !== undefined) out.description = String(raw.description || "").trim().slice(0, 255);
  if (raw.discountType !== undefined) out.discountType = raw.discountType === "percentage" ? "percentage" : "fixed";
  if (raw.discountValue !== undefined) out.discountValue = Number(raw.discountValue);
  const minOrder = optionalNumber(raw.minOrderValue);
  if (minOrder !== undefined) out.minOrderValue = minOrder;
  const maxDiscount = optionalNumber(raw.maxDiscount);
  if (maxDiscount !== undefined) out.maxDiscount = maxDiscount;
  const startsAt = optionalDate(raw.startsAt);
  if (startsAt !== undefined) out.startsAt = startsAt;
  const expiresAt = optionalDate(raw.expiresAt);
  if (expiresAt !== undefined) out.expiresAt = expiresAt;
  if (raw.applicableCategories !== undefined) {
    const list = Array.isArray(raw.applicableCategories)
      ? raw.applicableCategories
      : typeof raw.applicableCategories === "string"
      ? raw.applicableCategories.split(",")
      : [];
    const clean = list.map((c: unknown) => String(c).trim()).filter(Boolean);
    out.applicableCategories = clean.length ? Array.from(new Set(clean)) as string[] : null;
  }
  const usageLimit = optionalNumber(raw.usageLimit);
  if (usageLimit !== undefined) out.usageLimit = usageLimit;
  const perCustomer = optionalNumber(raw.perCustomerLimit);
  if (perCustomer !== undefined) out.perCustomerLimit = perCustomer;
  // Strict: only an explicit true makes a coupon public
  if (raw.isPublic !== undefined) out.isPublic = raw.isPublic === true || raw.isPublic === "true";
  if (raw.status !== undefined) out.status = raw.status === "Inactive" ? "Inactive" : "Active";
  return out;
}

/** Full validation of a coupon as it would be stored. Returns an error message or null. */
export function validateCouponFields(c: {
  code: string;
  discountType: "fixed" | "percentage";
  discountValue: number;
  minOrderValue?: number | null;
  maxDiscount?: number | null;
  startsAt?: string | null;
  expiresAt?: string | null;
  usageLimit?: number | null;
  perCustomerLimit?: number | null;
}): string | null {
  if (!c.code) return "Coupon code is required.";
  if (!COUPON_CODE_PATTERN.test(c.code)) return "Coupon code must be 3–30 characters, letters A–Z and digits 0–9 only.";
  if (!Number.isFinite(c.discountValue) || c.discountValue <= 0) return "Discount value must be greater than zero.";
  if (c.discountType === "percentage" && c.discountValue > 100) return "Percentage discount cannot exceed 100%.";
  if (c.minOrderValue !== undefined && c.minOrderValue !== null && (!Number.isFinite(c.minOrderValue) || c.minOrderValue < 0)) {
    return "Minimum order value must be 0 or more.";
  }
  if (c.maxDiscount !== undefined && c.maxDiscount !== null && (!Number.isFinite(c.maxDiscount) || c.maxDiscount <= 0)) {
    return "Maximum discount must be greater than zero, or left empty for no cap.";
  }
  if (c.startsAt === "invalid") return "Start date is not a valid date.";
  if (c.expiresAt === "invalid") return "Expiry date is not a valid date.";
  if (c.startsAt && c.expiresAt && new Date(c.startsAt).getTime() >= new Date(c.expiresAt).getTime()) {
    return "The start date must be before the expiry date.";
  }
  for (const [label, v] of [
    ["Total usage limit", c.usageLimit],
    ["Per-customer limit", c.perCustomerLimit],
  ] as const) {
    if (v !== undefined && v !== null && (!Number.isInteger(v) || v < 1)) {
      return `${label} must be a whole number of 1 or more, or left empty for unlimited.`;
    }
  }
  if (c.usageLimit && c.perCustomerLimit && c.perCustomerLimit > c.usageLimit) {
    return "Per-customer limit cannot be higher than the total usage limit.";
  }
  return null;
}

function mergeCoupon(existing: Coupon, input: CouponInput): Coupon {
  const pick = <T,>(v: T | null | undefined, cur: T | undefined): T | undefined =>
    v === undefined ? cur : v === null ? undefined : v;
  return {
    ...existing,
    code: input.code ?? existing.code,
    description: input.description ?? existing.description,
    discountType: input.discountType ?? existing.discountType,
    discountValue: input.discountValue ?? existing.discountValue,
    minOrderValue: input.minOrderValue === undefined ? existing.minOrderValue : input.minOrderValue ?? 0,
    maxDiscount: pick(input.maxDiscount, existing.maxDiscount),
    startsAt: pick(input.startsAt, existing.startsAt),
    expiresAt: pick(input.expiresAt, existing.expiresAt),
    applicableCategories: pick(input.applicableCategories, existing.applicableCategories),
    usageLimit: pick(input.usageLimit, existing.usageLimit),
    perCustomerLimit: pick(input.perCustomerLimit, existing.perCustomerLimit),
    isPublic: input.isPublic ?? existing.isPublic === true,
    status: input.status ?? existing.status,
  };
}

/** What a shopper may see about a coupon: no usage counts or limits. */
export interface PublicCoupon {
  id: string;
  code: string;
  description?: string;
  discountType: "fixed" | "percentage";
  discountValue: number;
  minOrderValue?: number;
  maxDiscount?: number;
  startsAt?: string;
  expiresAt?: string;
  applicableCategories?: string[];
  status: "Active" | "Inactive";
}

export function toPublicCoupon(c: Coupon): PublicCoupon {
  return {
    id: c.id,
    code: c.code,
    description: c.description,
    discountType: c.discountType,
    discountValue: c.discountValue,
    minOrderValue: c.minOrderValue,
    maxDiscount: c.maxDiscount,
    startsAt: c.startsAt,
    expiresAt: c.expiresAt,
    applicableCategories: c.applicableCategories,
    status: c.status,
  };
}

/** Active, inside its date window and not used up (decided server-side; counts are not exposed). */
export function isCouponCurrentlyOffered(c: Coupon, now = Date.now()): boolean {
  if (c.status !== "Active") return false;
  if (c.startsAt && new Date(c.startsAt).getTime() > now) return false;
  if (c.expiresAt) {
    const exp = new Date(c.expiresAt).getTime();
    if (!Number.isNaN(exp) && exp < now) return false;
  }
  if (c.usageLimit !== undefined && (c.usedCount || 0) >= c.usageLimit) return false;
  return true;
}

/**
 * May this coupon be shown to anyone without a login (cart "Available Offers")?
 * Only when the admin marked it public AND it is currently on offer. Private codes are never listed.
 */
export function isCouponPubliclyListed(c: Coupon, now = Date.now()): boolean {
  return c.isPublic === true && isCouponCurrentlyOffered(c, now);
}

export async function addCouponToDb(raw: CouponInput | Record<string, unknown>): Promise<{ success: boolean; coupon?: Coupon; error?: string }> {
  const input = normalizeCouponInput(raw);
  const candidate = {
    code: input.code || "",
    discountType: input.discountType || "fixed",
    discountValue: Number(input.discountValue),
    minOrderValue: input.minOrderValue ?? 0,
    maxDiscount: input.maxDiscount ?? null,
    startsAt: input.startsAt ?? null,
    expiresAt: input.expiresAt ?? null,
    usageLimit: input.usageLimit ?? null,
    perCustomerLimit: input.perCustomerLimit ?? null,
  };
  const invalid = validateCouponFields(candidate);
  if (invalid) return { success: false, error: invalid };

  const id = `coup-${Date.now()}`;
  const status = input.status || "Active";
  const categories = input.applicableCategories && input.applicableCategories.length ? input.applicableCategories : null;

  try {
    const col = await getCollection("coupons");
    if (col) {
      const existing = await col.findOne({ code: candidate.code });
      if (existing) {
        return { success: false, error: `Coupon code '${candidate.code}' already exists.` };
      }
      const doc = {
        id,
        code: candidate.code,
        description: input.description || "",
        discount_type: candidate.discountType,
        discount_value: candidate.discountValue,
        min_order_value: candidate.minOrderValue || 0,
        status,
        max_discount: candidate.maxDiscount,
        expires_at: candidate.expiresAt,
        applicable_categories: categories ? categories.join(",") : null,
        starts_at: candidate.startsAt,
        usage_limit: candidate.usageLimit,
        per_customer_limit: candidate.perCustomerLimit,
        used_count: 0,
        is_public: input.isPublic === true,
        created_at: new Date().toISOString(),
      };
      await col.insertOne(doc);
      return { success: true, coupon: mapDbRowToCoupon(doc) };
    }
  } catch (err: any) {
    rethrowIfDatabaseRequired(err);
    log.error("coupons-store", err.message, { message: "coupons-store addCouponToDb error" });
  }

  return addCoupon(input);
}

async function getCouponById(id: string): Promise<Coupon | null> {
  const col = await getCollection("coupons");
  if (col) {
    const doc = await col.findOne({ id });
    return doc ? mapDbRowToCoupon(doc) : null;
  }
  return getAllCoupons().find((c) => c.id === id) || null;
}

export async function updateCouponInDb(
  id: string,
  raw: CouponInput | Record<string, unknown>
): Promise<{ success: boolean; coupon?: Coupon; error?: string; notFound?: boolean }> {
  const input = normalizeCouponInput(raw);
  try {
    const existing = await getCouponById(id);
    if (!existing) return { success: false, notFound: true, error: "Coupon not found." };
    const merged = mergeCoupon(existing, input);
    const invalid = validateCouponFields({
      ...merged,
      code: merged.code === existing.code && !COUPON_CODE_PATTERN.test(existing.code) ? "LEGACYOK" : merged.code,
      minOrderValue: merged.minOrderValue ?? 0,
      startsAt: input.startsAt === "invalid" ? "invalid" : merged.startsAt,
      expiresAt: input.expiresAt === "invalid" ? "invalid" : merged.expiresAt,
    });
    if (invalid) return { success: false, error: invalid };

    const col = await getCollection("coupons");
    if (col) {
      if (merged.code !== existing.code) {
        const dup = await col.findOne({ code: merged.code, id: { $ne: id } });
        if (dup) return { success: false, error: `Coupon code '${merged.code}' already exists.` };
      }
      const doc = await col.findOneAndUpdate(
        { id },
        {
          $set: {
            code: merged.code,
            description: merged.description || "",
            discount_type: merged.discountType,
            discount_value: merged.discountValue,
            min_order_value: merged.minOrderValue || 0,
            status: merged.status,
            max_discount: merged.maxDiscount ?? null,
            expires_at: merged.expiresAt || null,
            applicable_categories:
              merged.applicableCategories && merged.applicableCategories.length
                ? merged.applicableCategories.join(",")
                : null,
            starts_at: merged.startsAt || null,
            usage_limit: merged.usageLimit ?? null,
            per_customer_limit: merged.perCustomerLimit ?? null,
            is_public: merged.isPublic === true,
            updated_at: new Date().toISOString(),
          },
        },
        { returnDocument: "after" }
      );
      return doc
        ? { success: true, coupon: mapDbRowToCoupon(doc) }
        : { success: false, notFound: true, error: "Coupon not found." };
    }

    if (merged.code !== existing.code && getAllCoupons().some((c) => c.id !== id && c.code.toUpperCase() === merged.code)) {
      return { success: false, error: `Coupon code '${merged.code}' already exists.` };
    }
    const updated = updateCoupon(id, merged);
    return updated ? { success: true, coupon: updated } : { success: false, notFound: true, error: "Coupon not found." };
  } catch (err: any) {
    rethrowIfDatabaseRequired(err);
    log.error("coupons-store", err.message, { message: "coupons-store updateCouponInDb error" });
    return { success: false, error: "Could not update the coupon." };
  }
}

export async function getCouponRedemptionCount(id: string): Promise<number> {
  const coupon = await getCouponById(id);
  if (!coupon) return 0;
  const col = await getCollection("coupon_redemptions");
  if (col) {
    const n = await col.countDocuments({ couponCode: coupon.code.toUpperCase() });
    return Math.max(n, coupon.usedCount || 0);
  }
  return coupon.usedCount || 0;
}

export async function deleteCouponFromDb(id: string): Promise<{ deleted: boolean; error?: string; code?: "has_redemptions" | "not_found" }> {
  try {
    const existing = await getCouponById(id);
    if (!existing) return { deleted: false, code: "not_found", error: "Coupon not found." };
    if ((await getCouponRedemptionCount(id)) > 0) {
      return {
        deleted: false,
        code: "has_redemptions",
        error: "This coupon has been used on orders, so it can't be deleted. Deactivate it instead.",
      };
    }
    const col = await getCollection("coupons");
    if (col) {
      const res = await col.deleteOne({ id });
      return res.deletedCount > 0 ? { deleted: true } : { deleted: false, code: "not_found", error: "Coupon not found." };
    }
  } catch (err: any) {
    rethrowIfDatabaseRequired(err);
    log.error("coupons-store", err.message, { message: "coupons-store deleteCouponFromDb error" });
  }

  return deleteCoupon(id) ? { deleted: true } : { deleted: false, code: "not_found", error: "Coupon not found." };
}

export async function validateCouponInDb(
  code: string,
  subtotal: number,
  lines?: CouponLine[],
  customerEmail?: string
): Promise<{
  valid: boolean;
  discount: number;
  coupon?: Coupon;
  error?: string;
}> {
  const normalized = (code || "").trim().toUpperCase();
  if (!normalized) {
    return { valid: false, discount: 0, error: "Please enter a coupon code." };
  }

  try {
    const col = await getCollection("coupons");
    if (col) {
      const doc = await col.findOne({ code: normalized });
      if (!doc) {
        return { valid: false, discount: 0, error: `Invalid coupon code '${normalized}'.` };
      }
      const coupon = mapDbRowToCoupon(doc);
      const result = evaluateCoupon(coupon, subtotal, lines);
      if (result.valid && coupon.perCustomerLimit !== undefined && customerEmail) {
        const redemptions = await getCollection("coupon_redemptions");
        if (redemptions) {
          const used = await redemptions.countDocuments({
            couponCode: normalized,
            customerEmail: customerEmail.trim().toLowerCase(),
          });
          if (used >= coupon.perCustomerLimit) {
            return { valid: false, discount: 0, error: `You have already used coupon '${normalized}' the maximum number of times.` };
          }
        }
      }
      return result;
    }
  } catch (err: any) {
    rethrowIfDatabaseRequired(err);
    log.error("coupons-store", err.message, { message: "coupons-store validateCouponInDb error" });
  }

  return validateCoupon(code, subtotal, lines);
}

// ================= Legacy File Helpers (Fallback Only) =================
function ensureCouponsFile(): void {
  const dir = path.dirname(COUPONS_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(COUPONS_FILE)) {
    fs.writeFileSync(COUPONS_FILE, "[]", "utf-8");
  }
}

export function getAllCoupons(): Coupon[] {
  ensureCouponsFile();
  try {
    const raw = fs.readFileSync(COUPONS_FILE, "utf-8");
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch {}
  return DEFAULT_FALLBACK_COUPONS;
}

function saveCoupons(coupons: Coupon[]): void {
  if (!jsonWritesAllowed()) return;
  ensureCouponsFile();
  fs.writeFileSync(COUPONS_FILE, JSON.stringify(coupons, null, 2), "utf-8");
}

export function addCoupon(input: CouponInput): { success: boolean; coupon?: Coupon; error?: string } {
  const coupons = getAllCoupons();
  const normalizedCode = (input.code || "").trim().toUpperCase();

  if (coupons.some((c) => c.code.toUpperCase() === normalizedCode)) {
    return { success: false, error: `Coupon code '${normalizedCode}' already exists.` };
  }

  const newCoupon: Coupon = {
    id: `coup-${Date.now()}`,
    code: normalizedCode,
    description: input.description || "",
    discountType: input.discountType || "fixed",
    discountValue: Number(input.discountValue),
    minOrderValue: input.minOrderValue ? Number(input.minOrderValue) : 0,
    maxDiscount: input.maxDiscount ?? undefined,
    startsAt: input.startsAt ?? undefined,
    expiresAt: input.expiresAt ?? undefined,
    applicableCategories: input.applicableCategories ?? undefined,
    usageLimit: input.usageLimit ?? undefined,
    perCustomerLimit: input.perCustomerLimit ?? undefined,
    usedCount: 0,
    isPublic: input.isPublic === true,
    status: input.status || "Active",
    createdAt: Date.now(),
  };

  coupons.unshift(newCoupon);
  saveCoupons(coupons);
  return { success: true, coupon: newCoupon };
}

export function updateCoupon(id: string, updates: Partial<Coupon>): Coupon | null {
  const coupons = getAllCoupons();
  const index = coupons.findIndex((c) => c.id === id);
  if (index === -1) return null;

  if (updates.code) {
    updates.code = updates.code.trim().toUpperCase();
  }

  const updated: Coupon = {
    ...coupons[index],
    ...updates,
  };

  coupons[index] = updated;
  saveCoupons(coupons);
  return updated;
}

export function deleteCoupon(id: string): boolean {
  const coupons = getAllCoupons();
  const filtered = coupons.filter((c) => c.id !== id);
  if (filtered.length === coupons.length) return false;

  saveCoupons(filtered);
  return true;
}

export function validateCoupon(
  code: string,
  subtotal: number,
  lines?: CouponLine[]
): {
  valid: boolean;
  discount: number;
  coupon?: Coupon;
  error?: string;
} {
  const normalized = (code || "").trim().toUpperCase();
  if (!normalized) {
    return { valid: false, discount: 0, error: "Please enter a coupon code." };
  }

  const coupon = getAllCoupons().find((c) => c.code.toUpperCase() === normalized);
  if (!coupon) {
    return { valid: false, discount: 0, error: `Invalid coupon code '${normalized}'.` };
  }
  return evaluateCoupon(coupon, subtotal, lines);
}
