import { CustomerDetails } from "@/types";
import { composeAddress, validateShippingAddress } from "./indian-address";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const GIFT_MESSAGE_MAX = 200;

/**
 * Gift options sent with an order: { isGift, giftMessage }. The message only counts when the order is a gift.
 * Free text is cleaned like other shopper text: control characters removed, line breaks kept (max 2 in a row),
 * ends trimmed. It is escaped when rendered; it is never treated as HTML.
 */
export function validateGiftOptions(
  rawIsGift: unknown,
  rawMessage: unknown
): { ok: true; isGift: boolean; giftMessage: string | null } | { ok: false; error: string } {
  const isGift = rawIsGift === true || rawIsGift === "true";
  if (!isGift) return { ok: true, isGift: false, giftMessage: null };
  if (rawMessage !== undefined && rawMessage !== null && typeof rawMessage !== "string") {
    return { ok: false, error: "Gift message is not valid." };
  }
  const message = sanitizeGiftMessage(typeof rawMessage === "string" ? rawMessage : "");
  if (message.length > GIFT_MESSAGE_MAX) {
    return { ok: false, error: `Gift message can be at most ${GIFT_MESSAGE_MAX} characters.` };
  }
  return { ok: true, isGift: true, giftMessage: message || null };
}

export function sanitizeGiftMessage(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Validates and normalises the shopper details sent with an order.
 * The delivery address must arrive as structured parts (`shipping`: line1, landmark?, city, state, pincode);
 * the single-line `address` is always composed here on the server, never taken from the browser.
 */
export function validateCustomerDetails(
  raw: any
): { ok: true; customer: CustomerDetails } | { ok: false; error: string } {
  const fullName = typeof raw?.fullName === "string" ? raw.fullName.trim() : "";
  const email = typeof raw?.email === "string" ? raw.email.trim() : "";
  const phone = typeof raw?.phone === "string" ? raw.phone.replace(/\D/g, "").slice(-10) : "";

  if (!fullName) return { ok: false, error: "Please enter your full name." };
  if (fullName.length > 150) return { ok: false, error: "Name is too long." };
  if (phone.length !== 10) return { ok: false, error: "Please enter a valid 10-digit mobile number." };
  if (!EMAIL_RE.test(email) || email.length > 191) return { ok: false, error: "Please enter a valid email address." };
  if (!raw?.shipping || typeof raw.shipping !== "object") {
    return { ok: false, error: "Please enter your delivery address (house / street, city, state and PIN code)." };
  }
  const shipping = validateShippingAddress(raw.shipping);
  if (!shipping.ok) return { ok: false, error: shipping.error };

  return { ok: true, customer: { fullName, email, phone, address: composeAddress(shipping.value), shipping: shipping.value } };
}
