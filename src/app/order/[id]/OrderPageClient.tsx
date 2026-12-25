"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Check, Copy, CreditCard, Gift, LifeBuoy, MapPin, Package, Phone, RotateCcw, ShoppingBag } from "lucide-react";
import { m } from "motion/react";
import type { Order } from "@/types";
import { Button, ButtonLink } from "@/components/ui/Button";
import { EmptyState, Skeleton, StatusRow } from "@/components/ui/Feedback";
import { NoResultsIllustration, TRACKING_ILLUSTRATIONS } from "@/components/illustrations";
import { Money } from "@/components/shop/CartDrawer";
import { OrderTracker, formatOrderTime } from "@/components/orders/OrderTracker";
import { ShipmentDetails } from "@/components/orders/ShipmentDetails";
import { OrderReviews } from "@/components/orders/OrderReviews";
import {
  ORDER_STATUS_DESCRIPTION,
  ORDER_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
  normalizeOrderStatus,
  normalizePaymentStatus,
} from "@/lib/order-lifecycle";
import { PAYMENT_STATUS_TONE, TonePill } from "@/components/ui/StatusTone";
import { fadeUp, staggerDelay } from "@/lib/motion";
import { useLocale, useT, useTM } from "@/lib/i18n/client";
import { localizedName } from "@/lib/i18n/content";
import { dateLocale } from "@/lib/i18n/core";

type LoadState = "loading" | "ready" | "not_found" | "error";

function formatPlaced(order: Order, tag: string): string {
  const d = order.createdAt ? new Date(order.createdAt) : null;
  if (d && !Number.isNaN(d.getTime())) {
    return d.toLocaleDateString(tag, { day: "numeric", month: "long", year: "numeric" });
  }
  return order.date || "";
}

