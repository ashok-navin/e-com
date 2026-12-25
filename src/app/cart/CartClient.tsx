"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Trash2,
  ArrowLeft,
  Lock,
  Shield,
  Package,
  Leaf,
  Tag,
  ChevronRight,
  Sparkles,
  AlertCircle,
} from "lucide-react";
import { m, AnimatePresence } from "motion/react";
import { useCart } from "@/context/CartContext";
import { EmptyState, ProgressSteps } from "@/components/ui/Feedback";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyCartIllustration } from "@/components/illustrations";
import { Money, QuantityStepper, cartRowMotion } from "@/components/shop/CartDrawer";
import { CountUp, TicketStamp } from "@/components/motion/MicroAnimations";
import { useT, useLocale } from "@/lib/i18n/client";
import { localizedName } from "@/lib/i18n/content";

export interface ActiveCoupon {
  id: string;
  code: string;
  description?: string;
  discountType: "fixed" | "percentage";
  discountValue: number;
  minOrderValue?: number;
  status: "Active" | "Inactive";
}

// Coupons shown in the cart come only from the store (Admin > Coupons); none are hard-coded.
export const DEFAULT_ACTIVE_COUPONS: ActiveCoupon[] = [];

export function CartClient() {
  const t = useT();
  const locale = useLocale();
  const { cart, updateQuantity, removeWithUndo, subtotal, totalItems, calculateDelivery, freeShippingRemaining, freeShippingProgress } = useCart();

  const [couponCode, setCouponCode] = useState("");
  const [couponApplied, setCouponApplied] = useState(false);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [couponError, setCouponError] = useState("");
  const [validatingCoupon, setValidatingCoupon] = useState(false);
  const [availableCoupons, setAvailableCoupons] = useState<ActiveCoupon[]>(DEFAULT_ACTIVE_COUPONS);
  const [appliedCouponObj, setAppliedCouponObj] = useState<ActiveCoupon | null>(null);


  /* ── calculate totals ── */
  const calcSubtotal = subtotal;

  // null = the store hasn't set delivery charges yet (never guessed here)
  const deliveryCharge = calculateDelivery(calcSubtotal);
  const discount = couponApplied ? discountAmount : 0;
  const grandTotal = Math.max(0, calcSubtotal + (deliveryCharge ?? 0) - discount);

  /* ── Fetch active promotional coupons ── */
  useEffect(() => {
    let isMounted = true;
    fetch("/api/coupons")
      .then((res) => res.json())
      .then((data) => {
        if (isMounted && data.success && Array.isArray(data.coupons) && data.coupons.length > 0) {
          const active = data.coupons.filter((c: any) => c.status === "Active");
          if (active.length > 0) {
            setAvailableCoupons(active);
          }
        }
      })
      .catch((err) => console.error("Error fetching coupons:", err));
    return () => {
      isMounted = false;
    };
  }, []);

  /* ── Strict Coupon Revalidation on Cart/Subtotal Change ── */
  useEffect(() => {
    if (couponApplied && appliedCouponObj) {
      const minReq = appliedCouponObj.minOrderValue || 0;
      if (calcSubtotal < minReq) {
        const code = appliedCouponObj.code;
        setCouponApplied(false);
        setDiscountAmount(0);
        setAppliedCouponObj(null);
        setCouponError(
          t("cart.couponRemoved", { code, sub: calcSubtotal, min: minReq })
        );
        try {
          sessionStorage.removeItem("applied_coupon_code");
        } catch {}
      } else {
        // Recalculate discount dynamically (percentage or fixed up to subtotal)
        if (appliedCouponObj.discountType === "percentage") {
          const recalculated = Math.round((calcSubtotal * appliedCouponObj.discountValue) / 100);
          setDiscountAmount(recalculated);
        } else {
          setDiscountAmount(Math.min(calcSubtotal, appliedCouponObj.discountValue));
        }
      }
    }
  }, [calcSubtotal, couponApplied, appliedCouponObj]);

  const applyCouponByCode = async (codeToApply: string) => {
    const code = codeToApply.trim().toUpperCase();
    if (!code) return;

    setValidatingCoupon(true);
    setCouponError("");
    try {
      const itemsParam = cart
        .map((i) => `${encodeURIComponent(i.product.id)}:${i.quantity}:${encodeURIComponent(i.selectedWeight || i.product.weight || "Standard")}`)
        .join(",");
      const res = await fetch(`/api/coupons?code=${encodeURIComponent(code)}&subtotal=${calcSubtotal}&items=${itemsParam}`);
      const data = await res.json();
      if (data.success && data.valid) {
        setCouponApplied(true);
        setDiscountAmount(data.discount || 0);
        setCouponCode(code);
        setAppliedCouponObj(data.coupon || null);
        setCouponError("");
        try {
          sessionStorage.setItem("applied_coupon_code", code);
        } catch {}
      } else {
        setCouponApplied(false);
        setDiscountAmount(0);
        setAppliedCouponObj(null);
        setCouponError(data.error || t("cart.couponInvalid"));
        try {
          sessionStorage.removeItem("applied_coupon_code");
        } catch {}
      }
    } catch {
      setCouponError(t("cart.couponFail"));
    } finally {
      setValidatingCoupon(false);
    }
  };

  const handleCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    applyCouponByCode(couponCode);
  };

  const handleRemoveCoupon = () => {
    setCouponApplied(false);
    setDiscountAmount(0);
    setCouponCode("");
    setAppliedCouponObj(null);
    setCouponError("");
    try {
      sessionStorage.removeItem("applied_coupon_code");
    } catch {}
  };

  const isEmpty = cart.length === 0;

  return (
    <section className="py-8 sm:py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* ── Breadcrumb ── */}
        <div className="flex items-center gap-2 text-xs text-stone-500 mb-6">
          <Link href="/" className="hover:text-[#0284C7] transition-colors">
            {t("cart.home")}
          </Link>
          <ChevronRight className="w-3 h-3" />
          <span className="text-[#0284C7] font-semibold">{t("cart.title")}</span>
        </div>

        {/* ── Step Indicator ── */}
        <ProgressSteps
          className="mb-8"
          current={0}
          steps={[{ label: t("cart.stepCart") }, { label: t("cart.stepDelivery") }, { label: t("cart.stepPayment") }]}
        />

        {/* ── Page Header ── */}
        <div className="mb-10">
          <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold text-[#0F2942] tracking-tight">
            {t("cart.title")}
          </h1>
          <p className="text-stone-500 text-sm mt-1.5">
            {t("cart.sub")}
          </p>
        </div>

        {isEmpty ? (
          /* ── Empty Cart ── */
          <div className="bg-white rounded-3xl px-6 py-10 sm:p-12 max-w-xl mx-auto border border-stone-100 shadow-card">
            <EmptyState
              illustration={<EmptyCartIllustration size="md" />}
              title={t("cart.empty")}
              actions={<ButtonLink href="/shop">{t("cart.continue")}</ButtonLink>}
            >
              {t("cart.emptyText")}
            </EmptyState>
          </div>
        ) : (
          /* ── Cart Content Grid ── */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* ═══════ LEFT: Cart Items ═══════ */}
            <div className="lg:col-span-7 space-y-5">
              {/* ── Cart lines: one list, columns on md+, stacked on mobile ── */}
              <div className="bg-white rounded-2xl border border-stone-100 shadow-card overflow-hidden">
                <div
                  className="hidden md:grid grid-cols-[minmax(0,1fr)_80px_150px_120px] gap-4 bg-[#F4FAFF] border-b border-stone-100 px-6 py-3.5 text-xs font-semibold text-[#0284C7] uppercase tracking-wider"
                  aria-hidden="true"
                >
                  <span>{t("cart.product")}</span>
                  <span className="text-center">{t("cart.price")}</span>
                  <span className="text-center">{t("cart.quantity")}</span>
                  <span className="text-right pr-8">{t("cart.total")}</span>
                </div>
                <ul className="divide-y divide-stone-100" aria-label={t("cart.items")}>
                  <AnimatePresence initial={false}>
                    {cart.map((item) => {
                      const itemWeight = item.selectedWeight || item.product.weight || "Standard";
                      const itemKey = `${item.product.id}-${itemWeight}`;
                      const name = localizedName(item.product, locale);
                      const stepper = (
                        <QuantityStepper
                          quantity={item.quantity}
                          stock={item.product.stock}
                          name={name}
                          onChange={(q) => updateQuantity(item.product.id, q, itemWeight)}
                          onRemove={() => removeWithUndo(item.product.id, itemWeight)}
                        />
                      );
                      const removeButton = (
                        <button
                          type="button"
                          onClick={() => removeWithUndo(item.product.id, itemWeight)}
                          className="w-11 h-11 shrink-0 flex items-center justify-center text-stone-400 hover:text-[#0284C7] rounded-lg hover:bg-[#E0F2FE] transition-colors duration-fast"
                          aria-label={t("cart.removeName", { name })}
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      );
                      return (
                        <m.li
                          key={itemKey}
                          {...cartRowMotion}
                          className="bg-white p-3 sm:p-4 md:px-6 md:py-5 flex gap-3 sm:gap-4 md:grid md:grid-cols-[minmax(0,1fr)_80px_150px_120px] md:items-center"
                        >
                          {/* Product cell (image always; text on md+) */}
                          <div className="flex items-center gap-4 min-w-0">
                            <div className="relative w-20 h-20 rounded-xl overflow-hidden bg-cream-50 border border-stone-100 shrink-0">
                              <Image src={item.product.image} alt={name} fill className="object-cover" sizes="80px" />
                            </div>
                            <div className="min-w-0 hidden md:block">
                              <p className="text-xs text-[#0284C7] font-semibold tracking-wider uppercase mb-0.5">
                                Buddy Craftwork
                              </p>
                              <Link
                                href={`/product/${item.product.slug}`}
                                className="font-serif font-bold text-sm text-[#0F2942] hover:text-[#0284C7] transition-colors line-clamp-2"
                              >
                                {name}
                              </Link>
                              <p className="text-xs text-stone-500 mt-0.5">{itemWeight}</p>
                              {item.product.badge && (
                                <span className="inline-flex items-center gap-0.5 mt-2 px-2 py-0.5 rounded-full bg-[#E0F2FE] text-[#0284C7] text-xs font-semibold">
                                  <Leaf className="w-2.5 h-2.5" aria-hidden="true" />
                                  {item.product.badge}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Mobile body */}
                          <div className="flex-1 min-w-0 md:hidden">
                            <div className="flex items-start justify-between gap-1">
                              <Link
                                href={`/product/${item.product.slug}`}
                                className="font-serif font-bold text-sm text-[#0F2942] line-clamp-2 break-words pt-1"
                              >
                                {name}
                              </Link>
                              <span className="-mt-1 -mr-1">{removeButton}</span>
                            </div>
                            <p className="text-xs text-stone-500">
                              {itemWeight} · <Money value={item.product.price} /> {t("cart.each")}
                            </p>
                            <div className="flex items-end justify-between mt-2 gap-2 flex-wrap">
                              <Money value={item.product.price * item.quantity} className="font-bold text-base text-[#0284C7] pb-2.5" />
                              {stepper}
                            </div>
                          </div>

                          {/* Desktop columns */}
                          <Money value={item.product.price} className="hidden md:block text-center font-bold text-sm text-[#0F2942]" />
                          <div className="hidden md:flex justify-center">{stepper}</div>
                          <div className="hidden md:flex items-center justify-end gap-1">
                            <Money value={item.product.price * item.quantity} className="font-bold text-sm text-[#0284C7]" />
                            {removeButton}
                          </div>
                        </m.li>
                      );
                    })}
                  </AnimatePresence>
                </ul>
              </div>

              {/* ── Available Offers & Coupons Section ── */}
              <div className="bg-[#f9faf7] border border-brand-cream200/90 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#0284C7]" />
                    <h3 className="font-semibold text-sm text-[#0F2942]">
                      {t("cart.offers")}
                    </h3>
                  </div>
                  {availableCoupons.length > 0 && (
                    <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-brand-primaryLight text-[#0284C7]">
                      {availableCoupons.length} Active
                    </span>
                  )}
                </div>

                {/* Coupons list */}
                {availableCoupons.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {availableCoupons.map((coupon) => {
                      const isCurrentlyApplied = couponApplied && (couponCode === coupon.code || appliedCouponObj?.code === coupon.code);
                      const minReq = coupon.minOrderValue || 0;
                      const isEligible = calcSubtotal >= minReq;
                      const diff = Math.ceil(minReq - calcSubtotal);

                      return (
                        <div
                          key={coupon.id}
                          className={`rounded-xl border p-3 flex flex-col justify-between transition-all ${
                            isCurrentlyApplied
                              ? "bg-brand-primaryLight border-[#0284C7] ring-2 ring-[#0284C7]/20 shadow-sm"
                              : isEligible
                              ? "bg-white border-brand-cream200 hover:border-[#0284C7]/60 hover:shadow-sm"
                              : "bg-white/70 border-stone-200 opacity-85"
                          }`}
                        >
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-mono font-bold text-xs bg-brand-primaryLight text-[#0284C7] px-2 py-0.5 rounded border border-brand-cream200">
                                {coupon.code}
                              </span>
                              <span className="text-xs font-bold text-[#0F2942]">
                                {coupon.discountType === "percentage"
                                  ? t("cart.offPct", { n: coupon.discountValue })
                                  : t("cart.offAmt", { n: coupon.discountValue })}
                              </span>
                            </div>
                            <p className="text-xs text-stone-600 line-clamp-2">
                              {coupon.description || t("cart.offerAbove", { n: minReq })}
                            </p>
                          </div>

                          <div className="mt-3 pt-2 border-t border-stone-100 flex items-center justify-between gap-2">
                            {minReq > 0 ? (
                              <span className="text-xs">
                                {isEligible ? (
                                  <span className="text-brand-primary font-semibold">{t("cart.eligible")}</span>
                                ) : (
                                  <span className="text-amber-700 font-medium">
                                    {t("cart.addMore", { n: diff })}
                                  </span>
                                )}
                              </span>
                            ) : (
                              <span className="text-xs text-brand-primary font-semibold">{t("cart.noMin")}</span>
                            )}

                            {isCurrentlyApplied ? (
                              <button
                                type="button"
                                onClick={handleRemoveCoupon}
                                className="text-xs font-bold text-red-600 hover:text-red-700 hover:underline px-2 py-1 cursor-pointer"
                              >
                                {t("cart.remove")}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => applyCouponByCode(coupon.code)}
                                disabled={validatingCoupon || !isEligible}
                                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition ${
                                  isEligible
                                    ? "bg-[#0284C7] hover:bg-[#0369A1] text-white shadow-sm cursor-pointer"
                                    : "bg-stone-100 text-stone-400 cursor-not-allowed"
                                }`}
                                title={!isEligible ? t("cart.cartAtLeast", { n: minReq }) : t("cart.applyCoupon")}
                              >
                                {isEligible ? t("cart.apply") : t("cart.minAmt", { n: minReq })}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-stone-500">{t("cart.noCoupons")}</p>
                )}

                {/* Manual Coupon Input / Active Banner */}
                <div className="pt-3 border-t border-brand-cream200/70">
                  {couponApplied ? (
                    <div className="flex items-center justify-between bg-brand-primaryLight/70 border border-brand-gold rounded-xl px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <TicketStamp />
                        <p className="text-xs font-semibold text-[#0284C7]" aria-live="polite">
                          {t("cart.couponApplied", { code: couponCode.toUpperCase() })}{" "}
                          <strong className="text-sm">
                            <CountUp value={discountAmount} prefix="₹" />
                          </strong>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleRemoveCoupon}
                        className="text-xs font-bold text-red-600 hover:text-red-700 underline shrink-0 ml-2 cursor-pointer"
                      >
                        {t("cart.remove")}
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleCoupon} className="flex gap-2 w-full">
                      <div className="relative flex-1">
                        <Tag className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" />
                        <input
                          type="text"
                          value={couponCode}
                          onChange={(e) => {
                            setCouponCode(e.target.value.toUpperCase());
                            setCouponError("");
                          }}
                          placeholder={t("cart.couponPh")}
                          className="w-full pl-9 pr-4 py-2.5 min-h-[44px] rounded-xl border border-stone-200 bg-white text-xs font-mono font-bold uppercase focus:outline-none focus:ring-2 focus:ring-[#0284C7]/30 focus:border-[#0284C7] transition-all"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={validatingCoupon || !couponCode.trim()}
                        className="px-5 py-2.5 min-h-[44px] rounded-xl bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-50 text-white text-xs font-bold transition-colors shadow-sm flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        {validatingCoupon ? t("cart.checking") : t("cart.apply")}
                      </button>
                    </form>
                  )}

                  {couponError && (
                    <p className="text-xs text-red-600 font-medium mt-2 flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      {couponError}
                    </p>
                  )}
                </div>
              </div>

              {/* Continue shopping link */}
              <div>
                <Link
                  href="/shop"
                  className="inline-flex items-center gap-1.5 text-sm text-[#0284C7] font-semibold hover:text-[#0369A1] transition-colors group"
                >
                  <ArrowLeft className="w-4 h-4 [@media(hover:hover)]:group-hover:-translate-x-1 transition-transform duration-fast" aria-hidden="true" />
                  {t("cart.continue")}
                </Link>
              </div>
            </div>

            {/* ═══════ RIGHT: Order Summary ═══════ */}
            <div className="lg:col-span-5">
              <div className="bg-white rounded-2xl border border-stone-100 shadow-card p-6 sm:p-8 lg:sticky lg:top-28 space-y-5">
                <h2 className="font-serif text-xl font-bold text-[#0F2942]">
                  {t("cart.summary")}
                </h2>

                {/* Line items */}
                <div className="space-y-3 text-sm">
                  <div className="flex justify-between text-stone-600">
                    <span>
                      {t(totalItems === 1 ? "cart.subtotalItem" : "cart.subtotalItems", { n: totalItems })}
                    </span>
                    <Money value={calcSubtotal} className="font-semibold text-[#0F2942]" />
                  </div>
                  <div className="flex justify-between text-stone-600">
                    <span>{t("cart.deliveryCharges")}</span>
                    <span
                      className={`font-semibold ${
                        deliveryCharge === 0 ? "text-[#0284C7]" : "text-[#0F2942]"
                      }`}
                    >
                      {deliveryCharge === null ? <span className="text-stone-500 font-medium">{t("cart.notSet")}</span> : deliveryCharge === 0 ? t("cart.free") : <Money value={deliveryCharge} />}
                    </span>
                  </div>
                  {freeShippingRemaining > 0 && (
                    <div className="rounded-xl bg-[#F4FAFF] border border-[#CFE7FA] px-3 py-2.5" role="status">
                      <p className="text-xs text-stone-700">
                        {t("cart.addForFree", { amount: `₹${freeShippingRemaining.toLocaleString("en-IN")}` })}
                      </p>
                      <div className="mt-2 h-1.5 rounded-full bg-[#CFE7FA] overflow-hidden" aria-hidden="true">
                        <div className="h-full rounded-full bg-[#0284C7]" style={{ width: `${freeShippingProgress}%` }} />
                      </div>
                    </div>
                  )}
                  {couponApplied && (
                    <div className="flex justify-between text-[#0284C7]">
                      <span className="font-semibold flex items-center gap-1">
                        <Tag className="w-3.5 h-3.5" /> {t("cart.discount", { code: couponCode })}
                      </span>
                      <span className="font-bold">
                        − <Money value={discount} />
                      </span>
                    </div>
                  )}

                  <div className="border-t border-stone-100 pt-3 flex justify-between items-baseline" aria-live="polite">
                    <span className="font-bold text-base text-[#0F2942]">
                      {t("cart.total")}
                    </span>
                    <Money value={grandTotal} className="font-bold text-2xl text-[#0F2942]" />
                  </div>
                </div>

                {/* Checkout button */}
                <Link
                  href={couponApplied && couponCode ? `/checkout?coupon=${encodeURIComponent(couponCode)}` : "/checkout"}
                  className="w-full py-4 min-h-[52px] rounded-full bg-[#0284C7] [@media(hover:hover)]:hover:bg-[#0369A1] text-white font-semibold text-sm transition-colors duration-fast shadow-md flex items-center justify-center gap-2"
                >
                  <Lock className="w-4 h-4" />
                  <span>{t("cart.checkout")}</span>
                  <ChevronRight className="w-4 h-4" />
                </Link>

                {/* Secure badge */}
                <div className="flex items-center justify-center gap-2 text-[#736C66] text-xs">
                  <Shield className="w-3.5 h-3.5" />
                  <span>{t("cart.secure")}</span>
                </div>

                {/* Payment methods */}
                <div className="pt-3 border-t border-stone-100">
                  <p className="text-xs text-stone-500 mb-3 font-medium">
                    {t("cart.weAccept")}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {["UPI", "VISA", "Mastercard", "RuPay", "Net Banking"].map(
                      (method) => (
                        <span
                          key={method}
                          className="px-3 py-1.5 rounded-lg border border-stone-200 text-xs font-bold text-stone-600 bg-stone-50/80"
                        >
                          {method === "Net Banking" ? t("cart.netBanking") : method}
                        </span>
                      )
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── Trust Bar ── */}
        {!isEmpty && (
          <div className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              {
                icon: Package,
                title: t("cart.packed"),
                desc: t("cart.packedDesc"),
              },
              {
                icon: Sparkles,
                title: t("cart.help"),
                desc: t("cart.helpDesc"),
              },
              {
                icon: Shield,
                title: t("cart.securePay"),
                desc: t("cart.securePayDesc"),
              },
            ].map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="flex items-center gap-4 bg-white rounded-2xl border border-stone-100 px-6 py-5 shadow-subtle"
              >
                <div className="w-11 h-11 rounded-full bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-bold text-sm text-[#0F2942]">{title}</p>
                  <p className="text-xs text-stone-500">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
