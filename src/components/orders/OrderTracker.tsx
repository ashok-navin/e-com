"use client";

import React from "react";
import { BadgeCheck, Bike, Check, House, PackageOpen, ShoppingBag, Truck } from "lucide-react";
import { m, useReducedMotion } from "motion/react";
import type { Order, OrderStatusEvent } from "@/types";
import {
  ORDER_STATUS_DESCRIPTION,
  ORDER_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
  TRACKING_STAGES,
  normalizeOrderStatus,
  normalizePaymentStatus,
  stageIndex,
  type OrderStatus,
} from "@/lib/order-lifecycle";
import { TRACKING_ILLUSTRATIONS } from "@/components/illustrations";
import { DURATION, EASE, SPRING } from "@/lib/motion";
import { ORDER_STATUS_TONE, TonePill } from "@/components/ui/StatusTone";
import { useT, useTM } from "@/lib/i18n/client";

/**
 * Order tracking timeline shared by /order/[id] and the account's orders tab.
 *
 * Truth rules (docs/production-audit): a stage is "done" only when the stored status is past it,
 * the time under a stage comes only from a customer-visible history row for that stage (never
 * invented), stages the store skipped show as done without a time, and there are no ETAs.
 * When the status changes between renders (e.g. after Refresh), the connectors fill with a scale
 * animation; the first render shows the current state without animating.
 */

const TIME_FORMAT: Intl.DateTimeFormatOptions = {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
};

function StageIcon({ stage, className }: { stage: string; className?: string }) {
  const Icon = STAGE_ICON[stage] || ShoppingBag;
  return <Icon className={className} strokeWidth={2.2} aria-hidden="true" />;
}

export function formatOrderTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-IN", TIME_FORMAT);
}

/** Earliest customer-visible history time for each stage. */
function stageTimes(history: OrderStatusEvent[] | undefined): Partial<Record<OrderStatus, string>> {
  const out: Partial<Record<OrderStatus, string>> = {};
  for (const ev of history || []) {
    if (!ev || !ev.customerVisible || !ev.at) continue;
    const to = normalizeOrderStatus(ev.toStatus);
    if (!out[to] || ev.at < out[to]!) out[to] = ev.at;
  }
  return out;
}

/** One icon per stage (lucide, 2px stroke) — shown inside the current and upcoming nodes. */
const STAGE_ICON: Record<string, React.ElementType> = {
  placed: ShoppingBag,
  confirmed: BadgeCheck,
  processing: PackageOpen,
  shipped: Truck,
  out_for_delivery: Bike,
  delivered: House,
};

function StageTime({ iso }: { iso?: string }) {
  if (!iso) return null;
  const text = formatOrderTime(iso);
  if (!text) return null;
  return (
    <time dateTime={iso} className="block text-xs text-stone-500 leading-tight mt-0.5 tabular-nums">
      {text}
    </time>
  );
}