export function OrderPageClient({ id, token }: { id: string; token: string }) {
  const t = useT();
  const locale = useLocale();
  const tm = useTM();
  // The order keeps the English name it was placed with; for display only we look up the Tamil name of still-listed products
  const [tamilNames, setTamilNames] = useState<Record<string, string>>({});
  const [state, setState] = useState<LoadState>("loading");
  const [order, setOrder] = useState<Order | null>(null);
  const [fetchedAt, setFetchedAt] = useState<string>("");
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastStatus = useRef<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (copyTimer.current) clearTimeout(copyTimer.current);
    };
  }, []);

  const hasOrder = Boolean(order);
  useEffect(() => {
    if (locale !== "ta" || !hasOrder) return;
    let cancelled = false;
    fetch("/api/products")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data || !Array.isArray(data.products)) return;
        const map: Record<string, string> = {};
        for (const p of data.products as { id: string; name?: string; nameTa?: string }[]) {
          const shown = localizedName({ name: p.name, nameTa: p.nameTa }, "ta");
          if (p.nameTa && shown) map[p.id] = shown;
        }
        setTamilNames(map);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [locale, hasOrder]);

  const load = useCallback(
    async (mode: "initial" | "refresh") => {
      if (mode === "refresh") {
        setRefreshing(true);
        setRefreshError("");
      }
      try {
        const qs = new URLSearchParams({ id });
        if (token) qs.set("t", token);
        const res = await fetch(`/api/orders/track?${qs.toString()}`, { cache: "no-store" });
        if (!mounted.current) return;
        if (res.status === 404 || res.status === 400 || res.status === 403) {
          // Missing order and "not yours" get the same answer (order numbers cannot be probed)
          setState("not_found");
          setOrder(null);
          return;
        }
        const data = await res.json().catch(() => null);
        if (!mounted.current) return;
        if (!res.ok || !data?.success || !data.order) throw new Error(data?.error || `HTTP ${res.status}`);

        const next: Order = data.order;
        const nextStatus = normalizeOrderStatus(next.status);
        if (lastStatus.current && lastStatus.current !== nextStatus) {
          setAnnouncement(t("ord.updated", { status: tm(ORDER_STATUS_LABEL[nextStatus]) }));
        } else if (mode === "refresh") {
          setAnnouncement(t("ord.upToDate"));
        }
        lastStatus.current = nextStatus;
        setOrder(next);
        setFetchedAt(typeof data.fetchedAt === "string" ? data.fetchedAt : "");
        setState("ready");
      } catch {
        if (!mounted.current) return;
        if (mode === "refresh") {
          setRefreshError(t("ord.refreshFail"));
        } else {
          setState("error");
        }
      } finally {
        if (mounted.current && mode === "refresh") setRefreshing(false);
      }
    },
    [id, token]
  );

  useEffect(() => {
    load("initial");
  }, [load]);

  const copyOrderId = async () => {
    try {
      await navigator.clipboard.writeText(id);
      setCopied(true);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable: the number stays visible to copy by hand
    }
  };

  if (state === "loading") return <OrderPageSkeleton />;

  if (state === "not_found") {
    return (
      <section className="min-h-[60vh] flex items-center justify-center py-12 px-4">
        <div className="bg-white rounded-3xl px-6 py-10 sm:p-10 max-w-md w-full border border-stone-100 shadow-card">
          <EmptyState
            illustration={<NoResultsIllustration size="md" />}
            title={t("ord.notFound")}
            actions={
              <>
                <ButtonLink href="/account">{t("ord.signIn")}</ButtonLink>
                <ButtonLink href="/shop" variant="secondary">
                  {t("ck.continueShop")}
                </ButtonLink>
              </>
            }
          >
            {t("ord.useLink")}
          </EmptyState>
        </div>
      </section>
    );
  }

  if (state === "error" || !order) {
    return (
      <section className="min-h-[60vh] flex items-center justify-center py-12 px-4">
        <div className="max-w-md w-full">
          <StatusRow
            tone="error"
            title={t("ord.loadFail")}
            action={
              <Button
                variant="secondary"
                size="md"
                onClick={() => {
                  setState("loading");
                  load("initial");
                }}
                icon={<RotateCcw className="w-4 h-4" aria-hidden="true" />}
              >
                {t("ck.retry")}
              </Button>
            }
          >
            {t("ord.checkConn")}
          </StatusRow>
        </div>
      </section>
    );
  }

  const status = normalizeOrderStatus(order.status);
  const payment = normalizePaymentStatus(order.paymentStatus);
  const cancelled = status === "cancelled";
  // A cancelled order that was never paid has nothing outstanding; "Payment pending" would read as money still owed.
  const paymentPill = cancelled && payment === "pending"
    ? { tone: "neutral" as const, label: t("ord.noPayDue") }
    : { tone: PAYMENT_STATUS_TONE[payment], label: tm(PAYMENT_STATUS_LABEL[payment]) };
  const updatedText = fetchedAt ? formatOrderTime(fetchedAt) : "";
  const HeroIllustration = TRACKING_ILLUSTRATIONS[status];
  const itemCount = order.items.reduce((n, i) => n + (Number(i.quantity) || 0), 0);
  const card = "bg-white rounded-3xl border border-stone-200/80 shadow-card";
  // Cards rise in one after another (skipped automatically for reduced motion)
  const rise = (i: number) => ({ ...fadeUp, animate: { ...fadeUp.animate, transition: { ...fadeUp.animate.transition, delay: staggerDelay(i) } } });

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
      <span className="sr-only" role="status" aria-live="polite">
        {announcement}
      </span>

      {/* ── Hero: where the order is right now ── */}
      <m.div {...rise(0)} className={`${card} overflow-hidden`}>
        <div className="grid sm:grid-cols-[220px_1fr]">
          <div
            className={`relative flex items-center justify-center py-6 sm:py-8 ${
              cancelled ? "bg-[#E0F2FE]" : status === "delivered" ? "bg-[#EEF5EF]" : "bg-[#F0F9FF]"
            }`}
          >
            <span aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(circle_at_50%_55%,rgba(255,255,255,0.9),transparent_65%)]" />
            <span className="relative">
              <HeroIllustration key={status} size="md" />
            </span>
          </div>

          <div className="p-5 sm:p-7 flex flex-col gap-4 min-w-0">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-accent uppercase text-[#0284C7]">{t("ord.orderN", { id: order.id })}</p>
                <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#0F2942] mt-1 leading-tight">{tm(ORDER_STATUS_LABEL[status])}</h1>
                <p className="text-sm text-stone-600 mt-1">{tm(ORDER_STATUS_DESCRIPTION[status])}</p>
              </div>
              <button
                type="button"
                onClick={copyOrderId}
                className="min-h-[44px] px-4 rounded-full border border-stone-200 text-xs font-semibold text-[#0F2942] hover:border-[#0F2942] transition-colors duration-fast inline-flex items-center gap-1.5 shrink-0"
                aria-label={copied ? t("ck.copied") : t("ord.copyNo", { id: order.id })}
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 text-status-success animate-pop" strokeWidth={3} aria-hidden="true" /> {t("ck.copiedShort")}
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" aria-hidden="true" /> {t("ord.copyShort")}
                  </>
                )}
              </button>
              <span className="sr-only" role="status" aria-live="polite">
                {copied ? t("ck.copiedClip") : ""}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-stone-500">
              <span>
                {t("ord.placedOn")} <span className="font-semibold text-stone-700">{formatPlaced(order, dateLocale(locale))}</span>
              </span>
              <span aria-hidden="true" className="hidden sm:inline-block w-1 h-1 rounded-full bg-stone-300" />
              <span>
                {t(itemCount === 1 ? "ord.items1" : "ord.itemsN", { n: itemCount })} · <Money value={Number(order.totalAmount) || 0} className="font-semibold text-stone-700" />
              </span>
              <span aria-hidden="true" className="hidden sm:inline-block w-1 h-1 rounded-full bg-stone-300" />
              <TonePill tone={paymentPill.tone}>{paymentPill.label}</TonePill>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-stone-100">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => load("refresh")}
                state={refreshing ? "loading" : "idle"}
                loadingLabel={t("ord.checking")}
                icon={<RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />}
              >
                {t("ord.refresh")}
              </Button>
              {updatedText && (
                <span className="text-xs text-stone-500">
                  {t("ord.lastChecked")} <time dateTime={fetchedAt}>{updatedText}</time>
                </span>
              )}
            </div>
            {refreshError && <StatusRow tone="error" title={refreshError} />}
          </div>
        </div>
      </m.div>

      {/* ── Journey (a cancelled order has no journey; the hero already says so) ── */}
      {!cancelled && (
        <m.div {...rise(1)} className={`${card} p-5 sm:p-7 mt-5`}>
          <h2 className="font-serif text-lg font-bold text-[#0F2942] mb-5">{t("ord.journey")}</h2>
          <OrderTracker order={order} showIllustration={false} showSummary={false} />
          <ShipmentDetails order={order} className="mt-6" />
        </m.div>
      )}

      {status === "delivered" && <OrderReviews orderId={order.id} token={token} className="mt-5" />}

      <div className="grid lg:grid-cols-[1fr_320px] gap-5 mt-5 items-start">
        {/* ── Items + totals ── */}
        <m.div {...rise(2)} className={`${card} p-5 sm:p-7`}>
          <h2 className="font-serif text-lg font-bold text-[#0F2942] mb-1">{t("ord.yourItems")}</h2>
          <ul className="divide-y divide-stone-100">
            {order.items.map((item, idx) => (
              <li key={`${item.id}-${item.weight || ""}-${idx}`} className="flex items-center gap-4 py-4">
                <div className="relative w-16 h-16 rounded-2xl overflow-hidden bg-[#E8F4FD] border border-stone-100 shrink-0">
                  {item.image ? (
                    <Image src={item.image} alt="" fill sizes="64px" className="object-cover" />
                  ) : (
                    <span className="absolute inset-0 flex items-center justify-center text-stone-400">
                      <Package className="w-6 h-6" aria-hidden="true" />
                    </span>
                  )}
                  <span className="absolute -top-0 right-0 min-w-[20px] h-5 px-1 rounded-bl-lg bg-[#0F2942] text-white text-xs font-bold flex items-center justify-center tabular-nums">
                    ×{item.quantity}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm text-[#0F2942] truncate" lang={tamilNames[item.id] ? "ta" : undefined}>{tamilNames[item.id] || item.name}</p>
                  <p className="text-xs text-stone-500 mt-0.5">
                    {item.weight && item.weight !== "Standard" ? `${item.weight} · ` : ""}₹{Number(item.price).toLocaleString("en-IN")} {t("ord.each")}
                  </p>
                </div>
                <Money value={Number(item.price) * Number(item.quantity)} className="font-bold text-sm text-[#0F2942] shrink-0" />
              </li>
            ))}
          </ul>
          <dl className="mt-2 rounded-2xl bg-[#F4FAFF] border border-stone-100 p-4 space-y-2 text-sm">
            <div className="flex justify-between text-stone-600">
              <dt>{t("ord.subtotal")}</dt>
              <dd>
                <Money value={Number(order.subtotal) || 0} className="font-semibold text-[#0F2942]" />
              </dd>
            </div>
            <div className="flex justify-between text-stone-600">
              <dt>{t("ord.delivery")}</dt>
              <dd className="font-semibold text-[#0F2942]">
                {Number(order.deliveryCharge) > 0 ? <Money value={Number(order.deliveryCharge)} /> : t("ord.free")}
              </dd>
            </div>
            {Number(order.discount) > 0 && (
              <div className="flex justify-between text-[#2F6B3A]">
                <dt>{t("ord.discount")}{order.couponCode ? ` (${order.couponCode})` : ""}</dt>
                <dd className="font-semibold">
                  − <Money value={Number(order.discount)} />
                </dd>
              </div>
            )}
            <div className="flex justify-between items-baseline border-t border-stone-200 pt-3">
              <dt className="font-bold text-[#0F2942]">{t("ord.total")}</dt>
              <dd>
                <Money value={Number(order.totalAmount) || 0} className="font-bold text-2xl text-[#0F2942] tabular-nums" />
              </dd>
            </div>
          </dl>
        </m.div>

        {/* ── Side column: address, payment, help ── */}
        <div className="space-y-5">
          <m.div {...rise(3)} className={`${card} p-5`}>
            <h2 className="text-xs font-accent uppercase text-stone-500 flex items-center gap-2">
              <MapPin className="w-3.5 h-3.5 text-[#0284C7]" aria-hidden="true" /> {t("ord.deliveringTo")}
            </h2>
            <p className="text-sm font-semibold text-[#0F2942] mt-3">{order.customer.fullName}</p>
            <p className="text-sm text-stone-600 whitespace-pre-line mt-1 leading-relaxed">{order.customer.address}</p>
            {order.customer.phone && (
              <p className="text-xs text-stone-500 mt-3 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5" aria-hidden="true" /> +91 {order.customer.phone}
              </p>
            )}
            {order.isGift && (
              <div data-testid="order-gift" className="mt-4 pt-4 border-t border-stone-100">
                <p className="text-xs font-semibold text-[#0F2942] flex items-center gap-1.5">
                  <Gift className="w-3.5 h-3.5 text-[#0284C7]" aria-hidden="true" /> {t("ord.giftOrder")}
                </p>
                {order.giftMessage && (
                  <p className="text-sm text-stone-600 whitespace-pre-line mt-1.5 leading-relaxed break-words">{order.giftMessage}</p>
                )}
              </div>
            )}
          </m.div>

          <m.div {...rise(4)} className={`${card} p-5`}>
            <h2 className="text-xs font-accent uppercase text-stone-500 flex items-center gap-2">
              <CreditCard className="w-3.5 h-3.5 text-[#0284C7]" aria-hidden="true" /> {t("ord.payment")}
            </h2>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-[#0F2942]">{order.paymentMethod ? tm(order.paymentMethod) : "—"}</p>
              <TonePill tone={paymentPill.tone}>{paymentPill.label}</TonePill>
            </div>
            {!cancelled && payment === "pending" && /cash on delivery|cod/i.test(order.paymentMethod || "") && (
              <p className="text-xs text-stone-500 mt-2 leading-relaxed">{t("ord.payOnArrival")}</p>
            )}
          </m.div>

          <m.div {...rise(5)} className="rounded-3xl bg-[#0F2942] text-[#F4FAFF] p-5">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <LifeBuoy className="w-4 h-4 text-[#E8D399]" aria-hidden="true" /> {t("ord.needHelp")}
            </h2>
            <p className="text-xs text-[#CFC6B8] mt-1.5 leading-relaxed">{t("ord.mention", { id: order.id })}</p>
            <div className="flex flex-col gap-2 mt-4">
              <ButtonLink href="/contact" variant="primary" size="sm" fullWidth>
                {t("ck.contactUs")}
              </ButtonLink>
              <ButtonLink href="/shop" variant="ghost" size="sm" fullWidth className="!text-[#F4FAFF] hover:!bg-white/10" icon={<ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />}>
                {t("ck.continueShop")}
              </ButtonLink>
            </div>
          </m.div>
        </div>
      </div>
    </section>
  );
}

