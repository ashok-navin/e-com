import type { Order } from "@/types";
import type { StoreSettings } from "./store-settings";
import { PAYMENT_STATUS_LABEL, normalizePaymentStatus } from "./order-lifecycle";

/** Brand name as printed on the slip (client-confirmed spelling). */
export const SLIP_STORE_NAME = "Buddy Craftwork";

export interface PackingSlip {
  storeName: string;
  /** Contact lines from store settings; only those that are really set (never invented) */
  contactLines: string[];
  orderId: string;
  date: string;
  shipTo: {
    name: string;
    phone: string;
    structured?: { line1: string; landmark?: string; city: string; state: string; pincode: string };
    address: string;
  };
  items: { id: string; name: string; weight?: string; quantity: number; price: number }[];
  totalPieces: number;
  isGift: boolean;
  giftMessage?: string;
  /** Item prices and totals are printed only for non-gift orders */
  showPrices: boolean;
  totals: { subtotal: number; deliveryCharge: number; discount: number; total: number } | null;
  paymentMethod: string;
  paymentStatusLabel: string;
  /** Amount to collect: only Cash on Delivery orders that are not yet paid */
  codAmount: number | null;
}

export function isCashOnDelivery(method: string | undefined): boolean {
  return /cash on delivery|\bcod\b/i.test(method || "");
}

export function buildPackingSlip(order: Order, settings: Partial<StoreSettings> | null): PackingSlip {
  const isGift = Boolean(order.isGift);
  const paymentStatus = normalizePaymentStatus(order.paymentStatus);
  const contactLines = [settings?.storeAddress, settings?.storePhone, settings?.storeEmail]
    .map((v) => (typeof v === "string" ? v.trim() : ""))
    .filter(Boolean);
  const shipping = order.customer.shipping;
  return {
    storeName: SLIP_STORE_NAME,
    contactLines,
    orderId: order.id,
    date: order.date,
    shipTo: {
      name: order.customer.fullName,
      phone: order.customer.phone,
      ...(shipping ? { structured: shipping } : {}),
      address: order.customer.address,
    },
    items: order.items.map((i) => ({ id: i.id, name: i.name, weight: i.weight, quantity: i.quantity, price: i.price })),
    totalPieces: order.items.reduce((n, i) => n + (i.quantity || 0), 0),
    isGift,
    giftMessage: isGift ? order.giftMessage : undefined,
    showPrices: !isGift,
    totals: isGift
      ? null
      : { subtotal: order.subtotal, deliveryCharge: order.deliveryCharge, discount: order.discount, total: order.totalAmount },
    paymentMethod: order.paymentMethod,
    paymentStatusLabel: PAYMENT_STATUS_LABEL[paymentStatus],
    codAmount: isCashOnDelivery(order.paymentMethod) && paymentStatus === "pending" && order.status !== "cancelled" ? order.totalAmount : null,
  };
}
