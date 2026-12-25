import React from "react";
import { ExternalLink, Truck } from "lucide-react";
import type { Order } from "@/types";
import { normalizeOrderStatus } from "@/lib/order-lifecycle";
import { safeTrackingUrl, shipmentVisible } from "@/lib/shipment";
import { useT } from "@/lib/i18n/client";

/**
 * Courier, tracking number and "Track shipment" link for the customer's order views
 * (/order/[id] and the account's orders tab). Renders nothing until staff have recorded
 * at least one of them and the order has been shipped — nothing is inferred or invented.
 */
export function ShipmentDetails({
  order,
  className = "",
}: {
  order: Pick<Order, "status" | "courierName" | "trackingNumber" | "trackingUrl">;
  className?: string;
}) {
  const t = useT();
  if (!shipmentVisible(normalizeOrderStatus(order.status))) return null;
  const url = safeTrackingUrl(order.trackingUrl);
  if (!order.courierName && !order.trackingNumber && !url) return null;

  return (
    <div
      className={`rounded-2xl bg-[#F4FAFF] border border-stone-100 p-4 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5 ${className}`}
      data-testid="shipment-details"
    >
      <span className="hidden sm:flex w-10 h-10 shrink-0 rounded-full bg-white border border-stone-200 items-center justify-center text-[#0284C7]">
        <Truck className="w-[18px] h-[18px]" strokeWidth={2.2} aria-hidden="true" />
      </span>
      <dl className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
        {order.courierName && (
          <div className="min-w-0">
            <dt className="text-xs text-stone-500">{t("ord.courier")}</dt>
            <dd className="font-semibold text-[#0F2942] break-words">{order.courierName}</dd>
          </div>
        )}
        {order.trackingNumber && (
          <div className="min-w-0">
            <dt className="text-xs text-stone-500">{t("ord.trackingNo")}</dt>
            <dd className="font-semibold text-[#0F2942] font-mono break-all select-all">{order.trackingNumber}</dd>
          </div>
        )}
      </dl>
      {url && (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[44px] px-5 rounded-full bg-[#0284C7] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0 [@media(hover:hover)]:hover:bg-[#0369A1] transition-colors duration-fast"
        >
          {t("ord.trackShipment")}
          <ExternalLink className="w-4 h-4" aria-hidden="true" />
          <span className="sr-only">{t("ord.newTab")}</span>
        </a>
      )}
    </div>
  );
}
