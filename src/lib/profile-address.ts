/**
 * Account > Profile default shipping address. The address is structured like checkout and saved addresses
 * (same fields, same rules from ./indian-address). Customers who saved a single free-text address before
 * the structured form keep it: the old text is shown in the first line and city, state and PIN code are asked for.
 * It is never parsed automatically.
 *
 * Free of server-only imports: used by the "use client" account page and by tests.
 */
import {
  ADDRESS_FIELDS,
  shippingAddressErrors,
  validateShippingAddress,
  type AddressFieldErrors,
  type ShippingAddress,
} from "./indian-address";

export interface ProfileAddressForm {
  line1: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
}

export const EMPTY_PROFILE_ADDRESS: ProfileAddressForm = { line1: "", landmark: "", city: "", state: "", pincode: "" };

const oneLine = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");

/**
 * The form to show for a customer: the structured address when there is one, otherwise the old free text in the
 * first line (`legacy: true`, so the page can ask for the missing parts), otherwise an empty form.
 */
export function profileFormFromCustomer(c: {
  address?: unknown;
  addressParts?: Partial<ShippingAddress> | null;
}): { form: ProfileAddressForm; legacy: boolean } {
  const p = c.addressParts;
  if (p && oneLine(p.line1) && oneLine(p.city) && oneLine(p.state) && oneLine(p.pincode)) {
    return {
      form: {
        line1: oneLine(p.line1),
        landmark: oneLine(p.landmark),
        city: oneLine(p.city),
        state: oneLine(p.state),
        pincode: oneLine(p.pincode),
      },
      legacy: false,
    };
  }
  const text = oneLine(c.address);
  if (text) return { form: { ...EMPTY_PROFILE_ADDRESS, line1: text }, legacy: true };
  return { form: { ...EMPTY_PROFILE_ADDRESS }, legacy: false };
}

export const isBlankProfileAddress = (f: ProfileAddressForm) => ADDRESS_FIELDS.every((k) => !f[k].trim());

export type ProfileAddressDecision =
  /** The address was not touched: leave what is stored exactly as it is (an old free-text address stays valid) */
  | { action: "keep" }
  /** Every field was emptied on purpose: remove the stored address */
  | { action: "clear" }
  | { action: "save"; value: ShippingAddress }
  | { action: "invalid"; errors: AddressFieldErrors; field: keyof ProfileAddressForm };

/** What saving the profile should do with the address, given the form and whether the shopper changed it. */
export function decideProfileAddress(form: ProfileAddressForm, dirty: boolean): ProfileAddressDecision {
  if (!dirty) return { action: "keep" };
  if (isBlankProfileAddress(form)) return { action: "clear" };
  const result = validateShippingAddress(form);
  if (result.ok) return { action: "save", value: result.value };
  return { action: "invalid", errors: shippingAddressErrors(form), field: result.field };
}
