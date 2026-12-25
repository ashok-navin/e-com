/**
 * Order lifecycle — the single definition of order and payment statuses, allowed transitions,
 * customer-facing labels and tracking stages. Server-safe (no React, no Node APIs).
 *
 *   placed → confirmed → processing → shipped → out_for_delivery → delivered
 *      ↘ cancelled (only before shipping; stock is restored)
 *
 * Payment status is tracked separately: pending → paid (→ refund_pending → refunded), or failed.
 * Nothing here moves payment automatically: e.g. a delivered cash-on-delivery order stays
 * "pending" until staff record that the cash was received.
 */

export const ORDER_STATUSES = [
  "placed",
  "confirmed",
  "processing",
  "shipped",
  "out_for_delivery",
  "delivered",
  "cancelled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = ["pending", "paid", "failed", "refund_pending", "refunded"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

/** The forward journey shown in tracking (cancelled is shown separately). */
export const TRACKING_STAGES: OrderStatus[] = [
  "placed",
  "confirmed",
  "processing",
  "shipped",
  "out_for_delivery",
  "delivered",
];

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  placed: "Order placed",
  confirmed: "Confirmed",
  processing: "Packing",
  shipped: "Shipped",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

/** Short customer-facing explanation of each stage (no promises about timing). */
export const ORDER_STATUS_DESCRIPTION: Record<OrderStatus, string> = {
  placed: "We have received your order.",
  confirmed: "Your order is confirmed.",
  processing: "Your items are being packed.",
  shipped: "Your parcel has been handed to the courier.",
  out_for_delivery: "Your parcel is out for delivery.",
  delivered: "Your parcel has been delivered.",
  cancelled: "This order was cancelled.",
};

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  pending: "Payment pending",
  paid: "Paid",
  failed: "Payment failed",
  refund_pending: "Refund pending",
  refunded: "Refunded",
};

/** Allowed next statuses. Skipping forward is allowed (small stores rarely record every step). */
const NEXT: Record<OrderStatus, OrderStatus[]> = {
  placed: ["confirmed", "processing", "shipped", "cancelled"],
  confirmed: ["processing", "shipped", "cancelled"],
  processing: ["shipped", "cancelled"],
  shipped: ["out_for_delivery", "delivered"],
  out_for_delivery: ["delivered"],
  delivered: [],
  cancelled: [],
};

const PAYMENT_NEXT: Record<PaymentStatus, PaymentStatus[]> = {
  pending: ["paid", "failed"],
  failed: ["paid"],
  paid: ["refund_pending", "refunded"],
  refund_pending: ["refunded"],
  refunded: [],
};

export function allowedNextStatuses(current: OrderStatus): OrderStatus[] {
  return NEXT[current] || [];
}

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return from !== to && (NEXT[from] || []).includes(to);
}

export function allowedNextPaymentStatuses(current: PaymentStatus): PaymentStatus[] {
  return PAYMENT_NEXT[current] || [];
}

export function canTransitionPayment(from: PaymentStatus, to: PaymentStatus): boolean {
  return from !== to && (PAYMENT_NEXT[from] || []).includes(to);
}

/** Cancelling before dispatch returns the stock to inventory. */
export function restocksOnCancel(from: OrderStatus): boolean {
  return from === "placed" || from === "confirmed" || from === "processing";
}

export function isTerminal(status: OrderStatus): boolean {
  return status === "delivered" || status === "cancelled";
}

/** Normalises stored values, including the free-text statuses used before Phase 3. */
export function normalizeOrderStatus(raw: unknown): OrderStatus {
  const v = String(raw || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  if ((ORDER_STATUSES as readonly string[]).includes(v)) return v as OrderStatus;
  if (v === "pending" || v === "new") return "placed";
  if (v === "packed" || v === "packing") return "processing";
  if (v === "in_transit" || v === "dispatched") return "shipped";
  if (v === "canceled") return "cancelled";
  return "processing"; // legacy default ("Processing")
}

export function normalizePaymentStatus(raw: unknown): PaymentStatus {
  const v = String(raw || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  if ((PAYMENT_STATUSES as readonly string[]).includes(v)) return v as PaymentStatus;
  if (v === "completed" || v === "success") return "paid";
  return "pending";
}

/** Position on the forward journey (−1 for cancelled). */
export function stageIndex(status: OrderStatus): number {
  return TRACKING_STAGES.indexOf(status);
}

/** Initial status for a new order: verified online payments are confirmed; COD waits for the store. */
export function initialStatusFor(paymentStatus: PaymentStatus): OrderStatus {
  return paymentStatus === "paid" ? "confirmed" : "placed";
}

/** Customer-visible status updates that are worth an email. */
export function notifiesCustomer(status: OrderStatus): boolean {
  return status === "confirmed" || status === "shipped" || status === "out_for_delivery" || status === "delivered" || status === "cancelled";
}
