"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { m, AnimatePresence } from "motion/react";
import { X, Plus, Minus, Trash2, ShoppingBag, ArrowRight, ShieldCheck } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { AnimatedNumber, EmptyState } from "@/components/ui/Feedback";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyCartIllustration } from "@/components/illustrations";
import { DURATION, EASE, SPRING } from "@/lib/motion";
import { DeliveryBikeMeter } from "@/components/motion/MicroAnimations";
import { useT, useLocale } from "@/lib/i18n/client";
import { localizedName } from "@/lib/i18n/content";

/* ───────────── Shared cart helpers (also used by the cart and checkout pages) ───────────── */

/** Indian-rupee formatter that keeps paise only when the final value really has them. */
function inr(target: number) {
  const digits = Number.isInteger(target) ? 0 : 2;
  return (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: digits })}`;
}

/** Money that tweens to its new value (≤ 300 ms) and always ends on the exact amount. */
export function Money({ value, className = "" }: { value: number; className?: string }) {
  return <AnimatedNumber value={value} format={inr(value)} className={className} />;
}

/**
 * Quantity stepper with 44 px targets. "−" at quantity 1 removes the line (the caller passes an
 * undo-able remove). "+" is disabled at the stock the store reports, with the reason shown.
 */
export function QuantityStepper({
  quantity,
  stock,
  name,
  onChange,
  onRemove,
  disabled = false,
  className = "",
}: {
  quantity: number;
  stock?: number | null;
  name: string;
  onChange: (next: number) => void;
  onRemove: () => void;
  disabled?: boolean;
  className?: string;
}) {
  const t = useT();
  const atMax = typeof stock === "number" && quantity >= stock;
  const reasonId = `qty-max-${useId()}`;
  return (
    <div className={`flex flex-col items-end ${className}`}>
      <div className="inline-flex items-center border border-stone-200 rounded-xl bg-white overflow-hidden">
        <button
          type="button"
          onClick={() => (quantity <= 1 ? onRemove() : onChange(quantity - 1))}
          disabled={disabled}
          className="w-11 h-11 flex items-center justify-center text-stone-600 hover:bg-stone-100 hover:text-[#0284C7] transition-colors duration-fast disabled:opacity-40 disabled:cursor-not-allowed"
          aria-label={quantity <= 1 ? t("drawer.removeName", { name }) : t("drawer.decName", { name })}
        >
          {quantity <= 1 ? <Trash2 className="w-4 h-4" aria-hidden="true" /> : <Minus className="w-4 h-4" aria-hidden="true" />}
        </button>
        <span className="min-w-[2rem] text-center text-sm font-bold text-[#0F2942]">
          <span className="sr-only">{t("drawer.qty")} </span>
          <AnimatedNumber value={quantity} />
        </span>
        <button
          type="button"
          onClick={() => onChange(quantity + 1)}
          disabled={disabled || atMax}
          aria-describedby={atMax ? reasonId : undefined}
          className="w-11 h-11 flex items-center justify-center text-stone-600 hover:bg-stone-100 hover:text-[#0284C7] transition-colors duration-fast disabled:opacity-40 disabled:cursor-not-allowed"
          aria-label={t("drawer.incName", { name })}
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
      {atMax && (
        <p id={reasonId} className="text-xs text-status-warning font-medium mt-1 animate-enter">
          Only {stock} available
        </p>
      )}
    </div>
  );
}

/** Row collapse used by every cart list: fades and folds its height when removed. */
export const cartRowMotion = {
  layout: true,
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: { duration: DURATION.base, ease: EASE.entrance } },
  exit: { opacity: 0, x: -24, transition: { duration: DURATION.fast, ease: EASE.exit } },
  transition: SPRING.gentle,
} as const;

/* ───────────── Drawer ───────────── */

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** true at ≥ 640 px (Tailwind `sm`): the drawer slides from the right; below it is a bottom sheet. */
function useIsSmUp() {
  const [smUp, setSmUp] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 640px)");
    const update = () => setSmUp(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return smUp;
}

export const CartDrawer: React.FC = () => {
  const t = useT();
  const locale = useLocale();
  const {
    cart,
    isCartOpen,
    closeCart,
    updateQuantity,
    removeWithUndo,
    subtotal,
    totalItems,
    deliveryCharge,
    freeShippingRemaining,
    freeShippingProgress,
    freeShippingThreshold,
  } = useCart();

  const smUp = useIsSmUp();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  // closeCart is a new function on every provider render; keep the latest in a ref so the
  // open/close effect below runs only when the drawer actually opens or closes.
  const latestClose = useRef(closeCart);
  useEffect(() => {
    latestClose.current = closeCart;
  }, [closeCart]);

  // Focus in on open, back to the trigger on close; Esc closes; Tab stays inside; body scroll locked.
  useEffect(() => {
    if (!isCartOpen) return;
    triggerRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const raf = requestAnimationFrame(() => closeRef.current?.focus());

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        latestClose.current();
        return;
      }
      if (e.key !== "Tab" || !panelRef.current) return;
      const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !panelRef.current.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !panelRef.current.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);

    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      const trigger = triggerRef.current;
      if (trigger && document.contains(trigger)) trigger.focus();
    };
  }, [isCartOpen]);

  const panelMotion = smUp
    ? { initial: { x: "100%" }, animate: { x: 0 }, exit: { x: "100%" } }
    : { initial: { y: "100%" }, animate: { y: 0 }, exit: { y: "100%" } };

  return (
    <AnimatePresence>
      {isCartOpen && (
        <div key="cart-drawer" className="fixed inset-0 z-50 overflow-hidden">
          {/* Backdrop */}
          <m.div
            className="absolute inset-0 bg-forest-950/40 backdrop-blur-sm"
            onClick={closeCart}
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: DURATION.base, ease: EASE.standard } }}
            exit={{ opacity: 0, transition: { duration: DURATION.fast, ease: EASE.exit } }}
          />

          <m.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label={t("drawer.title")}
            initial={panelMotion.initial}
            animate={{ ...panelMotion.animate, transition: { duration: DURATION.base, ease: EASE.entrance } }}
            exit={{ ...panelMotion.exit, transition: { duration: DURATION.fast, ease: EASE.exit } }}
            className="absolute bg-white shadow-2xl flex flex-col inset-x-0 bottom-0 max-h-[88dvh] rounded-t-3xl pb-[env(safe-area-inset-bottom)] sm:inset-x-auto sm:inset-y-0 sm:right-0 sm:max-h-none sm:w-[420px] sm:max-w-full sm:rounded-none sm:pb-0"
          >
            {/* Grab handle (visual cue for the bottom sheet) */}
            <div className="sm:hidden flex justify-center pt-2" aria-hidden="true">
              <span className="w-10 h-1 rounded-full bg-stone-300" />
            </div>

            {/* Header */}
            <div className="px-5 py-4 sm:p-5 border-b border-stone-100 flex items-center justify-between bg-cream-50/50 sm:rounded-none rounded-t-3xl">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-forest-50 flex items-center justify-center text-forest-800">
                  <ShoppingBag className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="font-serif font-bold text-lg text-forest-900">{t("drawer.yours")}</h2>
                  <p className="text-xs text-stone-500 font-medium">
                    {t(totalItems === 1 ? "drawer.item" : "drawer.items", { n: totalItems })}
                  </p>
                </div>
              </div>
              <button
                ref={closeRef}
                type="button"
                onClick={closeCart}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-stone-500 hover:text-stone-800 hover:bg-stone-100 transition-colors duration-fast"
                aria-label={t("drawer.close")}
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* Free-shipping meter: derived from the store's shipping settings and the real subtotal */}
            {cart.length > 0 && freeShippingThreshold > 0 && (
              <div className="bg-sage-50/80 px-5 py-3 border-b border-brand-primaryLight/60">
                <p className="text-xs mb-1.5" aria-live="polite">
                  {freeShippingRemaining > 0 ? (
                    <span className="text-stone-600 font-medium">
                      <span className="text-brand-primary font-semibold">{t("cart.addForFree", { amount: `₹${freeShippingRemaining.toLocaleString("en-IN")}` })}</span>
                    </span>
                  ) : (
                    <span className="text-brand-primary font-semibold flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                      {t("drawer.youHaveFree")}
                    </span>
                  )}
                </p>
                <div
                  role="progressbar"
                  aria-label={t("drawer.progress")}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(freeShippingProgress)}
                >
                  <DeliveryBikeMeter progress={freeShippingProgress} remaining={freeShippingRemaining} />
                </div>
              </div>
            )}

            {/* Items */}
            <div className="flex-1 overflow-y-auto overscroll-contain p-5">
              {cart.length === 0 ? (
                <EmptyState
                  className="py-6"
                  illustration={<EmptyCartIllustration size="md" />}
                  title={t("cart.empty")}
                  actions={
                    <span onClick={closeCart}>
                      <ButtonLink href="/shop">{t("cart.continue")}</ButtonLink>
                    </span>
                  }
                >
                  {t("cart.emptyShort")}
                </EmptyState>
              ) : (
                <ul className="space-y-3">
                  <AnimatePresence initial={false}>
                    {cart.map((item) => {
                      const itemWeight = item.selectedWeight || item.product.weight || "Standard";
                      const itemKey = `${item.product.id}-${itemWeight}`;
                      const name = localizedName(item.product, locale);
                      return (
                        <m.li
                          key={itemKey}
                          {...cartRowMotion}
                          className="flex gap-3.5 p-3 rounded-2xl bg-stone-50/70 border border-stone-100"
                        >
                          <div className="relative w-20 h-20 rounded-xl overflow-hidden bg-white shrink-0 border border-stone-100">
                            <Image src={item.product.image} alt={name} fill className="object-cover" sizes="80px" />
                          </div>

                          <div className="flex-1 min-w-0 flex flex-col justify-between">
                            <div>
                              <Link
                                href={`/product/${item.product.slug}`}
                                onClick={closeCart}
                                className="font-serif font-semibold text-sm text-stone-900 hover:text-brand-primaryDark transition-colors line-clamp-2"
                              >
                                {name}
                              </Link>
                              <p className="text-xs text-stone-500 mt-0.5 font-medium">{itemWeight}</p>
                            </div>

                            <div className="flex items-end justify-between gap-2 pt-2">
                              <Money value={item.product.price * item.quantity} className="font-bold text-sm text-forest-900 pb-3" />
                              <QuantityStepper
                                quantity={item.quantity}
                                stock={item.product.stock}
                                name={name}
                                onChange={(q) => updateQuantity(item.product.id, q, itemWeight)}
                                onRemove={() => removeWithUndo(item.product.id, itemWeight)}
                              />
                            </div>
                          </div>
                        </m.li>
                      );
                    })}
                  </AnimatePresence>
                </ul>
              )}
            </div>

            {/* Footer */}
            {cart.length > 0 && (
              <div className="p-5 border-t border-stone-100 bg-cream-50/60 space-y-3.5">
                <div className="space-y-1.5 text-sm">
                  <div className="flex justify-between text-stone-600">
                    <span>{t("c.subtotal")}</span>
                    <Money value={subtotal} className="font-semibold text-stone-900" />
                  </div>
                  <div className="flex justify-between text-stone-600">
                    <span>{t("cart.delivery")}</span>
                    <span className="font-semibold text-brand-primary">
                      {deliveryCharge === null ? <span className="text-stone-500 font-medium">{t("cart.notSet")}</span> : deliveryCharge === 0 ? t("cart.free") : <Money value={deliveryCharge} />}
                    </span>
                  </div>
                  <div className="border-t border-stone-200/60 pt-2 flex justify-between font-bold text-base text-forest-950" aria-live="polite">
                    <span>{t("c.total")}</span>
                    <Money value={subtotal + (deliveryCharge ?? 0)} />
                  </div>
                </div>

                <Link
                  href="/cart"
                  onClick={closeCart}
                  className="w-full min-h-[48px] px-6 rounded-full bg-[#0284C7] [@media(hover:hover)]:hover:bg-[#0369A1] text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors duration-fast group"
                >
                  <span>{t("drawer.review")}</span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-fast [@media(hover:hover)]:group-hover:translate-x-1" aria-hidden="true" />
                </Link>
              </div>
            )}
          </m.div>
        </div>
      )}
    </AnimatePresence>
  );
};
