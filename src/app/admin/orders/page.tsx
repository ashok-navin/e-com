"use client";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  COURIER_NAME_MAX,
  TRACKING_NUMBER_MAX,
  TRACKING_URL_MAX,
  safeTrackingUrl,
  shipmentEditable,
  validateShipmentInput,
  type ShipmentChange,
} from "@/lib/shipment";
import {
  Search,
  Download,
  Loader2,
  RefreshCw,
  ShoppingBag,
  ChevronLeft,
  ChevronRight,
  Archive,
  Printer,
  ArchiveRestore,
  Lock,
  Eye,
  EyeOff,
  Ban,
  ShoppingCart,
  Inbox,
  BadgeCheck,
  PackageOpen,
  Truck,
  CheckCircle2,
  XCircle,
  IndianRupee,
  Wallet,
  ReceiptText,
} from "lucide-react";
import { AdminShell } from "@/components/admin/AdminShell";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { AdminToast, useAdminToast } from "@/components/admin/ui/AdminToast";
import { ConfirmDialog } from "@/components/admin/ui/ConfirmDialog";
import { Drawer } from "@/components/admin/ui/Drawer";
import { PageHeader } from "@/components/admin/ui/PageHeader";
import { StatCard } from "@/components/admin/ui/StatCard";
import { OrderStatusPill, PaymentStatusPill, StatusPill } from "@/components/admin/ui/StatusPill";
import { Skeleton, StatusRow } from "@/components/ui/Feedback";
import {
  ORDER_STATUSES,
  ORDER_STATUS_LABEL,
  PAYMENT_STATUSES,
  PAYMENT_STATUS_LABEL,
  allowedNextPaymentStatuses,
  allowedNextStatuses,
  normalizeOrderStatus,
  normalizePaymentStatus,
  restocksOnCancel,
  type OrderStatus,
  type PaymentStatus,
} from "@/lib/order-lifecycle";
import type { Order } from "@/types";

interface OrderStats {
  total: number;
  placed: number;
  confirmed: number;
  processing: number;
  shipped: number;
  delivered: number;
  cancelled: number;
  orderValue: number;
  paidRevenue: number;
}

const PAGE_SIZE = 20;
const inr = (n: number) => `₹${Math.round(n || 0).toLocaleString("en-IN")}`;
const isCod = (o: Order) => (o.paymentMethod || "").toLowerCase().includes("cash");

/** Clear wording for each payment action (never implies money moved unless staff record it). */
function paymentActionLabel(order: Order, to: PaymentStatus): string {
  const from = normalizePaymentStatus(order.paymentStatus);
  if (to === "paid") return from === "pending" && isCod(order) ? "Record cash received" : "Mark as paid";
  if (to === "failed") return "Mark payment failed";
  if (to === "refund_pending") return "Mark refund pending";
  if (to === "refunded") return "Record refund completed";
  return PAYMENT_STATUS_LABEL[to];
}

const STATUS_ACTION_LABEL: Partial<Record<OrderStatus, string>> = {
  confirmed: "Confirm order",
  processing: "Start packing",
  shipped: "Mark shipped",
  out_for_delivery: "Mark out for delivery",
  delivered: "Mark delivered",
};

