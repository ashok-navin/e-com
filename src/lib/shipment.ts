/**
 * Shipment tracking details recorded by staff when an order is handed to a courier:
 * courier name, tracking number (AWB) and an optional tracking link.
 * Server-safe and client-safe (no React, no Node APIs): the admin form and the API share these rules,
 * but the API result is the one that counts.
 *
 * Nothing here is pre-filled: there is no courier list and no default courier.
 */
import type { OrderStatus } from "./order-lifecycle";

export const COURIER_NAME_MAX = 80;
export const TRACKING_NUMBER_MAX = 60;
export const TRACKING_URL_MAX = 500;

/** A change to the stored details. A missing key leaves that field alone; null clears it. */
export interface ShipmentChange {
  courierName?: string | null;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
}

export interface ShipmentDetails {
  courierName?: string;
  trackingNumber?: string;
  trackingUrl?: string;
}

/** Shipment details can be recorded once the parcel is with the courier, until it is delivered. */
export function shipmentEditable(status: OrderStatus): boolean {
  return status === "shipped" || status === "out_for_delivery";
}

/** The customer sees the details from dispatch onwards (they stay on a delivered order as a record). */
export function shipmentVisible(status: OrderStatus): boolean {
  return status === "shipped" || status === "out_for_delivery" || status === "delivered";
}

/** Removes control and invisible formatting characters, collapses whitespace and trims. */
function cleanText(value: string): string {
  return value
    .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u2028-\u202F\u2060-\u206F\uFEFF]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Returns the normalised link when it is a plain http(s) URL, otherwise null.
 * Also used when rendering, so a value that somehow bypassed validation is never turned into a link.
 */
export function safeTrackingUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw || raw.length > TRACKING_URL_MAX || /[\s\u0000-\u001F\u007F<>"'`\\]/.test(raw)) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (!url.hostname || url.username || url.password) return null;
  const out = url.toString();
  return out.length > TRACKING_URL_MAX ? null : out;
}

/**
 * Validates and normalises shipment fields sent by the admin form.
 * Every field is optional; an empty string (or null) clears the stored value.
 */
export function validateShipmentInput(raw: unknown): { ok: true; shipment: ShipmentChange } | { ok: false; error: string } {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "Shipment details are not valid." };
  }
  const src = raw as Record<string, unknown>;
  const shipment: ShipmentChange = {};

  for (const key of ["courierName", "trackingNumber", "trackingUrl"] as const) {
    const v = src[key];
    if (v !== undefined && v !== null && typeof v !== "string") {
      return { ok: false, error: "Shipment details are not valid." };
    }
  }

  if (src.courierName !== undefined) {
    const v = cleanText((src.courierName as string | null) || "");
    if (v.length > COURIER_NAME_MAX) return { ok: false, error: `Courier name is too long (maximum ${COURIER_NAME_MAX} characters).` };
    if (/[<>]/.test(v)) return { ok: false, error: "Courier name cannot contain < or >." };
    shipment.courierName = v || null;
  }

  if (src.trackingNumber !== undefined) {
    const v = cleanText((src.trackingNumber as string | null) || "");
    if (v.length > TRACKING_NUMBER_MAX) return { ok: false, error: `Tracking number is too long (maximum ${TRACKING_NUMBER_MAX} characters).` };
    if (v && !/^[A-Za-z0-9][A-Za-z0-9 ./_#-]*$/.test(v)) {
      return { ok: false, error: "Tracking number can contain only letters, numbers, spaces and - / . _ #" };
    }
    shipment.trackingNumber = v || null;
  }

  if (src.trackingUrl !== undefined) {
    const v = ((src.trackingUrl as string | null) || "").trim();
    if (!v) {
      shipment.trackingUrl = null;
    } else {
      if (v.length > TRACKING_URL_MAX) return { ok: false, error: `Tracking link is too long (maximum ${TRACKING_URL_MAX} characters).` };
      const url = safeTrackingUrl(v);
      if (!url) return { ok: false, error: "Tracking link must be a full web address starting with http:// or https://" };
      shipment.trackingUrl = url;
    }
  }

  return { ok: true, shipment };
}

/** The stored values after applying a change, and which fields actually changed. */
export function applyShipmentChange(
  current: ShipmentDetails,
  change: ShipmentChange
): { next: ShipmentDetails; changed: boolean } {
  const next: ShipmentDetails = { ...current };
  let changed = false;
  for (const key of ["courierName", "trackingNumber", "trackingUrl"] as const) {
    if (change[key] === undefined) continue;
    const value = change[key] || undefined;
    if ((current[key] || undefined) !== value) changed = true;
    next[key] = value;
  }
  return { next, changed };
}

/** One-line record of the shipment details for the order's status history. */
export function describeShipment(details: ShipmentDetails): string {
  const parts = [
    details.courierName ? `Courier: ${details.courierName}` : "",
    details.trackingNumber ? `Tracking number: ${details.trackingNumber}` : "",
    details.trackingUrl ? `Tracking link: ${details.trackingUrl}` : "",
  ].filter(Boolean);
  return parts.length ? `Shipment details — ${parts.join(" · ")}` : "Shipment details removed.";
}

/**
 * Should the customer get an order-update email because staff added or changed tracking details
 * on an order that is already with the courier? Pure decision; the caller sends.
 * - never together with a status change (that status email already shows the shipment block)
 * - only while the order is shipped / out for delivery
 * - first time any detail is recorded, or the tracking number or link changed
 * - never when the result has neither a tracking number nor a usable link (details removed)
 * - never when nothing changed (editing the same values twice sends once)
 */
export function shouldEmailTrackingUpdate(params: {
  status: OrderStatus;
  statusChanged: boolean;
  before: ShipmentDetails;
  after: ShipmentDetails;
  email?: string | null;
}): boolean {
  const { status, statusChanged, before, after } = params;
  const to = (params.email || "").trim();
  if (!to || to === "guest@example.com") return false;
  if (statusChanged || !shipmentEditable(status)) return false;
  const hasTracking = Boolean(after.trackingNumber) || Boolean(safeTrackingUrl(after.trackingUrl));
  if (!hasTracking) return false;
  const had = Boolean(before.courierName || before.trackingNumber || before.trackingUrl);
  if (!had) return true;
  return (before.trackingNumber || "") !== (after.trackingNumber || "") || (before.trackingUrl || "") !== (after.trackingUrl || "");
}
