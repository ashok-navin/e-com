"use client";

import React, { useState, useEffect, useId, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { X, Star, CheckCircle, ShoppingBag, ArrowRight, Minus, Plus } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { Product } from "@/types";
import { useCart } from "@/context/CartContext";
import { Button } from "@/components/ui/Button";
import { WishlistHeart } from "@/components/ui/WishlistHeart";
import { DURATION, EASE } from "@/lib/motion";
import { isProductOutOfStock, useAddToCartFeedback } from "./ProductCard";
import { useT, useLocale } from "@/lib/i18n/client";
import { localizedName, localizedDescription } from "@/lib/i18n/content";

const FOCUSABLE = 'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])';

export const QuickViewModal: React.FC = () => {
  const { quickViewProduct, closeQuickView } = useCart();
  return (
    <AnimatePresence>
      {quickViewProduct && (
        <QuickViewDialog key={quickViewProduct.id} product={quickViewProduct} onClose={closeQuickView} />
      )}
    </AnimatePresence>
  );
};

function QuickViewDialog({ product, onClose }: { product: Product; onClose: () => void }) {
  const t = useT();
  const locale = useLocale();
  const { addToCart } = useCart();
  const titleId = useId();
  const reasonId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const [quantity, setQuantity] = useState(1);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  const variantList =
    product.variants && product.variants.length > 0
      ? product.variants
      : [{ size: product.weight || "Standard", price: product.price }];
  const [selectedVariant, setSelectedVariant] = useState(variantList[0]);

  const currentPrice = selectedVariant?.price || product.price;
  const isOutOfStock = isProductOutOfStock(product);
  const displayName = localizedName(product, locale);
  const { state, lineQty, markAttempt } = useAddToCartFeedback(product.id, selectedVariant.size);

  // Focus management: move focus in, trap Tab, close on Esc, return focus to the opener
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    panel?.querySelector<HTMLElement>("[data-autofocus]")?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeRef.current();
        return;
      }
      if (e.key !== "Tab" || !panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      if (opener && document.contains(opener)) opener.focus();
    };
  }, []);

  const handleAdd = (e?: React.MouseEvent) => {
    if (isOutOfStock) return;
    markAttempt();
    addToCart({ ...product, price: currentPrice, weight: selectedVariant.size }, quantity, selectedVariant.size, e);
  };

  const stepBtn =
    "w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center transition-colors duration-fast text-stone-600 hover:bg-stone-200/50 disabled:text-stone-300 disabled:cursor-not-allowed disabled:hover:bg-transparent";

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      {/* Backdrop */}
      <m.div
        className="fixed inset-0 bg-forest-950/50 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: { duration: DURATION.base, ease: EASE.entrance } }}
        exit={{ opacity: 0, transition: { duration: DURATION.fast, ease: EASE.exit } }}
      />

      <div className="min-h-full px-3 sm:px-4 flex items-center justify-center py-6 sm:py-12 pointer-events-none">
        <m.div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1, transition: { duration: DURATION.base, ease: EASE.entrance } }}
          exit={{ opacity: 0, scale: 0.96, transition: { duration: DURATION.fast, ease: EASE.exit } }}
          className="pointer-events-auto w-full max-w-3xl bg-white rounded-3xl text-left overflow-hidden shadow-2xl border border-brand-primaryLight relative"
        >
          <button
            type="button"
            onClick={onClose}
            data-autofocus
            className="absolute top-3 right-3 sm:top-4 sm:right-4 z-10 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-white/90 hover:bg-white text-stone-500 hover:text-stone-800 shadow-sm transition-colors duration-fast"
            aria-label={t("qv.close")}
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>

          <div className="grid grid-cols-1 md:grid-cols-2">
            {/* Image section */}
            <div className="relative aspect-[4/3] md:aspect-auto md:min-h-[340px] bg-[#F4FAFF] overflow-hidden">
              <Image
                src={product.image}
                alt={displayName}
                fill
                className="object-cover object-center"
                sizes="(max-width: 768px) 100vw, 50vw"
              />
              {isOutOfStock ? (
                <span className="absolute top-4 left-4 bg-stone-700/90 text-white text-xs font-semibold px-2.5 py-1 rounded-full uppercase tracking-wider shadow-sm">
                  {t("c.outOfStock")}
                </span>
              ) : product.offerBadge ? (
                <span className="absolute top-4 left-4 bg-[#0284C7] text-white text-xs font-semibold px-2.5 py-1 rounded-full uppercase tracking-wider">
                  {product.offerBadge}
                </span>
              ) : null}
            </div>

            {/* Content section */}
            <div className="p-6 md:p-8 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-xs font-semibold text-brand-primaryDark uppercase tracking-wider">
                    {product.category}
                  </span>
                  {product.reviewCount > 0 && (
                    <>
                      <span className="text-stone-300" aria-hidden="true">•</span>
                      <div className="flex items-center text-amber-500 text-xs">
                        <Star className="w-3.5 h-3.5 fill-current mr-1" aria-hidden="true" />
                        <span className="font-semibold text-stone-700">{product.rating}</span>
                        <span className="text-stone-400 ml-1">({product.reviewCount})</span>
                      </div>
                    </>
                  )}
                </div>

                <h3 id={titleId} className="font-serif text-2xl font-bold text-forest-950 mb-1 pr-10">
                  {displayName}
                </h3>
                <p className="text-xs text-stone-500 font-medium mb-2">{t("qv.packSize", { size: selectedVariant.size })}</p>

                {variantList.length > 1 && (
                  <div className="mb-4">
                    <p className="block text-xs font-semibold text-stone-600 uppercase tracking-wider mb-1.5">
                      {t("qv.variant")}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {variantList.map((v) => (
                        <button
                          key={v.size}
                          type="button"
                          aria-pressed={selectedVariant.size === v.size}
                          onClick={() => setSelectedVariant(v)}
                          className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors duration-fast ${
                            selectedVariant.size === v.size
                              ? "border-[#0284C7] bg-[#E0F2FE] text-[#0284C7] ring-1 ring-[#0284C7]"
                              : "border-stone-200 bg-white text-stone-600 hover:border-stone-300"
                          }`}
                        >
                          {v.size} {v.price ? `(₹${v.price})` : ""}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-baseline gap-3 mb-4">
                  <span className="text-2xl font-bold text-forest-900">₹{currentPrice}</span>
                  {product.originalPrice && product.originalPrice > product.price && (
                    <span className="text-sm text-[#736C66] line-through">₹{product.originalPrice}</span>
                  )}
                  <span className="text-xs font-semibold text-brand-primary bg-brand-primaryLight px-2 py-0.5 rounded-md">
                    {t("qv.taxes")}
                  </span>
                </div>

                <p className="text-xs text-stone-600 leading-relaxed mb-4 line-clamp-3">{localizedDescription(product, locale)}</p>

                {product.benefits && (
                  <div className="space-y-1.5 mb-6">
                    {product.benefits.slice(0, 3).map((benefit, idx) => (
                      <div key={idx} className="flex items-center gap-2 text-xs text-stone-700">
                        <CheckCircle className="w-3.5 h-3.5 text-brand-primary shrink-0" aria-hidden="true" />
                        <span>{benefit}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-3 pt-4 border-t border-stone-100">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <div className="flex items-center justify-between sm:justify-start gap-3">
                    <div
                      className="flex items-center border border-stone-200 rounded-xl overflow-hidden bg-stone-50"
                      role="group"
                      aria-label={t("pd.quantity")}
                    >
                      <button
                        type="button"
                        disabled={isOutOfStock || quantity <= 1}
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        className={stepBtn}
                        aria-label={t("c.decQty")}
                      >
                        <Minus className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <span
                        className={`px-2 font-semibold text-sm tabular-nums ${isOutOfStock ? "text-[#736C66]" : "text-stone-800"}`}
                        aria-live="polite"
                      >
                        {quantity}
                      </span>
                      <button
                        type="button"
                        disabled={isOutOfStock}
                        onClick={() => setQuantity((q) => q + 1)}
                        className={stepBtn}
                        aria-label={t("c.incQty")}
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>

                    <WishlistHeart
                      productId={product.id}
                      productName={displayName}
                      productImage={product.image}
                      className="sm:hidden shrink-0"
                    />
                  </div>

                  {isOutOfStock ? (
                    <div className="flex-1">
                      <Button
                        variant="secondary"
                        size="lg"
                        fullWidth
                        aria-disabled="true"
                        aria-describedby={reasonId}
                        onClick={(e) => e.preventDefault()}
                        className="opacity-60 cursor-not-allowed active:!scale-100 !text-sm"
                      >
                        {t("c.addToCart")}
                      </Button>
                      <p id={reasonId} className="mt-1 text-xs font-semibold text-stone-500 text-center">
                        {t("c.outOfStock")}
                      </p>
                    </div>
                  ) : (
                    <Button
                      variant="dark"
                      size="lg"
                      state={state}
                      successLabel={t("pd.addedTick")}
                      icon={<ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />}
                      onClick={handleAdd}
                      className="flex-1 !text-sm"
                    >
                      {lineQty > 0 ? t("pd.addMore") : t("qv.addPrice", { amount: currentPrice * quantity })}
                    </Button>
                  )}

                  <WishlistHeart
                    productId={product.id}
                    productName={displayName}
                    productImage={product.image}
                    className="hidden sm:flex shrink-0"
                  />
                </div>

                <Link
                  href={`/product/${product.slug}`}
                  onClick={onClose}
                  className="w-full min-h-[44px] text-center text-xs font-semibold text-forest-800 hover:text-brand-primary py-1 flex items-center justify-center gap-1"
                >
                  <span>{t("qv.specs")}</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </m.div>
      </div>
    </div>
  );
}
