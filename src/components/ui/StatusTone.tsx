import React from "react";
import type { OrderStatus, PaymentStatus } from "@/lib/order-lifecycle";

/**
 * One status colour language for the whole product (storefront badges and admin pills),
 * built only from brand tokens: cream/stone = waiting, gold = acknowledged/in hand,
 * charcoal = on the move, green = done, red = stopped. Colour is never the only signal —
 * every pill carries its text label, and a leading dot helps scanning long lists.
 */
export type StatusTone = "neutral" | "acknowledged" | "progress" | "transit" | "success" | "warning" | "danger";

export const TONE_CLASS: Record<StatusTone, { pill: string; dot: string }> = {
  neutral: { pill: "bg-[#E8F4FD] text-[#66584E] border-[#CFE7FA]", dot: "bg-[#A89A8C]" },
  acknowledged: { pill: "bg-[#F0F9FF] text-[#7A5F14] border-[#EADBA8]", dot: "bg-[#38BDF8]" },
  progress: { pill: "bg-[#F6EBCB] text-[#6B5210] border-[#E2C878]", dot: "bg-[#0284C7]" },
  transit: { pill: "bg-[#0F2942] text-[#F4FAFF] border-[#0F2942]", dot: "bg-[#E8D399]" },
  success: { pill: "bg-[#EEF5EF] text-[#2F6B3A] border-[#CFE3D2]", dot: "bg-[#2F6B3A]" },
  warning: { pill: "bg-[#F0F9FF] text-[#7A5F14] border-[#E2C878]", dot: "bg-[#38BDF8]" },
  danger: { pill: "bg-[#E0F2FE] text-[#0369A1] border-[#F2C9CB]", dot: "bg-[#0284C7]" },
};

export const ORDER_STATUS_TONE: Record<OrderStatus, StatusTone> = {
  placed: "neutral",
  confirmed: "acknowledged",
  processing: "progress",
  shipped: "transit",
  out_for_delivery: "transit",
  delivered: "success",
  cancelled: "danger",
};

export const PAYMENT_STATUS_TONE: Record<PaymentStatus, StatusTone> = {
  pending: "neutral",
  paid: "success",
  failed: "danger",
  refund_pending: "warning",
  refunded: "neutral",
};

export function TonePill({
  tone = "neutral",
  children,
  size = "sm",
  className = "",
}: {
  tone?: StatusTone;
  children: React.ReactNode;
  size?: "sm" | "md";
  className?: string;
}) {
  const t = TONE_CLASS[tone];
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border font-semibold ${
        size === "md" ? "px-3 py-1 text-xs" : "px-2.5 py-0.5 text-xs"
      } ${t.pill} ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${t.dot}`} aria-hidden="true" />
      {children}
    </span>
  );
}