export function OrderTracker({
  order,
  showIllustration = true,
  showSummary = true,
  className = "",
}: {
  order: Pick<Order, "status" | "paymentStatus" | "history">;
  showIllustration?: boolean;
  /** Status label + description above the steps (hide when the page already shows them) */
  showSummary?: boolean;
  className?: string;
}) {
  const t = useT();
  const tm = useTM();
  const reduce = useReducedMotion();
  const status = normalizeOrderStatus(order.status);
  const payment = normalizePaymentStatus(order.paymentStatus);
  const times = stageTimes(order.history);

  if (status === "cancelled") {
    const Cancelled = TRACKING_ILLUSTRATIONS.cancelled;
    const refundNote = payment === "refund_pending" || payment === "refunded" ? tm(PAYMENT_STATUS_LABEL[payment]) : null;
    return (
      <div className={`flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left ${className}`}>
        {showIllustration && <Cancelled size="sm" />}
        <div>
          <p className="font-serif text-lg font-bold text-[#0F2942]">{tm(ORDER_STATUS_LABEL.cancelled)}</p>
          <p className="text-xs text-stone-500 mt-0.5">
            {tm(ORDER_STATUS_DESCRIPTION.cancelled)}
            {times.cancelled && (
              <>
                {" "}
                <time dateTime={times.cancelled}>({formatOrderTime(times.cancelled)})</time>
              </>
            )}
          </p>
          {refundNote && (
            <p className="mt-2 inline-block text-xs font-semibold px-2.5 py-1 rounded-full bg-status-warningLight text-status-warning">
              {refundNote}
            </p>
          )}
        </div>
      </div>
    );
  }

  const current = Math.max(0, stageIndex(status));
  const last = TRACKING_STAGES.length - 1;
  const complete = status === "delivered";
  const Illustration = TRACKING_ILLUSTRATIONS[status];
  const transition = (i: number) =>
    reduce ? { duration: 0 } : { duration: DURATION.slow, ease: EASE.standard, delay: i * 0.08 };

  return (
    <div className={`flex flex-col sm:flex-row items-center gap-4 sm:gap-6 ${className}`}>
      {showIllustration && (
        <div className="shrink-0 flex flex-col items-center text-center">
          {/* Keyed by status so the entrance plays again when the order moves on */}
          <Illustration key={status} size="sm" />
        </div>
      )}
      <div className="w-full min-w-0">
        {showSummary && (
          <p className="text-sm font-semibold text-[#0F2942] text-center sm:text-left mb-4">
            {tm(ORDER_STATUS_LABEL[status])}
            <span className="block text-xs font-normal text-stone-500 mt-0.5">{tm(ORDER_STATUS_DESCRIPTION[status])}</span>
          </p>
        )}
        <ol
          className="flex flex-col sm:grid sm:grid-cols-6 w-full"
          aria-label={t("ord.progress", { status: tm(ORDER_STATUS_LABEL[status]) })}
        >
          {TRACKING_STAGES.map((stage, i) => {
            const done = i < current || (complete && i === current);
            const active = i === current && !complete;
            const segmentFilled = i < current; // connector from this stage to the next
            const time = done || active ? times[stage] : undefined;
            return (
              <li
                key={stage}
                aria-current={i === current ? "step" : undefined}
                className="relative flex sm:flex-col items-start sm:items-center gap-3 sm:gap-0 pb-5 sm:pb-0 last:pb-0 sm:text-center"
              >
                {i < last && (
                  <>
                    {/* Vertical connector (phones) */}
                    <span aria-hidden="true" className="sm:hidden absolute left-[15px] top-8 bottom-0 w-0.5 bg-stone-200 overflow-hidden rounded-full">
                      <m.span
                        className="absolute inset-0 bg-[#0284C7] origin-top"
                        initial={false}
                        animate={{ scaleY: segmentFilled ? 1 : 0 }}
                        transition={transition(i)}
                      />
                    </span>
                    {/* Horizontal connector (wider screens): from this dot's centre to the next one's */}
                    <span aria-hidden="true" className="hidden sm:block absolute top-[19px] left-1/2 w-full h-[3px] bg-stone-200 overflow-hidden rounded-full">
                      <m.span
                        className="absolute inset-0 bg-[#0284C7] origin-left"
                        initial={false}
                        animate={{ scaleX: segmentFilled ? 1 : 0 }}
                        transition={transition(i)}
                      />
                    </span>
                  </>
                )}
                <m.span
                  key={`${stage}-${active ? "a" : done ? "d" : "u"}`}
                  initial={active && !reduce ? { scale: 0.7, opacity: 0.4 } : false}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={SPRING.snappy}
                  className={`relative z-10 w-8 h-8 sm:w-10 sm:h-10 shrink-0 rounded-full flex items-center justify-center transition-colors duration-base ${
                    done
                      ? "bg-[#0284C7] text-white shadow-[0_4px_12px_-4px_rgba(184,29,36,0.55)]"
                      : active
                      ? "bg-white text-[#0284C7] border-2 border-[#0284C7] ring-4 ring-[#E0F2FE]"
                      : "bg-white text-stone-300 border-2 border-dashed border-stone-300"
                  } ${complete && i === current ? "ring-4 ring-[#EEF5EF] !bg-[#2F6B3A] shadow-[0_4px_12px_-4px_rgba(47,107,58,0.55)]" : ""}`}
                >
                  {done ? (
                    <Check className="w-4 h-4 sm:w-[18px] sm:h-[18px]" strokeWidth={3} aria-hidden="true" />
                  ) : (
                    <span className={`flex ${active ? `stage-anim-${stage}` : ""}`}>
                      <StageIcon stage={stage} className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
                    </span>
                  )}
                </m.span>
                <span className="min-w-0 pt-1.5 sm:pt-0 sm:px-0.5">
                  <span
                    className={`block text-xs sm:text-xs sm:mt-2 leading-tight ${
                      active ? "font-bold text-[#0284C7]" : done ? "font-semibold text-stone-700" : "font-medium text-stone-400"
                    }`}
                  >
                    {tm(ORDER_STATUS_LABEL[stage])}
                  </span>
                  <StageTime iso={time} />
                  <span className="sr-only">{done ? "(completed)" : active ? "(current)" : "(upcoming)"}</span>
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

/* ───────────── Status badge (lifecycle labels, shared tone palette) ───────────── */

export function OrderStatusBadge({ status, className = "" }: { status: unknown; className?: string }) {
  const tm = useTM();
  const s = normalizeOrderStatus(status);
  return (
    <TonePill tone={ORDER_STATUS_TONE[s]} size="md" className={className}>
      {tm(ORDER_STATUS_LABEL[s])}
    </TonePill>
  );
}

/** "Paid · UPI", "Payment pending · Cash on Delivery" */
export function paymentLine(order: Pick<Order, "paymentStatus" | "paymentMethod">): string {
  const label = PAYMENT_STATUS_LABEL[normalizePaymentStatus(order.paymentStatus)];
  return order.paymentMethod ? `${label} · ${order.paymentMethod}` : label;
}