function csvCell(v: unknown): string {
  const s = v === undefined || v === null ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function formatWhen(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
}

async function readJson(res: Response): Promise<any> {
  try {
    return await res.json();
  } catch {
    return {};
  }
}

export default function AdminOrdersPage() {
  const { can } = useAdminAuth();
  const canManage = can("orders.manage");
  const { toast, showToast, dismissToast } = useAdminToast();

  const [orders, setOrders] = useState<Order[]>([]);
  const [stats, setStats] = useState<OrderStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | OrderStatus>("all");
  const [paymentFilter, setPaymentFilter] = useState<"all" | PaymentStatus>("all");

  // Dashboard links open this page pre-filtered: /admin/orders?status=placed and ?payment=pending
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const st = q.get("status");
    const pay = q.get("payment");
    if (st && (ORDER_STATUSES as readonly string[]).includes(st)) setStatusFilter(st as OrderStatus);
    if (pay && (PAYMENT_STATUSES as readonly string[]).includes(pay)) setPaymentFilter(pay as PaymentStatus);
  }, []);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [page, setPage] = useState(1);

  // Detail drawer
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Order | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [note, setNote] = useState("");
  const [noteVisible, setNoteVisible] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const [cancelOpen, setCancelOpen] = useState(false);
  // Shipment tracking inputs (never pre-filled with anything but what is stored on the order)
  const [courierName, setCourierName] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [trackingUrl, setTrackingUrl] = useState("");

  const storedCourier = detail?.courierName || "";
  const storedTracking = detail?.trackingNumber || "";
  const storedTrackingUrl = detail?.trackingUrl || "";
  const detailId = detail?.id;
  useEffect(() => {
    setCourierName(storedCourier);
    setTrackingNumber(storedTracking);
    setTrackingUrl(storedTrackingUrl);
  }, [detailId, storedCourier, storedTracking, storedTrackingUrl]);

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const res = await fetch(`/api/orders${includeArchived ? "?archived=1" : ""}`, { cache: "no-store" });
      const data = await readJson(res);
      if (!res.ok || !data.success || !Array.isArray(data.orders)) {
        throw new Error(data.error || `Could not load orders (HTTP ${res.status}).`);
      }
      setOrders(data.orders);
      setStats(data.stats || null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load orders.");
    } finally {
      setLoading(false);
    }
  }, [includeArchived]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const loadDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    setDetailError("");
    try {
      const res = await fetch(`/api/orders?id=${encodeURIComponent(id)}`, { cache: "no-store" });
      const data = await readJson(res);
      if (!res.ok || !data.success || !data.order) throw new Error(data.error || "Could not load this order.");
      setDetail(data.order);
      // Keep the list row in step with the authoritative record
      setOrders((prev) =>
          prev.map((o) =>
            o.id === id
              ? {
                  ...o,
                  ...data.order,
                  // A cleared field is absent from the response, so set these explicitly
                  courierName: data.order.courierName,
                  trackingNumber: data.order.trackingNumber,
                  trackingUrl: data.order.trackingUrl,
                  history: undefined,
                }
              : o
          )
        );
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : "Could not load this order.");
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const openOrder = (o: Order) => {
    setSelectedId(o.id);
    setDetail(o);
    setNote("");
    setNoteVisible(true);
    setActionError("");
    loadDetail(o.id);
  };

  // Deep link: /admin/orders?id=<order> (used by inventory history and emails) opens that order directly
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("id");
    if (!id) return;
    setSelectedId(id);
    setNote("");
    setNoteVisible(true);
    setActionError("");
    loadDetail(id);
  }, [loadDetail]);

  const closeOrder = () => {
    setSelectedId(null);
    setDetail(null);
    setCancelOpen(false);
  };

  /** Sends a lifecycle change; optimistic for the list row, then reconciled with the server's order. */
  const applyChange = async (
    key: string,
    body: {
      status?: OrderStatus;
      paymentStatus?: PaymentStatus;
      archived?: boolean;
      note?: string;
      customerVisible?: boolean;
      shipment?: ShipmentChange;
    },
    successMessage: string
  ): Promise<boolean> => {
    if (!detail) return false;
    const id = detail.id;
    const snapshot = orders;
    setBusy(key);
    setActionError("");
    if (body.status || body.paymentStatus) {
      setOrders((prev) =>
        prev.map((o) =>
          o.id === id ? { ...o, status: body.status || o.status, paymentStatus: body.paymentStatus || o.paymentStatus } : o
        )
      );
    }
    try {
      const res = await fetch("/api/orders", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...body }),
      });
      const data = await readJson(res);
      if (!res.ok || !data.success) {
        setOrders(snapshot);
        const msg = data.error || `The update failed (HTTP ${res.status}).`;
        setActionError(msg);
        showToast(msg, "error");
        // The order may have moved on elsewhere (409): show its current state
        loadDetail(id);
        return false;
      }
      if (data.order) {
        setOrders((prev) =>
          prev.map((o) =>
            o.id === id
              ? {
                  ...o,
                  ...data.order,
                  // A cleared field is absent from the response, so set these explicitly
                  courierName: data.order.courierName,
                  trackingNumber: data.order.trackingNumber,
                  trackingUrl: data.order.trackingUrl,
                  history: undefined,
                }
              : o
          )
        );
      }
      setNote("");
      showToast(successMessage);
      await loadDetail(id);
      // Stats come from the server
      fetch(`/api/orders${includeArchived ? "?archived=1" : ""}`, { cache: "no-store" })
        .then(readJson)
        .then((d) => d?.stats && setStats(d.stats))
        .catch(() => {});
      return true;
    } catch {
      setOrders(snapshot);
      const msg = "Network error: the order was not updated.";
      setActionError(msg);
      showToast(msg, "error");
      return false;
    } finally {
      setBusy(null);
    }
  };

  const noteFields = () => (note.trim() ? { note: note.trim(), customerVisible: noteVisible } : { customerVisible: noteVisible });

  /** Validates the shipment inputs with the same rules as the server; shows the problem and returns null if invalid. */
  const shipmentFields = (): ShipmentChange | null => {
    const parsed = validateShipmentInput({ courierName, trackingNumber, trackingUrl });
    if (!parsed.ok) {
      setActionError(parsed.error);
      showToast(parsed.error, "error");
      return null;
    }
    return parsed.shipment;
  };

  const changeStatus = async (to: OrderStatus) => {
    let shipment: ShipmentChange | undefined;
    if (to === "shipped") {
      const fields = shipmentFields();
      if (!fields) return false;
      shipment = fields;
    }
    return applyChange(
      `status:${to}`,
      { status: to, ...noteFields(), ...(shipment ? { shipment } : {}) },
      `Order ${detail?.id} is now “${ORDER_STATUS_LABEL[to]}”.`
    );
  };

  const saveShipment = async () => {
    const shipment = shipmentFields();
    if (!shipment) return false;
    return applyChange("shipment", { shipment }, "Shipment details saved.");
  };

  const changePayment = (to: PaymentStatus) =>
    applyChange(`pay:${to}`, { paymentStatus: to, ...noteFields() }, `Payment recorded as “${PAYMENT_STATUS_LABEL[to]}”.`);

  const addNoteOnly = () =>
    applyChange("note", { note: note.trim(), customerVisible: noteVisible }, noteVisible ? "Note added (visible to the customer)." : "Internal note added.");

  const confirmCancel = async () => {
    const ok = await applyChange("status:cancelled", { status: "cancelled", ...noteFields() }, `Order ${detail?.id} cancelled.`);
    if (ok) setCancelOpen(false);
  };

  const toggleArchive = (archived: boolean) =>
    applyChange(archived ? "archive" : "restore", { archived }, archived ? "Order archived (kept for records)." : "Order restored.").then(
      (ok) => {
        if (ok && archived && !includeArchived) {
          setOrders((prev) => prev.filter((o) => o.id !== detail?.id));
        }
      }
    );

  /* ── Filtering ── */
  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== "all" && normalizeOrderStatus(o.status) !== statusFilter) return false;
      if (paymentFilter !== "all" && normalizePaymentStatus(o.paymentStatus) !== paymentFilter) return false;
      if (!s) return true;
      return [o.id, o.customer?.fullName, o.customer?.email, o.customer?.phone].some((v) => (v || "").toLowerCase().includes(s));
    });
  }, [orders, search, statusFilter, paymentFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageRows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const exportCsv = () => {
    if (filtered.length === 0) {
      showToast("There are no orders in the current view to export.", "warning");
      return;
    }
    const header = [
      "Order no.", "Date", "Customer", "Email", "Phone", "Address", "City", "State", "PIN code", "Items", "Subtotal", "Delivery", "Discount", "Total",
      "Payment method", "Payment status", "Order status", "Coupon", "Payment reference", "Archived",
    ];
    const rows = filtered.map((o) => [
      o.id,
      o.date,
      o.customer?.fullName,
      o.customer?.email,
      o.customer?.phone,
      (o.customer?.address || "").replace(/\s*\n\s*/g, ", "),
      o.customer?.shipping?.city || "",
      o.customer?.shipping?.state || "",
      o.customer?.shipping?.pincode || "",
      o.items?.reduce((n, it) => n + (it.quantity || 0), 0) ?? 0,
      o.subtotal,
      o.deliveryCharge,
      o.discount,
      o.totalAmount,
      o.paymentMethod,
      PAYMENT_STATUS_LABEL[normalizePaymentStatus(o.paymentStatus)],
      ORDER_STATUS_LABEL[normalizeOrderStatus(o.status)],
      o.couponCode || "",
      o.razorpayPaymentId || "",
      o.archivedAt ? "Yes" : "No",
    ]);
    const csv = "﻿" + [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `buddy-craftwork-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(`Exported ${filtered.length} order${filtered.length === 1 ? "" : "s"}.`);
  };

  /** Pipeline cards double as quick filters (click again to clear). */
  const pipeline: { key: OrderStatus; label: string; value: number | null; hint: string; accent: "neutral" | "gold" | "charcoal" | "green" | "red"; icon: React.ElementType }[] = [
    { key: "placed", label: "To confirm", value: stats ? stats.placed : null, hint: "Placed, awaiting the store", accent: "neutral", icon: Inbox },
    { key: "confirmed", label: "Confirmed", value: stats ? stats.confirmed : null, hint: "Ready to pack", accent: "gold", icon: BadgeCheck },
    { key: "processing", label: "Packing", value: stats ? stats.processing : null, hint: "Being packed", accent: "gold", icon: PackageOpen },
    { key: "shipped", label: "On the way", value: stats ? stats.shipped : null, hint: "Shipped or out for delivery", accent: "charcoal", icon: Truck },
    { key: "delivered", label: "Delivered", value: stats ? stats.delivered : null, hint: "Completed", accent: "green", icon: CheckCircle2 },
    { key: "cancelled", label: "Cancelled", value: stats ? stats.cancelled : null, hint: "Stock returned to inventory", accent: "red", icon: XCircle },
  ];
  const togglePipeline = (key: OrderStatus) => {
    setStatusFilter((cur) => (cur === key ? "all" : key));
    setPage(1);
  };

  const d = detail;
  const dStatus = d ? normalizeOrderStatus(d.status) : null;
  const dPay = d ? normalizePaymentStatus(d.paymentStatus) : null;
  const nextStatuses = dStatus ? allowedNextStatuses(dStatus).filter((s) => s !== "cancelled") : [];
  const canCancel = !!dStatus && allowedNextStatuses(dStatus).includes("cancelled");
  const nextPayments = dPay ? allowedNextPaymentStatuses(dPay) : [];
  const actionsLocked = !!d?.archivedAt;
  const canShipNext = nextStatuses.includes("shipped");
  const canEditShipment = !!dStatus && shipmentEditable(dStatus);
  const shipmentDirty =
    courierName.trim() !== storedCourier || trackingNumber.trim() !== storedTracking || trackingUrl.trim() !== storedTrackingUrl;
  const storedTrackingLink = safeTrackingUrl(d?.trackingUrl);
  const hasShipment = !!d && (!!d.courierName || !!d.trackingNumber || !!d.trackingUrl);

  return (
    <AdminShell title="Orders">
      <AdminToast toast={toast} onDismiss={dismissToast} />

      <div className="mb-6">
        <PageHeader
          icon={ShoppingCart}
          eyebrow="Sales"
          title="Orders"
          description="Move orders through their lifecycle, record payments and keep notes."
          actions={
            <>
              <button
                type="button"
                onClick={fetchOrders}
                aria-label="Refresh orders"
                className="w-11 h-11 flex items-center justify-center rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-stone-600 transition-colors duration-fast"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin motion-status text-[#0284C7]" : ""}`} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={exportCsv}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#0F2942] hover:bg-black text-white text-sm font-semibold transition-colors duration-fast active:scale-[0.98]"
              >
                <Download className="w-4 h-4" aria-hidden="true" /> Export CSV
              </button>
            </>
          }
        />
      </div>

      {!canManage && (
        <StatusRow tone="info" className="mb-4" title="Read-only access">
          Your role can view orders but not change them.
        </StatusRow>
      )}

      {/* Money + totals (from the server) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
        <StatCard
          label="Order value (excl. cancelled)"
          value={stats ? stats.orderValue : null}
          money
          emphasis
          accent="red"
          icon={IndianRupee}
          loading={loading && !stats}
          hint="Includes cash-on-delivery orders not yet paid"
        />
        <StatCard
          label="Payments received"
          value={stats ? stats.paidRevenue : null}
          money
          emphasis
          accent="green"
          icon={Wallet}
          loading={loading && !stats}
          hint="Orders recorded as paid"
        />
        <StatCard
          label="Orders"
          value={stats ? stats.total : null}
          emphasis
          accent="charcoal"
          icon={ReceiptText}
          loading={loading && !stats}
          hint="Excluding archived"
        />
      </div>

      {/* Pipeline — each card filters the list */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3 mb-6" role="group" aria-label="Orders by status (select to filter)">
        {pipeline.map((p) => (
          <StatCard
            key={p.key}
            label={p.label}
            value={p.value}
            hint={p.hint}
            accent={p.accent}
            icon={p.icon}
            loading={loading && !stats}
            active={statusFilter === p.key}
            onClick={() => togglePipeline(p.key)}
          />
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row lg:items-end gap-3 mb-4">
        <div className="flex-1 max-w-sm">
          <label htmlFor="order-search" className="block text-xs font-semibold text-stone-600 mb-1">
            Search
          </label>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#736C66]" aria-hidden="true" />
            <input
              id="order-search"
              type="search"
              placeholder="Order no., name, email or phone"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full min-h-[44px] pl-9 pr-3 text-sm rounded-xl border border-stone-200 bg-white focus:outline-none focus:border-[#0284C7]"
            />
          </div>
        </div>
        <div>
          <label htmlFor="order-status" className="block text-xs font-semibold text-stone-600 mb-1">
            Order status
          </label>
          <select
            id="order-status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as "all" | OrderStatus);
              setPage(1);
            }}
            className="min-h-[44px] px-3 text-sm rounded-xl border border-stone-200 bg-white text-stone-700"
          >
            <option value="all">All statuses</option>
            {ORDER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {ORDER_STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="order-payment" className="block text-xs font-semibold text-stone-600 mb-1">
            Payment
          </label>
          <select
            id="order-payment"
            value={paymentFilter}
            onChange={(e) => {
              setPaymentFilter(e.target.value as "all" | PaymentStatus);
              setPage(1);
            }}
            className="min-h-[44px] px-3 text-sm rounded-xl border border-stone-200 bg-white text-stone-700"
          >
            <option value="all">All payment states</option>
            {PAYMENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {PAYMENT_STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
        <label className="inline-flex items-center gap-2 min-h-[44px] text-sm text-stone-700 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={includeArchived}
            onChange={(e) => {
              setIncludeArchived(e.target.checked);
              setPage(1);
            }}
            className="w-4 h-4 accent-[#0284C7]"
          />
          Include archived
        </label>
      </div>

      {loadError && (
        <StatusRow
          tone="error"
          className="mb-4"
          title="Orders couldn't load"
          action={
            <button type="button" onClick={fetchOrders} className="min-h-[36px] px-3 rounded-lg bg-white border border-stone-300 text-xs font-semibold">
              Retry
            </button>
          }
        >
          {loadError}
        </StatusRow>
      )}

      <div className="bg-white rounded-2xl border border-stone-100 shadow-xs overflow-hidden">
        {loading && orders.length === 0 ? (
          <div className="p-6 space-y-3" aria-hidden="true">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-stone-500">
            <ShoppingBag className="w-10 h-10 text-stone-300 mx-auto mb-2" aria-hidden="true" />
            <p className="font-semibold text-stone-700">{orders.length === 0 ? "No orders yet" : "No orders match these filters"}</p>
            <p className="text-xs text-[#736C66] mt-1">
              {orders.length === 0
                ? "Orders placed on the storefront appear here."
                : "Change the filters or search to see more orders."}
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Card View */}
            <div className="md:hidden divide-y divide-stone-100">
              {pageRows.map((o) => {
                const itemCount = o.items?.reduce((n, it) => n + (it.quantity || 0), 0) ?? 0;
                return (
                  <div key={o.id} className={`p-4 space-y-3 ${o.archivedAt ? "opacity-75" : ""}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono font-bold text-sm text-[#0284C7]">{o.id}</p>
                        <p className="text-xs text-stone-500 mt-0.5">{o.date}</p>
                      </div>
                      <OrderStatusPill status={o.status} />
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#0F2942] truncate">{o.customer?.fullName}</p>
                        <p className="text-[#736C66] truncate">{o.customer?.phone || o.customer?.email}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-bold text-sm text-[#0F2942] tabular-nums">{inr(o.totalAmount)}</p>
                        <p className="text-stone-500">{itemCount} item{itemCount === 1 ? "" : "s"}</p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-stone-600">{o.paymentMethod}</span>
                        <PaymentStatusPill status={o.paymentStatus} />
                      </div>
                      <button
                        type="button"
                        onClick={() => openOrder(o)}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#0284C7] text-white text-xs font-semibold shadow-2xs"
                      >
                        Manage Order
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
              <caption className="sr-only">Orders</caption>
              <thead>
                <tr className="border-b border-stone-100 bg-stone-50 text-left text-[11px] uppercase tracking-wider text-stone-500">
                  <th scope="col" className="px-4 py-3 font-semibold">Order no.</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Date</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Customer</th>
                  <th scope="col" className="px-4 py-3 font-semibold text-center">Items</th>
                  <th scope="col" className="px-4 py-3 font-semibold text-right">Total</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Payment</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-50">
                {pageRows.map((o) => (
                  <tr key={o.id} className={`hover:bg-stone-50/60 ${o.archivedAt ? "opacity-70" : ""}`}>
                    <td className="px-4 py-2">
                      <button
                        type="button"
                        onClick={() => openOrder(o)}
                        className="min-h-[44px] font-mono font-bold text-[#0284C7] hover:underline text-left"
                        aria-label={`Open order ${o.id}`}
                      >
                        {o.id}
                      </button>
                      {o.archivedAt && (
                        <StatusPill tone="neutral" className="ml-2">
                          <Archive className="w-3 h-3" aria-hidden="true" /> Archived
                        </StatusPill>
                      )}
                    </td>
                    <td className="px-4 py-2 text-stone-500 text-xs whitespace-nowrap">{o.date}</td>
                    <td className="px-4 py-2">
                      <p className="font-semibold text-[#0F2942]">{o.customer?.fullName}</p>
                      <p className="text-xs text-[#736C66]">{o.customer?.phone || o.customer?.email}</p>
                    </td>
                    <td className="px-4 py-2 text-center tabular-nums">{o.items?.reduce((n, it) => n + (it.quantity || 0), 0) ?? 0}</td>
                    <td className="px-4 py-2 text-right font-bold text-[#0F2942] whitespace-nowrap tabular-nums">{inr(o.totalAmount)}</td>
                    <td className="px-4 py-2">
                      <p className="text-xs text-stone-600 mb-1">{o.paymentMethod}</p>
                      <PaymentStatusPill status={o.paymentStatus} />
                    </td>
                    <td className="px-4 py-2">
                      <OrderStatusPill status={o.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </>
        )}

        {filtered.length > 0 && (
          <div className="px-4 py-3 border-t border-stone-100 flex items-center justify-between gap-3 text-xs text-stone-500">
            <span>
              Showing {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filtered.length)} of {filtered.length}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPage(currentPage - 1)}
                disabled={currentPage <= 1}
                aria-label="Previous page"
                className="w-10 h-10 flex items-center justify-center rounded-lg border border-stone-200 hover:bg-stone-50 disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <span className="px-2 tabular-nums">
                Page {currentPage} of {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage(currentPage + 1)}
                disabled={currentPage >= totalPages}
                aria-label="Next page"
                className="w-10 h-10 flex items-center justify-center rounded-lg border border-stone-200 hover:bg-stone-50 disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── Order detail drawer ── */}
      <Drawer
        open={!!selectedId}
        onClose={closeOrder}
        title={d ? `Order ${d.id}` : "Order"}
        subtitle={d ? `Placed ${d.date}` : undefined}
        footer={
          d && canManage ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <a
                href={`/admin/orders/${encodeURIComponent(d.id)}/packing-slip`}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="print-packing-slip"
                className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-stone-300 bg-white text-sm font-semibold text-stone-700 hover:bg-stone-50"
              >
                <Printer className="w-4 h-4" aria-hidden="true" />
                Print packing slip
              </a>
              {d.archivedAt ? (
                <button
                  type="button"
                  onClick={() => toggleArchive(false)}
                  disabled={!!busy}
                  className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-stone-300 bg-white text-sm font-semibold disabled:opacity-50"
                >
                  {busy === "restore" ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <ArchiveRestore className="w-4 h-4" aria-hidden="true" />}
                  Restore order
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => toggleArchive(true)}
                  disabled={!!busy}
                  className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-stone-300 bg-white text-sm font-semibold text-stone-700 disabled:opacity-50"
                >
                  {busy === "archive" ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Archive className="w-4 h-4" aria-hidden="true" />}
                  Archive
                </button>
              )}
              <p className="text-[11px] text-[#736C66]">Orders are never deleted; archiving hides them from the list.</p>
            </div>
          ) : undefined
        }
      >
        {d && (
          <div className="space-y-4 text-sm">
            {detailError && (
              <StatusRow tone="error" title="Couldn't refresh this order">
                {detailError}
              </StatusRow>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <OrderStatusPill status={d.status} />
              <PaymentStatusPill status={d.paymentStatus} />
              {d.archivedAt && <StatusPill tone="neutral">Archived {formatWhen(d.archivedAt)}</StatusPill>}
              {detailLoading && <Loader2 className="w-4 h-4 animate-spin text-[#736C66]" aria-label="Refreshing" />}
            </div>

            {/* Actions */}
            {canManage ? (
              <section className="bg-white rounded-2xl border border-stone-200 p-4 space-y-4" aria-labelledby="order-actions-h">
                <h3 id="order-actions-h" className="text-xs font-bold uppercase tracking-wider text-stone-500">
                  Update order
                </h3>
                {actionsLocked && <p className="text-xs text-stone-500">Restore this order to change it.</p>}
                {actionError && (
                  <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                    {actionError}
                  </p>
                )}

                <div>
                  <label htmlFor="order-note" className="block text-xs font-semibold text-stone-600 mb-1">
                    Note (optional)
                  </label>
                  <textarea
                    id="order-note"
                    rows={2}
                    maxLength={1000}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    disabled={actionsLocked}
                    placeholder="e.g. a reason, or a message for the customer"
                    className="w-full px-3 py-2 text-sm rounded-xl border border-stone-200 bg-stone-50 focus:bg-white focus:outline-none focus:border-[#0284C7]"
                  />
                  <label className="mt-1 inline-flex items-start gap-2 min-h-[36px] text-xs text-stone-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={noteVisible}
                      onChange={(e) => setNoteVisible(e.target.checked)}
                      disabled={actionsLocked}
                      className="w-4 h-4 mt-0.5 accent-[#0284C7]"
                    />
                    <span>
                      <span className="font-semibold">Visible to customer</span> — this update and its note appear on the
                      customer&apos;s tracking page. Untick for an internal-only entry.
                    </span>
                  </label>
                </div>

                {(canShipNext || canEditShipment) && (
                  <fieldset className="rounded-xl border border-stone-200 p-3 space-y-3" disabled={actionsLocked}>
                    <legend className="px-1 text-xs font-semibold text-stone-600">Shipment tracking (optional)</legend>
                    <p className="text-[11px] text-stone-500 -mt-1">
                      {canEditShipment
                        ? "Shown to the customer on their order page."
                        : "Saved when you press “Mark shipped”, then shown to the customer on their order page and in the shipped email."}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="ship-courier" className="block text-xs font-semibold text-stone-600 mb-1">
                          Courier name
                        </label>
                        <input
                          id="ship-courier"
                          type="text"
                          autoComplete="off"
                          maxLength={COURIER_NAME_MAX}
                          value={courierName}
                          onChange={(e) => setCourierName(e.target.value)}
                          className="w-full min-h-[44px] px-3 text-sm rounded-xl border border-stone-200 bg-stone-50 focus:bg-white focus:outline-none focus:border-[#0284C7]"
                        />
                      </div>
                      <div>
                        <label htmlFor="ship-awb" className="block text-xs font-semibold text-stone-600 mb-1">
                          Tracking number (AWB)
                        </label>
                        <input
                          id="ship-awb"
                          type="text"
                          autoComplete="off"
                          maxLength={TRACKING_NUMBER_MAX}
                          value={trackingNumber}
                          onChange={(e) => setTrackingNumber(e.target.value)}
                          className="w-full min-h-[44px] px-3 text-sm font-mono rounded-xl border border-stone-200 bg-stone-50 focus:bg-white focus:outline-none focus:border-[#0284C7]"
                        />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="ship-url" className="block text-xs font-semibold text-stone-600 mb-1">
                        Tracking link (optional)
                      </label>
                      <input
                        id="ship-url"
                        type="url"
                        inputMode="url"
                        autoComplete="off"
                        maxLength={TRACKING_URL_MAX}
                        value={trackingUrl}
                        onChange={(e) => setTrackingUrl(e.target.value)}
                        aria-describedby="ship-url-hint"
                        className="w-full min-h-[44px] px-3 text-sm rounded-xl border border-stone-200 bg-stone-50 focus:bg-white focus:outline-none focus:border-[#0284C7]"
                      />
                      <p id="ship-url-hint" className="text-[11px] text-[#736C66] mt-1">
                        Full web address starting with http:// or https://
                      </p>
                    </div>
                    {canEditShipment && (
                      <button
                        type="button"
                        onClick={saveShipment}
                        disabled={!!busy || actionsLocked || !shipmentDirty}
                        className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-stone-300 bg-white text-sm font-semibold text-[#0F2942] hover:bg-stone-50 disabled:opacity-50"
                      >
                        {busy === "shipment" && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                        Save shipment details
                      </button>
                    )}
                  </fieldset>
                )}

                <div>
                  <p className="text-xs font-semibold text-stone-600 mb-1.5">Order status</p>
                  {nextStatuses.length === 0 && !canCancel ? (
                    <p className="text-xs text-stone-500">No further status changes are possible.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {nextStatuses.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => changeStatus(s)}
                          disabled={!!busy || actionsLocked}
                          className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#0F2942] text-white text-sm font-semibold hover:bg-black disabled:opacity-50"
                        >
                          {busy === `status:${s}` && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                          {STATUS_ACTION_LABEL[s] || ORDER_STATUS_LABEL[s]}
                        </button>
                      ))}
                      {canCancel && (
                        <button
                          type="button"
                          onClick={() => {
                            setActionError("");
                            setCancelOpen(true);
                          }}
                          disabled={!!busy || actionsLocked}
                          className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-red-300 text-red-700 bg-white text-sm font-semibold hover:bg-red-50 disabled:opacity-50"
                        >
                          <Ban className="w-4 h-4" aria-hidden="true" /> Cancel order
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <p className="text-xs font-semibold text-stone-600 mb-1.5">Payment</p>
                  {nextPayments.length === 0 ? (
                    <p className="text-xs text-stone-500">No payment changes are possible.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {nextPayments.map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => changePayment(p)}
                          disabled={!!busy || actionsLocked}
                          className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-stone-300 bg-white text-sm font-semibold text-[#0F2942] hover:bg-stone-50 disabled:opacity-50"
                        >
                          {busy === `pay:${p}` && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                          {paymentActionLabel(d, p)}
                        </button>
                      ))}
                    </div>
                  )}
                  {dPay === "pending" && isCod(d) && (
                    <p className="text-[11px] text-[#736C66] mt-1.5">
                      Delivering a cash-on-delivery order does not mark it paid — record the cash when it is received.
                    </p>
                  )}
                </div>

                <div>
                  <button
                    type="button"
                    onClick={addNoteOnly}
                    disabled={!!busy || actionsLocked || !note.trim()}
                    className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-stone-300 bg-white text-sm font-semibold disabled:opacity-50"
                  >
                    {busy === "note" && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                    Add note only
                  </button>
                </div>
              </section>
            ) : (
              <p className="flex items-center gap-2 text-xs text-stone-500 bg-white border border-stone-200 rounded-xl px-3 py-2">
                <Lock className="w-3.5 h-3.5" aria-hidden="true" /> Read-only: your role cannot change orders.
              </p>
            )}

            {/* Items & totals */}
            <section className="bg-white rounded-2xl border border-stone-200 p-4" aria-labelledby="order-items-h">
              <h3 id="order-items-h" className="text-xs font-bold uppercase tracking-wider text-stone-500 mb-2">
                Items
              </h3>
              <ul className="divide-y divide-stone-100">
                {d.items?.map((it, i) => (
                  <li key={`${it.id}-${i}`} className="py-2 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#0F2942]">{it.name}</p>
                      <p className="text-xs text-stone-500">
                        {it.weight ? `${it.weight} · ` : ""}
                        {it.quantity} × {inr(it.price)}
                      </p>
                    </div>
                    <span className="font-semibold tabular-nums whitespace-nowrap">{inr(it.price * it.quantity)}</span>
                  </li>
                ))}
              </ul>
              <dl className="mt-2 pt-2 border-t border-stone-100 space-y-1 text-sm">
                <div className="flex justify-between">
                  <dt className="text-stone-500">Subtotal</dt>
                  <dd className="tabular-nums">{inr(d.subtotal)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-stone-500">Delivery</dt>
                  <dd className="tabular-nums">{d.deliveryCharge ? inr(d.deliveryCharge) : "Free"}</dd>
                </div>
                {d.discount > 0 && (
                  <div className="flex justify-between">
                    <dt className="text-stone-500">Discount{d.couponCode ? ` (${d.couponCode})` : ""}</dt>
                    <dd className="tabular-nums">−{inr(d.discount)}</dd>
                  </div>
                )}
                <div className="flex justify-between font-bold text-[#0F2942] pt-1">
                  <dt>Total</dt>
                  <dd className="tabular-nums">{inr(d.totalAmount)}</dd>
                </div>
              </dl>
            </section>

            {/* Customer & payment */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <section className="bg-white rounded-2xl border border-stone-200 p-4" aria-labelledby="order-customer-h">
                <h3 id="order-customer-h" className="text-xs font-bold uppercase tracking-wider text-stone-500 mb-2">
                  Customer &amp; delivery
                </h3>
                <p className="font-semibold text-[#0F2942]">{d.customer?.fullName}</p>
                {d.customer?.email && (
                  <a href={`mailto:${d.customer.email}`} className="block text-xs text-[#0284C7] hover:underline break-all py-1">
                    {d.customer.email}
                  </a>
                )}
                {d.customer?.phone && (
                  <a href={`tel:${d.customer.phone}`} className="block text-xs text-[#0284C7] hover:underline py-1">
                    {d.customer.phone}
                  </a>
                )}
                {d.customer?.shipping ? (
                  <address data-testid="order-shipping" className="not-italic text-xs text-stone-600 mt-1 space-y-0.5">
                    <p>{d.customer.shipping.line1}</p>
                    {d.customer.shipping.landmark && (
                      <p>
                        <span className="text-stone-500">Landmark:</span> {d.customer.shipping.landmark}
                      </p>
                    )}
                    <p>
                      {d.customer.shipping.city}, {d.customer.shipping.state}
                    </p>
                    <p className="pt-1">
                      <span className="text-stone-500">PIN code</span>{" "}
                      <span data-testid="order-pincode" className="inline-block font-mono text-sm font-bold text-[#0F2942] bg-stone-100 px-2 py-0.5 rounded-md tracking-wider">
                        {d.customer.shipping.pincode}
                      </span>
                    </p>
                  </address>
                ) : (
                  // Orders placed before the structured checkout have only this text
                  <p className="text-xs text-stone-600 whitespace-pre-line mt-1">{d.customer?.address}</p>
                )}
                {d.notes && (
                  <p className="text-xs text-stone-600 mt-2">
                    <span className="font-semibold">Customer note:</span> {d.notes}
                  </p>
                )}
                {d.isGift && (
                  <div data-testid="admin-order-gift" className="mt-2 rounded-xl border border-[#38BDF8]/40 bg-amber-50/60 p-3 text-xs text-stone-800">
                    <p className="font-semibold">Gift order</p>
                    {d.giftMessage ? (
                      <p className="mt-1 whitespace-pre-line break-words">{d.giftMessage}</p>
                    ) : (
                      <p className="mt-1 text-stone-600">No gift message.</p>
                    )}
                  </div>
                )}
              </section>
              <section className="bg-white rounded-2xl border border-stone-200 p-4" aria-labelledby="order-payment-h">
                <h3 id="order-payment-h" className="text-xs font-bold uppercase tracking-wider text-stone-500 mb-2">
                  Payment
                </h3>
                <dl className="space-y-1 text-xs">
                  <div className="flex justify-between gap-2">
                    <dt className="text-stone-500">Method</dt>
                    <dd className="font-semibold text-right">{d.paymentMethod}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-stone-500">Status</dt>
                    <dd className="font-semibold text-right">{PAYMENT_STATUS_LABEL[normalizePaymentStatus(d.paymentStatus)]}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-stone-500">Reference</dt>
                    <dd className="font-mono text-right break-all">{d.razorpayPaymentId || "—"}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-stone-500">Coupon</dt>
                    <dd className="font-mono text-right">{d.couponCode || "—"}</dd>
                  </div>
                </dl>
              </section>
            </div>

            {hasShipment && d && (
              <section className="bg-white rounded-2xl border border-stone-200 p-4" aria-labelledby="order-shipment-h">
                <h3 id="order-shipment-h" className="text-xs font-bold uppercase tracking-wider text-stone-500 mb-2">
                  Shipment
                </h3>
                <dl className="space-y-1 text-xs">
                  <div className="flex justify-between gap-2">
                    <dt className="text-stone-500">Courier</dt>
                    <dd className="font-semibold text-right break-words">{d.courierName || "—"}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-stone-500">Tracking number</dt>
                    <dd className="font-mono text-right break-all">{d.trackingNumber || "—"}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-stone-500">Tracking link</dt>
                    <dd className="text-right break-all">
                      {storedTrackingLink ? (
                        <a href={storedTrackingLink} target="_blank" rel="noopener noreferrer" className="text-[#0284C7] hover:underline">
                          {storedTrackingLink}
                        </a>
                      ) : (
                        "—"
                      )}
                    </dd>
                  </div>
                </dl>
              </section>
            )}

            {/* History timeline */}
            <section className="bg-white rounded-2xl border border-stone-200 p-4" aria-labelledby="order-history-h">
              <h3 id="order-history-h" className="text-xs font-bold uppercase tracking-wider text-stone-500 mb-3">
                Status history
              </h3>
              {!d.history ? (
                detailLoading ? (
                  <Skeleton className="h-16 w-full" />
                ) : (
                  <p className="text-xs text-stone-500">History is not available for this order.</p>
                )
              ) : d.history.length === 0 ? (
                <p className="text-xs text-stone-500">No status changes have been recorded yet.</p>
              ) : (
                <ol className="relative border-l border-stone-200 ml-2 space-y-4">
                  {[...d.history].reverse().map((h, i, arr) => {
                    const older = arr[i + 1];
                    const paymentChanged = h.paymentStatus && (!older || older.paymentStatus !== h.paymentStatus);
                    const statusChanged = !older || older.toStatus !== h.toStatus;
                    return (
                      <li key={`${h.at}-${i}`} className="ml-4">
                        <span className="absolute -left-[5px] mt-1.5 w-2.5 h-2.5 rounded-full bg-[#0284C7] border-2 border-white" aria-hidden="true" />
                        <div className="flex flex-wrap items-center gap-1.5">
                          {statusChanged ? (
                            <span className="font-semibold text-[#0F2942]">{ORDER_STATUS_LABEL[normalizeOrderStatus(h.toStatus)]}</span>
                          ) : (
                            <span className="font-semibold text-stone-600">{h.note && !paymentChanged ? "Note" : "Update"}</span>
                          )}
                          {paymentChanged && (
                            <span className="text-xs text-stone-600">· Payment: {PAYMENT_STATUS_LABEL[normalizePaymentStatus(h.paymentStatus)]}</span>
                          )}
                          {h.customerVisible ? (
                            <StatusPill tone="info">
                              <Eye className="w-3 h-3" aria-hidden="true" /> Customer-visible
                            </StatusPill>
                          ) : (
                            <StatusPill tone="neutral">
                              <EyeOff className="w-3 h-3" aria-hidden="true" /> Internal
                            </StatusPill>
                          )}
                        </div>
                        <p className="text-[11px] text-[#736C66] mt-0.5">
                          <time dateTime={h.at}>{formatWhen(h.at)}</time>
                          {h.actor ? ` · ${h.actor}` : ""}
                        </p>
                        {h.note && <p className="text-xs text-stone-700 mt-1 whitespace-pre-line">{h.note}</p>}
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>
          </div>
        )}
      </Drawer>

      <ConfirmDialog
        open={cancelOpen && !!d}
        title={`Cancel order ${d?.id ?? ""}?`}
        tone="danger"
        confirmLabel="Cancel order"
        cancelLabel="Keep order"
        busy={busy === "status:cancelled"}
        error={cancelOpen ? actionError : null}
        onConfirm={confirmCancel}
        onCancel={() => setCancelOpen(false)}
      >
        <ul className="list-disc pl-5 space-y-1">
          {dStatus && restocksOnCancel(dStatus) && <li>Items return to stock.</li>}
          {dPay === "paid" && <li>A refund will be marked pending. Record the refund once the money has been returned.</li>}
          <li>
            {noteVisible
              ? "The customer will see the cancellation on their tracking page"
              : "This cancellation will be recorded as internal-only"}
            {note.trim() ? ", with your note." : "."}
          </li>
        </ul>
        <p>This cannot be undone.</p>
      </ConfirmDialog>
    </AdminShell>
  );
}
