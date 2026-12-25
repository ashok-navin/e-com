/**
 * Structured Indian delivery address: shared by the checkout form, the saved-address form,
 * the order API and the order service so the browser and the server apply the same rules.
 * This file must stay free of server-only imports (it is used in "use client" components).
 *
 * Only the format is checked here. There is deliberately no PIN code -> city lookup and
 * no serviceability rule: whether a PIN code can be delivered to is the store's decision.
 */

/** States and union territories of India, alphabetical within each group. */
export const INDIAN_STATES: readonly string[] = [
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
  "Andaman and Nicobar Islands",
  "Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Jammu and Kashmir",
  "Ladakh",
  "Lakshadweep",
  "Puducherry",
];

/** Indian PIN code: six digits, the first is never 0. */
export const PINCODE_RE = /^[1-9][0-9]{5}$/;

export const ADDRESS_LIMITS = { line1: 200, landmark: 100, city: 80 } as const;

export interface ShippingAddress {
  /** House / flat number, building, street, area */
  line1: string;
  landmark?: string;
  city: string;
  /** One of INDIAN_STATES */
  state: string;
  /** Six digits */
  pincode: string;
}

export type AddressField = "line1" | "landmark" | "city" | "state" | "pincode";
export const ADDRESS_FIELDS: readonly AddressField[] = ["line1", "landmark", "city", "state", "pincode"];

export type AddressFieldErrors = Partial<Record<AddressField, string>>;

function text(v: unknown): string {
  // Collapse line breaks and runs of spaces: every part is a single line
  return typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "";
}

/** Per-field problems (empty object when the address is acceptable). */
export function shippingAddressErrors(raw: unknown): AddressFieldErrors {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const line1 = text(r.line1);
  const landmark = text(r.landmark);
  const city = text(r.city);
  const state = text(r.state);
  const pincode = text(r.pincode);
  const errors: AddressFieldErrors = {};

  if (line1.length < 3) errors.line1 = "Please enter your house / flat number and street.";
  else if (line1.length > ADDRESS_LIMITS.line1) errors.line1 = `The address line is too long (${ADDRESS_LIMITS.line1} characters at most).`;

  if (landmark.length > ADDRESS_LIMITS.landmark) errors.landmark = `The landmark is too long (${ADDRESS_LIMITS.landmark} characters at most).`;

  if (city.length < 2 || !/\p{L}/u.test(city)) errors.city = "Please enter your city or town.";
  else if (city.length > ADDRESS_LIMITS.city) errors.city = `The city name is too long (${ADDRESS_LIMITS.city} characters at most).`;

  if (!state) errors.state = "Please select your state.";
  else if (!INDIAN_STATES.includes(state)) errors.state = "Please select a state from the list.";

  if (!pincode) errors.pincode = "Please enter your 6-digit PIN code.";
  else if (!PINCODE_RE.test(pincode)) errors.pincode = "Please enter a valid 6-digit PIN code.";

  return errors;
}

/** Validates and normalises a structured address. The first problem (in form order) is returned. */
export function validateShippingAddress(
  raw: unknown
): { ok: true; value: ShippingAddress } | { ok: false; error: string; field: AddressField } {
  const errors = shippingAddressErrors(raw);
  for (const field of ADDRESS_FIELDS) {
    const error = errors[field];
    if (error) return { ok: false, error, field };
  }
  const r = raw as Record<string, unknown>;
  const landmark = text(r.landmark);
  return {
    ok: true,
    value: {
      line1: text(r.line1),
      ...(landmark ? { landmark } : {}),
      city: text(r.city),
      state: text(r.state),
      pincode: text(r.pincode),
    },
  };
}

/**
 * The single-line address kept in orders.shipping_address / customer_addresses.address, read by
 * every screen, e-mail and export that predates the structured fields.
 * e.g. "12 Test Street, Near City Park, Madurai, Tamil Nadu - 625001"
 */
export function composeAddress(a: ShippingAddress): string {
  return [a.line1, a.landmark, a.city, `${a.state} - ${a.pincode}`]
    .map((p) => (p || "").trim())
    .filter(Boolean)
    .join(", ");
}

/** Builds the structured address from database columns; undefined for rows saved before the structured fields. */
export function shippingFromColumns(c: {
  line1?: unknown;
  landmark?: unknown;
  city?: unknown;
  state?: unknown;
  pincode?: unknown;
}): ShippingAddress | undefined {
  const line1 = text(c.line1);
  const city = text(c.city);
  const state = text(c.state);
  const pincode = text(c.pincode);
  if (!line1 || !city || !state || !pincode) return undefined;
  const landmark = text(c.landmark);
  return { line1, ...(landmark ? { landmark } : {}), city, state, pincode };
}
