"use client";
import React, { useState, useEffect, useCallback, useMemo } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import {
  Package,
  Tag,
  ShoppingCart,
  IndianRupee,
  Wallet,
  Eye,
  Clock,
  MessageSquare,
  Mail,
  ChevronRight,
  RotateCcw,
  AlertTriangle,
  Banknote,
  CalendarDays,
  ClipboardCheck,
} from "lucide-react";
import Link from "next/link";
import { m } from "motion/react";
import type { ContactMessage } from "@/lib/messages-store";
import { AnimatedNumber, Skeleton, StatusRow } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { DURATION, EASE } from "@/lib/motion";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { OrderStatusPill } from "@/components/admin/ui/StatusPill";
import { CHART_DAYS, LOW_STOCK_LIMIT } from "@/lib/store-calendar";
import type { DashboardStats, LowStockFigures, OrderFigures } from "@/lib/dashboard-stats";

const INQUIRY_STATUS_COLORS: Record<string, string> = {
  New: "bg-amber-100 text-amber-800",
  Read: "bg-blue-100 text-blue-800",
  Replied: "bg-brand-primaryLight text-brand-primaryDark",
};

type Source = "products" | "categories" | "orders" | "contact";
const SOURCE_LABEL: Record<Source, string> = {
  products: "products",
  categories: "categories",
  orders: "orders",
  contact: "inquiries",
};


const formatINR = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

interface DayPoint {
  key: string;
  label: string;
  value: number;
  orders: number;
}

const STORE_TZ = "Asia/Kolkata";

