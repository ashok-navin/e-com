import React from "react";
import {
  ORDER_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
  normalizeOrderStatus,
  normalizePaymentStatus,
} from "@/lib/order-lifecycle";
import { ORDER_STATUS_TONE, PAYMENT_STATUS_TONE, TonePill, type StatusTone } from "@/components/ui/StatusTone";

/**
 * Admin status pills. They share the storefront's colour language (src/components/ui/StatusTone.tsx)
 * so a status looks the same to staff and customers.
 */
export type PillTone = "neutral" | "info" | "progress" | "success" | "warning" | "danger" | "transit";

const LEGACY_TONE: Record<PillTone, StatusTone> = {
  neutral: "neutral",
  info: "acknowledged",
  progress: "progress",
  transit: "transit",
  success: "success",
  warning: "warning",
  danger: "danger",
};

/** Small status label. Colour is never the only signal: the text always carries the meaning. */
export function StatusPill({ tone = "neutral", children, className = "" }: { tone?: PillTone; children: React.ReactNode; className?: string }) {
  return (
    <TonePill tone={LEGACY_TONE[tone]} className={className}>
      {children}
    </TonePill>
  );
}

export function OrderStatusPill({ status, className }: { status: string; className?: string }) {
  const s = normalizeOrderStatus(status);
  return (
    <TonePill tone={ORDER_STATUS_TONE[s]} className={className}>
      {ORDER_STATUS_LABEL[s]}
    </TonePill>
  );
}

export function PaymentStatusPill({ status, className }: { status: string; className?: string }) {
  const s = normalizePaymentStatus(status);
  return (
    <TonePill tone={PAYMENT_STATUS_TONE[s]} className={className}>
      {PAYMENT_STATUS_LABEL[s]}
    </TonePill>
  );
}