export function OrderPageSkeleton() {
  const t = useT();
  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-5" aria-busy="true">
      <span className="sr-only" role="status">
        {t("ord.loading")}
      </span>
      <div className="bg-white rounded-3xl border border-stone-200/80 p-5 sm:p-7 space-y-3">
        <Skeleton className="h-3 w-20" />
        <Skeleton className="h-8 w-56 max-w-full" />
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-4 w-48" />
      </div>
      <div className="bg-white rounded-3xl border border-stone-200/80 p-5 sm:p-7">
        <div className="flex justify-between mb-5">
          <Skeleton className="h-6 w-24" />
          <Skeleton className="h-11 w-28 !rounded-full" />
        </div>
        <div className="flex flex-col sm:flex-row items-center gap-6">
          <Skeleton className="w-24 h-24 shrink-0" />
          <div className="w-full space-y-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-8 w-full sm:hidden" />
            ))}
            <Skeleton className="h-12 w-full hidden sm:block" />
          </div>
        </div>
      </div>
      <div className="bg-white rounded-3xl border border-stone-200/80 p-5 sm:p-7 space-y-3">
        <Skeleton className="h-6 w-20" />
        {[0, 1].map((i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="w-14 h-14 shrink-0" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          </div>
        ))}
        <Skeleton className="h-16 w-full" />
      </div>
    </section>
  );
}