/** "2026-12-16" -> "16 Dec" (a plain calendar date, so no time zone shift) */
function dayLabel(key: string): string {
  return new Date(`${key}T12:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
}

/** Daily order value comes from the server, already on the store's (India) calendar and without cancelled orders. */
function seriesFromServer(daily: OrderFigures["daily"] | undefined): DayPoint[] {
  return (daily || []).map((d) => ({ key: d.day, label: dayLabel(d.day), value: d.value, orders: d.count }));
}

const orderStamp = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: STORE_TZ,
  });

function SalesChart({ series }: { series: DayPoint[] }) {
  const W = 560;
  const H = 160;
  const PAD_X = 8;
  const PAD_TOP = 12;
  const PAD_BOTTOM = 8;
  const max = Math.max(...series.map((d) => d.value), 1);
  const step = (W - PAD_X * 2) / (series.length - 1);
  const pts = series.map((d, i) => ({
    x: PAD_X + i * step,
    y: PAD_TOP + (1 - d.value / max) * (H - PAD_TOP - PAD_BOTTOM),
    d,
  }));
  const path = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");

  return (
    <div className="overflow-x-auto -mx-1 px-1" tabIndex={0} role="region" aria-label="Order value chart (scrolls sideways on small screens)">
      <div className="min-w-[360px]">
        <div className="flex items-start gap-2">
          <span className="text-[10px] text-[#736C66] tabular-nums w-14 shrink-0 text-right">{formatINR(max)}</span>
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-40" role="img" aria-label="Daily order value chart; the same data is in the table below">
            <line x1={PAD_X} x2={W - PAD_X} y1={H - PAD_BOTTOM} y2={H - PAD_BOTTOM} stroke="#E7E5E4" strokeWidth={1} />
            <line x1={PAD_X} x2={W - PAD_X} y1={PAD_TOP} y2={PAD_TOP} stroke="#F5F5F4" strokeWidth={1} strokeDasharray="4 4" />
            <m.path
              d={path}
              fill="none"
              stroke="#0284C7"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: DURATION.slow, ease: EASE.standard }}
            />
            {pts
              .filter((p) => p.d.orders > 0)
              .map((p) => (
                <circle key={p.d.key} cx={p.x} cy={p.y} r={3.5} fill="#fff" stroke="#0284C7" strokeWidth={2}>
                  <title>{`${p.d.label}: ${formatINR(p.d.value)} (${p.d.orders} order${p.d.orders !== 1 ? "s" : ""})`}</title>
                </circle>
              ))}
          </svg>
        </div>
        <div className="flex justify-between text-[10px] text-[#736C66] mt-1 pl-16">
          <span>{series[0].label}</span>
          <span>{series[series.length - 1].label}</span>
        </div>
      </div>
      {/* Data table fallback for screen readers */}
      <table className="sr-only">
        <caption>Order value per day, excluding cancelled orders</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Orders</th>
            <th scope="col">Order value</th>
          </tr>
        </thead>
        <tbody>
          {series.map((d) => (
            <tr key={d.key}>
              <td>{d.label}</td>
              <td>{d.orders}</td>
              <td>{formatINR(d.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function AdminDashboardPage() {
  const { user, can } = useAdminAuth();
  const canOrders = can("orders.view");
  const canInquiries = can("content.manage");
  const today = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState<Source[]>([]);
  const [stats0, setStats0] = useState<DashboardStats | null>(null);
  const [allInquiries, setAllInquiries] = useState<ContactMessage[]>([]);

  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    const getJson = async (url: string) => {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
      const data = await res.json();
      if (!data?.success) throw new Error(`${url}: unsuccessful response`);
      return data;
    };

    // One request computes every figure on the server (no more downloading every order and product to add them up)
    const skipped = Promise.resolve(null);
    const [dash, contact] = await Promise.allSettled([
      getJson("/api/admin/dashboard"),
      canInquiries ? getJson("/api/contact") : skipped,
    ]);
    const errors: Source[] = [];

    if (dash.status === "fulfilled" && dash.value?.orders && dash.value?.lowStock) {
      const d = dash.value as DashboardStats;
      setStats0(d);
      if (!d.catalogue) errors.push("products", "categories");
      if (canOrders && !d.orders.ok) errors.push("orders");
    } else {
      setStats0(null);
      errors.push("products", "categories");
      if (canOrders) errors.push("orders");
    }

    if (!canInquiries) {
      // not permitted
    } else if (contact.status === "fulfilled" && Array.isArray(contact.value?.messages)) {
      setAllInquiries(contact.value.messages);
    } else errors.push("contact");

    [dash, contact].forEach((r) => {
      if (r.status === "rejected") console.error("Dashboard data load error:", r.reason);
    });
    setFailed(errors);
    setLoading(false);
  }, [canOrders, canInquiries]);

  // Wait for the session so we know which sources this role may read
  const signedIn = !!user;
  useEffect(() => {
    if (signedIn) loadDashboardData();
  }, [signedIn, loadDashboardData]);

  const of: OrderFigures | null = stats0?.orders.ok ? stats0.orders.figures : null;
  const low: LowStockFigures | null = stats0?.lowStock.ok ? stats0.lowStock.figures : null;
  const lowFailed = !!stats0 && !stats0.lowStock.ok && stats0.lowStock.reason === "unavailable";
  const recentInquiries = allInquiries.slice(0, 4);
  const newInquiriesCount = allInquiries.filter((msg) => msg.status === "New").length;

  const series = useMemo(() => seriesFromServer(of?.daily), [of]);
  const daysWithOrders = series.filter((d) => d.orders > 0).length;
  const periodTotal = series.reduce((s, d) => s + d.value, 0);
  const periodLabel = series.length ? `${series[0].label} – ${series[series.length - 1].label}` : "";

  const allStats: {
    label: string;
    value: number;
    format?: (n: number) => string;
    note: string;
    source: Source;
    icon: React.ElementType;
    color: string;
  }[] = [
    {
      label: "Total Products",
      value: stats0?.catalogue?.products ?? 0,
      note: "In the catalogue",
      source: "products",
      icon: Package,
      color: "bg-brand-primaryLight text-[#0284C7]",
    },
    {
      label: "Total Categories",
      value: stats0?.catalogue?.categories ?? 0,
      note: "Set up in admin",
      source: "categories",
      icon: Tag,
      color: "bg-blue-50 text-blue-600",
    },
    {
      label: "Total Orders",
      value: of?.totals.orders ?? 0,
      note: "Excluding archived",
      source: "orders",
      icon: ShoppingCart,
      color: "bg-orange-50 text-orange-600",
    },
    {
      label: "Customer Inquiries",
      value: allInquiries.length,
      note: newInquiriesCount > 0 ? `${newInquiriesCount} new unread` : "All read",
      source: "contact",
      icon: MessageSquare,
      color: newInquiriesCount > 0 ? "bg-amber-50 text-amber-600" : "bg-purple-50 text-purple-600",
    },
    {
      label: "Order value (excl. cancelled)",
      value: of?.totals.value ?? 0,
      format: formatINR,
      note: "Includes unpaid cash-on-delivery orders",
      source: "orders",
      icon: IndianRupee,
      color: "bg-brand-primaryLight text-brand-primary",
    },
    {
      label: "Payments received",
      value: of?.totals.paid ?? 0,
      format: formatINR,
      note: "Orders marked paid",
      source: "orders",
      icon: Wallet,
      color: "bg-emerald-50 text-emerald-700",
    },
  ];
  const stats = allStats.filter(
    (s) => (s.source !== "orders" || canOrders) && (s.source !== "contact" || canInquiries)
  );

  const ordersFailed = failed.includes("orders");
  const contactFailed = failed.includes("contact");

  return (
    <AdminShell title="Dashboard">
      {/* Welcome */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2942]">Welcome back, {user?.name || "Admin"}</h1>
          <p className="text-sm text-stone-500 mt-1">
            Here&apos;s an overview of your store.{" "}
            <span className="text-[#736C66] font-medium">{today}</span>
          </p>
        </div>

        {newInquiriesCount > 0 && (
          <Link
            href="/admin/messages"
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold hover:bg-amber-100 transition-colors shadow-2xs self-start sm:self-auto"
          >
            <span className="w-2 h-2 rounded-full bg-amber-500" aria-hidden="true" />
            <span>{newInquiriesCount} New Customer Inquiries</span>
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        )}
      </div>

      {!loading && failed.length > 0 && (
        <StatusRow
          tone="error"
          className="mb-6"
          title={
            failed.length === (canOrders ? 3 : 2) + (canInquiries ? 1 : 0)
              ? "The dashboard couldn't load"
              : `Some dashboard data couldn't load (${failed.map((s) => SOURCE_LABEL[s]).join(", ")})`
          }
          action={
            <Button variant="secondary" size="sm" onClick={loadDashboardData} icon={<RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />}>
              Retry
            </Button>
          }
        >
          Figures that couldn&apos;t load are shown as “—”, not as zero.
        </StatusRow>
      )}

      {/* Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4 mb-6" aria-busy={loading || undefined}>
        {stats.map((s) => {
          const Icon = s.icon;
          const unavailable = failed.includes(s.source);
          return (
            <div key={s.label} className="bg-white rounded-2xl p-5 border border-stone-100 shadow-xs">
              <div className={`w-10 h-10 rounded-xl ${s.color} flex items-center justify-center mb-3`}>
                <Icon className="w-5 h-5" aria-hidden="true" />
              </div>
              <p className="text-xs text-stone-500 font-medium">{s.label}</p>
              <div className="text-2xl font-bold text-[#0F2942] mt-0.5 min-h-[32px] flex items-center">
                {loading ? (
                  <Skeleton className="h-7 w-20" />
                ) : unavailable ? (
                  <span className="text-[#736C66]" aria-label="Not available">—</span>
                ) : (
                  <AnimatedNumber value={s.value} format={s.format} />
                )}
              </div>
              <div className="text-xs text-stone-500 font-medium mt-1">
                {loading ? <Skeleton className="h-3 w-24 mt-1" /> : unavailable ? "Couldn't load" : s.note}
              </div>
            </div>
          );
        })}
      </div>

      {/* Today / this week / to confirm / cash to collect: computed on the server from the orders table */}
      {canOrders && (
        <section aria-labelledby="today-heading" className="mb-6" aria-busy={loading || undefined}>
          <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 sm:gap-3 mb-3">
            <h2 id="today-heading" className="font-bold text-[#0F2942] text-sm">Today and this week</h2>
            <p className="text-xs text-[#736C66]">Cancelled orders left out. Days run midnight to midnight, India time.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {(
              [
                {
                  key: "today",
                  label: "Orders today",
                  icon: CalendarDays,
                  color: "bg-brand-primaryLight text-[#0284C7]",
                  main: of ? String(of.today.count) : "",
                  note: of ? formatINR(of.today.value) : "",
                  href: "/admin/orders",
                  link: "View orders",
                },
                {
                  key: "week",
                  label: "Last 7 days",
                  icon: CalendarDays,
                  color: "bg-blue-50 text-blue-700",
                  main: of ? String(of.week.count) : "",
                  note: of ? `${formatINR(of.week.value)} (today and the 6 days before)` : "",
                  href: "/admin/orders",
                  link: "View orders",
                },
                {
                  key: "confirm",
                  label: "To confirm",
                  icon: ClipboardCheck,
                  color: "bg-amber-50 text-amber-700",
                  main: of ? String(of.toConfirm) : "",
                  note: of ? (of.toConfirm === 0 ? "Nothing waiting" : "Placed, waiting for you to confirm") : "",
                  href: "/admin/orders?status=placed",
                  link: "Open the orders to confirm",
                },
                {
                  key: "cod",
                  label: "Cash to collect (COD)",
                  icon: Banknote,
                  color: "bg-emerald-50 text-emerald-700",
                  main: of ? formatINR(of.codPending.amount) : "",
                  note: of
                    ? of.codPending.count === 0
                      ? "No unpaid cash-on-delivery orders"
                      : `${of.codPending.count} unpaid order${of.codPending.count === 1 ? "" : "s"}${
                          of.codPending.deliveredCount > 0
                            ? `; ${formatINR(of.codPending.deliveredAmount)} on ${of.codPending.deliveredCount} already delivered`
                            : ""
                        }`
                    : "",
                  href: "/admin/orders?payment=pending",
                  link: "View unpaid orders",
                },
              ] as const
            ).map((c) => {
              const Icon = c.icon;
              return (
                <div key={c.key} className="bg-white rounded-2xl p-5 border border-stone-100 shadow-xs flex flex-col">
                  <div className="flex items-center gap-3 mb-2">
                    <div className={`w-9 h-9 rounded-xl ${c.color} flex items-center justify-center shrink-0`}>
                      <Icon className="w-4.5 h-4.5" aria-hidden="true" />
                    </div>
                    <p className="text-xs text-[#736C66] font-medium">{c.label}</p>
                  </div>
                  <div className="text-2xl font-bold text-[#0F2942] min-h-[32px] flex items-center">
                    {loading ? (
                      <Skeleton className="h-7 w-24" />
                    ) : of ? (
                      c.main
                    ) : (
                      <span className="text-[#736C66]" aria-label="Not available">—</span>
                    )}
                  </div>
                  <p className="text-xs text-[#736C66] mt-1 min-h-[16px]">
                    {loading ? <Skeleton className="h-3 w-32" /> : of ? c.note : "Couldn't load"}
                  </p>
                  <Link href={c.href} className="mt-3 text-xs text-[#0284C7] font-semibold hover:underline self-start">
                    {c.link}
                  </Link>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Low stock: published products at or under the limit, from the store's own stock numbers */}
      {can("inventory.manage") && (
        <section aria-labelledby="low-stock-heading" className="mb-6 bg-white rounded-2xl p-5 border border-stone-100 shadow-xs" aria-busy={loading || undefined}>
          <div className="flex items-start justify-between gap-3 mb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center">
                <AlertTriangle className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <h2 id="low-stock-heading" className="font-bold text-[#0F2942] text-sm">Running low</h2>
                <p className="text-xs text-[#736C66]">
                  Published products with {low?.limit ?? LOW_STOCK_LIMIT} or fewer left
                </p>
              </div>
            </div>
            <Link href="/admin/inventory?level=attention" className="text-xs text-[#0284C7] font-semibold hover:underline shrink-0 min-h-[24px]">
              Open inventory{low && low.total > 0 ? ` (${low.total})` : ""}
            </Link>
          </div>
          {loading ? (
            <div className="space-y-2" aria-hidden="true">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-5 w-1/2" />
            </div>
          ) : lowFailed || !low ? (
            <p className="py-4 text-center text-xs text-[#736C66]">The stock list couldn&apos;t load.</p>
          ) : low.items.length === 0 ? (
            <p className="py-4 text-center text-xs text-[#736C66]">No published product is down to {low.limit} or fewer.</p>
          ) : (
            <>
              <ul className="divide-y divide-stone-100">
                {low.items.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="min-w-0 truncate text-[#0F2942] font-medium">
                      {p.name}
                      {p.sku && <span className="ml-2 text-xs text-[#736C66] font-normal">{p.sku}</span>}
                    </span>
                    <span
                      className={`shrink-0 text-xs font-bold px-2.5 py-0.5 rounded-full ${
                        p.stock <= 0 ? "bg-red-50 text-red-800" : "bg-amber-50 text-amber-800"
                      }`}
                    >
                      {p.stock <= 0 ? "Out of stock" : `${p.stock} left`}
                    </span>
                  </li>
                ))}
              </ul>
              {low.total > low.items.length && (
                <p className="text-xs text-[#736C66] mt-2">
                  Showing the {low.items.length} lowest of {low.total}.
                </p>
              )}
            </>
          )}
        </section>
      )}

      {/* Chart + Recent Orders */}
      {canOrders && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Sales Chart: computed from the orders loaded above */}
        <div className="lg:col-span-7 bg-white rounded-2xl p-5 border border-stone-100 shadow-xs min-w-0">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <h2 className="font-bold text-[#0F2942] text-sm">Order value per day</h2>
              <p className="text-xs text-[#736C66] mt-0.5">
                Last {CHART_DAYS} days ({periodLabel}), excluding cancelled orders
              </p>
            </div>
            {!loading && !ordersFailed && daysWithOrders >= 2 && (
              <div className="text-right shrink-0">
                <p className="text-sm font-bold text-[#0F2942]">
                  <AnimatedNumber value={periodTotal} format={formatINR} />
                </p>
                <p className="text-[10px] text-[#736C66]">in this period</p>
              </div>
            )}
          </div>
          {loading ? (
            <Skeleton className="h-40 w-full" />
          ) : ordersFailed ? (
            <div className="h-40 flex items-center justify-center rounded-xl border border-dashed border-stone-200 text-xs text-[#736C66] text-center px-4">
              Orders couldn&apos;t load, so there is no chart to show.
            </div>
          ) : daysWithOrders < 2 ? (
            <div className="h-40 flex items-center justify-center rounded-xl border border-dashed border-stone-200 text-xs text-[#736C66] text-center px-4">
              Not enough orders in the last {CHART_DAYS} days to draw a chart yet.
            </div>
          ) : (
            <SalesChart series={series} />
          )}
        </div>

        {/* Recent Orders */}
        <div className="lg:col-span-5 bg-white rounded-2xl p-5 border border-stone-100 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-[#0F2942] text-sm">Recent Orders</h2>
            <Link href="/admin/orders" className="text-xs text-[#0284C7] font-semibold hover:underline">
              View all
            </Link>
          </div>
          {loading ? (
            <div className="space-y-3" aria-hidden="true">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="flex items-center justify-between py-2">
                  <div className="space-y-1.5">
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="h-3 w-20" />
                  </div>
                  <Skeleton className="h-8 w-16" />
                </div>
              ))}
            </div>
          ) : ordersFailed ? (
            <p className="py-8 text-center text-xs text-[#736C66]">Orders couldn&apos;t load.</p>
          ) : !of || of.recent.length === 0 ? (
            <div className="py-8 text-center text-[#736C66]">
              <ShoppingCart className="w-8 h-8 mx-auto text-stone-300 mb-2" aria-hidden="true" />
              <p className="text-xs">No orders placed yet.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {(of?.recent || []).map((order) => (
                <div
                  key={order.id}
                  className="flex items-center justify-between py-2 border-b border-stone-50 last:border-0"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#0F2942]">{order.id}</p>
                    <p className="text-[11px] text-[#736C66] flex items-center gap-1 mt-0.5">
                      <Clock className="w-3 h-3" aria-hidden="true" /> {orderStamp(order.createdAt)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-[#0F2942]">
                      ₹{order.total.toLocaleString("en-IN")}
                    </p>
                    <OrderStatusPill status={order.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      )}

      {/* ── Recent Customer Inquiries Section ── */}
      {canInquiries && (
      <div className="bg-white rounded-2xl p-5 border border-stone-100 shadow-xs mt-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-brand-primaryLight text-[#0284C7] flex items-center justify-center">
              <MessageSquare className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-bold text-[#0F2942] text-sm">Recent Contact Form Inquiries</h2>
              <p className="text-xs text-[#736C66]">Customer queries submitted from storefront</p>
            </div>
          </div>
          <Link
            href="/admin/messages"
            className="text-xs text-[#0284C7] font-semibold hover:underline flex items-center gap-1"
          >
            View all{!loading && !contactFailed ? ` (${allInquiries.length})` : ""}{" "}
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>

        {loading ? (
          <div className="divide-y divide-stone-100" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="py-3 flex items-start gap-3 px-2.5">
                <Skeleton className="w-8 h-8 !rounded-full shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-3 w-3/4" />
                </div>
              </div>
            ))}
          </div>
        ) : contactFailed ? (
          <p className="py-8 text-center text-xs text-[#736C66]">Inquiries couldn&apos;t load.</p>
        ) : recentInquiries.length === 0 ? (
          <div className="py-8 text-center text-[#736C66] space-y-1">
            <Mail className="w-7 h-7 mx-auto text-stone-300 mb-1.5" aria-hidden="true" />
            <p className="text-xs font-semibold text-stone-600">No contact messages received yet</p>
            <p className="text-[11px] text-[#736C66]">
              Messages submitted on the /contact page will appear right here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-stone-100">
            {recentInquiries.map((inquiry) => (
              <div
                key={inquiry.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-stone-50/60 rounded-xl px-2.5 transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-[#0284C7]/10 text-[#0284C7] font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                    {(inquiry.name?.[0] || "?").toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-[#0F2942]">{inquiry.name}</span>
                      <span className="text-[10px] bg-stone-100 text-stone-600 font-semibold px-2 py-0.5 rounded-full">
                        {inquiry.topic || "General"}
                      </span>
                    </div>
                    <p className="text-xs text-stone-600 line-clamp-1 mt-0.5">{inquiry.message}</p>
                    <p className="text-[11px] text-[#736C66] flex items-center gap-2 mt-1">
                      <span>{inquiry.email}</span>
                      {inquiry.phone && <span>• +91 {inquiry.phone}</span>}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 self-end sm:self-center shrink-0">
                  <span className="text-[11px] text-[#736C66] font-mono">{inquiry.date}</span>
                  <span
                    className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                      INQUIRY_STATUS_COLORS[inquiry.status] || "bg-stone-100 text-stone-700"
                    }`}
                  >
                    {inquiry.status}
                  </span>
                  <Link
                    href="/admin/messages"
                    className="text-xs text-[#0284C7] font-bold hover:underline"
                  >
                    View
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      )}

      {/* Quick Links */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-5">
        {[
          { label: "Add Product", href: "/admin/products/new", icon: Package, show: can("catalog.manage") },
          { label: "View Orders", href: "/admin/orders", icon: ShoppingCart, show: canOrders },
          { label: "Categories", href: "/admin/categories", icon: Tag, show: can("catalog.manage") },
          { label: "Inquiries", href: "/admin/messages", icon: MessageSquare, show: canInquiries },
          { label: "Storefront", href: "/shop", icon: Eye, show: true },
        ].filter((l) => l.show).map(({ label, href, icon: Icon }) => (
          <Link
            key={label}
            href={href}
            className="bg-white rounded-xl p-4 border border-stone-100 shadow-xs hover:border-[#0284C7] transition-colors flex items-center gap-3 group"
          >
            <div className="w-8 h-8 rounded-lg bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center group-hover:bg-[#0284C7] group-hover:text-white transition-colors">
              <Icon className="w-4 h-4" aria-hidden="true" />
            </div>
            <span className="text-sm font-semibold text-[#0F2942]">{label}</span>
          </Link>
        ))}
      </div>
    </AdminShell>
  );
}
