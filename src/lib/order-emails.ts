import { Order } from "@/types";
import { sendMail } from "./mailer";
import { SITE_CONFIG } from "./site-config";
import { orderAccessToken } from "./session";
import {
  ORDER_STATUS_DESCRIPTION,
  ORDER_STATUS_LABEL,
  OrderStatus,
  PAYMENT_STATUS_LABEL,
  notifiesCustomer,
} from "./order-lifecycle";
import { safeTrackingUrl, shipmentVisible } from "./shipment";

/**
 * Transactional order emails (placed / confirmed / shipped / out for delivery / delivered / cancelled).
 * Uses the store SMTP settings; when SMTP is not configured nothing is sent and nothing fails.
 * Content states only facts from the order — no delivery estimates.
 */

function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function orderPageUrl(orderId: string): string {
  const base = (SITE_CONFIG.url || "").replace(/\/$/, "");
  return `${base}/order/${encodeURIComponent(orderId)}?t=${orderAccessToken(orderId)}`;
}

function rupees(n: number): string {
  return `₹${Number(n || 0).toLocaleString("en-IN")}`;
}

/** Courier / tracking number / tracking link block; empty unless staff recorded them and the parcel has left. */
function shipmentBlock(order: Order, status: OrderStatus): string {
  if (!shipmentVisible(status)) return "";
  const url = safeTrackingUrl(order.trackingUrl);
  if (!order.courierName && !order.trackingNumber && !url) return "";
  const row = (label: string, value: string) =>
    `<tr><td style="padding:3px 12px 3px 0;color:#66584E">${label}</td><td style="padding:3px 0;color:#0F2942;font-weight:bold">${esc(value)}</td></tr>`;
  return `
    <div style="margin:0 0 16px;padding:14px 16px;background:#F4FAFF;border:1px solid #CFE7FA;border-radius:12px;font-size:14px">
      <p style="margin:0 0 6px;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#66584E;font-weight:bold">Shipment</p>
      <table style="border-collapse:collapse;font-size:14px">${order.courierName ? row("Courier", order.courierName) : ""}${order.trackingNumber ? row("Tracking number", order.trackingNumber) : ""}</table>
      ${url ? `<p style="margin:10px 0 0"><a href="${esc(url)}" target="_blank" rel="noopener noreferrer" style="color:#0284C7;font-weight:bold">Track shipment</a></p>` : ""}
    </div>`;
}

export function renderOrderEmail(
  order: Order,
  status: OrderStatus,
  variant?: "tracking_update"
): { subject: string; html: string } {
  const isTracking = variant === "tracking_update";
  const isNew = !isTracking && (status === "placed" || (status === "confirmed" && (order.history?.length || 0) <= 1));
  const subject = isNew
    ? `Order ${order.id} received — ${SITE_CONFIG.name}`
    : isTracking
    ? `Order ${order.id}: tracking details — ${SITE_CONFIG.name}`
    : `Order ${order.id}: ${ORDER_STATUS_LABEL[status]} — ${SITE_CONFIG.name}`;
  const heading = isNew ? "Thank you for your order" : isTracking ? "Tracking details for your order" : ORDER_STATUS_LABEL[status];
  const description = isTracking
    ? "Your order is with the courier. Here are the shipment details."
    : ORDER_STATUS_DESCRIPTION[status];
  const lines = order.items
    .map(
      (i) =>
        `<tr><td style="padding:6px 0;color:#0F2942">${esc(i.name)}${i.weight && i.weight !== "Standard" ? ` · ${esc(i.weight)}` : ""} × ${i.quantity}</td><td style="padding:6px 0;text-align:right;color:#0F2942">${rupees(i.price * i.quantity)}</td></tr>`
    )
    .join("");
  const html = `
<div style="background:#F4FAFF;padding:24px;font-family:Arial,Helvetica,sans-serif">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #CFE7FA;border-radius:16px;padding:28px">
    <p style="margin:0 0 4px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#0284C7;font-weight:bold">${esc(SITE_CONFIG.name)}</p>
    <h1 style="margin:0 0 8px;font-size:22px;color:#0F2942">${esc(heading)}</h1>
    <p style="margin:0 0 16px;color:#66584E;font-size:14px">${esc(description)}</p>
    <p style="margin:0 0 16px;font-size:14px;color:#0F2942">Order <strong>${esc(order.id)}</strong> · ${esc(PAYMENT_STATUS_LABEL[order.paymentStatus])} · ${esc(order.paymentMethod)}</p>${isNew ? "" : shipmentBlock(order, status)}
    <table style="width:100%;border-collapse:collapse;font-size:14px;border-top:1px solid #E8F4FD">${lines}
      <tr><td style="padding:6px 0;color:#66584E">Delivery</td><td style="padding:6px 0;text-align:right;color:#66584E">${rupees(order.deliveryCharge)}</td></tr>
      ${order.discount ? `<tr><td style="padding:6px 0;color:#66584E">Discount</td><td style="padding:6px 0;text-align:right;color:#66584E">−${rupees(order.discount)}</td></tr>` : ""}
      <tr><td style="padding:8px 0;font-weight:bold;color:#0F2942;border-top:1px solid #E8F4FD">Total</td><td style="padding:8px 0;text-align:right;font-weight:bold;color:#0F2942;border-top:1px solid #E8F4FD">${rupees(order.totalAmount)}</td></tr>
    </table>
    <p style="margin:20px 0"><a href="${esc(orderPageUrl(order.id))}" style="background:#0284C7;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:bold;font-size:14px;display:inline-block">View your order</a></p>
    <p style="margin:0;color:#66584E;font-size:12px">Delivering to: ${esc(order.customer.fullName)}, ${esc(order.customer.address)}</p>
  </div>
</div>`;
  return { subject, html };
}

export async function sendOrderStatusEmail(order: Order, status: OrderStatus): Promise<{ sent: boolean; error?: string }> {
  const to = order.customer?.email?.trim();
  if (!to || to === "guest@example.com") return { sent: false, error: "No customer email" };
  const isCreation = (order.history?.length || 0) <= 1;
  if (!isCreation && !notifiesCustomer(status)) return { sent: false };
  const { subject, html } = renderOrderEmail(order, status);
  const res = await sendMail({ to, subject, html });
  return { sent: res.success, error: res.error };
}

/** Order-update email when staff add or change tracking details on an already shipped order. */
export async function sendTrackingUpdateEmail(order: Order): Promise<{ sent: boolean; error?: string }> {
  const to = order.customer?.email?.trim();
  if (!to || to === "guest@example.com") return { sent: false, error: "No customer email" };
  const { subject, html } = renderOrderEmail(order, order.status, "tracking_update");
  const res = await sendMail({ to, subject, html });
  return { sent: res.success, error: res.error };
}
