/**
 * Delivery fee rules (pure; safe for server and browser). Amounts come only from Admin > Settings:
 * nothing here supplies a default fee or free-shipping threshold.
 */

export interface DeliverySettings {
  tier1MaxAmount?: number | null;
  tier1DeliveryFee?: number | null;
  tier2MaxAmount?: number | null;
  tier2DeliveryFee?: number | null;
  freeShippingMinAmount?: number | null;
}

/** A stored amount, or undefined when it isn't set (null, empty, negative or not a number). */
export function optionalAmount(v: unknown): number | undefined {
  if (v === null || v === undefined || v === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

/** Delivery fees are confirmed (both tiers and the tier 1 limit are set). */
export function isDeliveryConfigured(s?: DeliverySettings | null): boolean {
  return (
    optionalAmount(s?.tier1MaxAmount) !== undefined &&
    optionalAmount(s?.tier1DeliveryFee) !== undefined &&
    optionalAmount(s?.tier2DeliveryFee) !== undefined
  );
}

/** The free-shipping threshold when one is set (0 or empty means no free-shipping offer). */
export function freeShippingMin(s?: DeliverySettings | null): number | undefined {
  const v = optionalAmount(s?.freeShippingMinAmount);
  return v && v > 0 ? v : undefined;
}

/**
 * Delivery fee for a subtotal, or null when delivery fees haven't been set up yet
 * (callers must then refuse the order instead of guessing a fee).
 */
export function calculateDeliveryCharge(subtotal: number, settings?: DeliverySettings | null): number | null {
  if (subtotal <= 0) return 0;
  const freeMin = freeShippingMin(settings);
  if (freeMin !== undefined && subtotal >= freeMin) return 0;
  if (!isDeliveryConfigured(settings)) return null;
  const t1Max = optionalAmount(settings!.tier1MaxAmount)!;
  if (subtotal <= t1Max) return optionalAmount(settings!.tier1DeliveryFee)!;
  return optionalAmount(settings!.tier2DeliveryFee)!;
}


/** Shown when checkout is blocked because delivery charges are not set in admin. */
export const DELIVERY_NOT_SET_UP = "Delivery charges aren't set up yet, so orders can't be placed right now. Please contact us.";
