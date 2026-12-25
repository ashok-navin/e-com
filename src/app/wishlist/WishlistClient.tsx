"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Heart, ShoppingBag, ChevronRight, RotateCcw } from "lucide-react";
import { m, AnimatePresence } from "motion/react";
import { Product } from "@/types";
import { useCart } from "@/context/CartContext";
import { useWishlist, readWishlist } from "@/hooks/useWishlist";
import { Button, ButtonLink } from "@/components/ui/Button";
import { EmptyState, Skeleton, StatusRow } from "@/components/ui/Feedback";
import { EmptyWishlistIllustration } from "@/components/illustrations";
import { DURATION, EASE, SPRING } from "@/lib/motion";
import { useT, useLocale } from "@/lib/i18n/client";
import { localizedName } from "@/lib/i18n/content";

function isOutOfStock(p: Product): boolean {
  return (typeof p.stock === "number" && p.stock <= 0) || p.inStock === false;
}

export const WishlistClient: React.FC = () => {
  const t = useT();
  const locale = useLocale();
  const { addToCart, showToast } = useCart();
  const { ids, toggle, remove } = useWishlist();
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const loadProducts = useCallback(() => {
    setLoading(true);
    setLoadError(false);
    fetch("/api/products")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (data?.success && Array.isArray(data.products)) {
          setAllProducts(data.products);
        } else {
          throw new Error("Unexpected response");
        }
      })
      .catch((err) => {
        console.error("Failed to load wishlist products:", err);
        setLoadError(true);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  // Saved products in the order they were saved; ids of products that no longer exist are skipped
  const wishlistProducts = useMemo(() => {
    const byId = new Map(allProducts.map((p) => [p.id, p]));
    return ids.map((id) => byId.get(id)).filter((p): p is Product => Boolean(p));
  }, [allProducts, ids]);

  const handleRemove = (p: Product) => {
    remove(p.id);
    showToast(t("toast.wishRemoved"), localizedName(p, locale), p.image, {
      type: "info",
      actions: [
        {
          label: t("toast.undo"),
          onClick: () => {
            if (!readWishlist().includes(p.id)) toggle(p.id);
          },
        },
      ],
    });
  };

  const handleAddToCart = (p: Product) => {
    // addToCart shows its own toast (or an out-of-stock warning), so no second toast here
    addToCart(p);
    if (!isOutOfStock(p)) remove(p.id);
  };

  const handleMoveAllToCart = () => {
    // One addToCart per product (each confirms itself). Out-of-stock items stay saved so they are not lost.
    wishlistProducts.forEach((p) => {
      addToCart(p);
      if (!isOutOfStock(p)) remove(p.id);
    });
  };

  return (
    <div className="w-full py-8 sm:py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Breadcrumb */}
        <nav aria-label={t("pd.breadcrumb")} className="flex items-center gap-2 text-xs text-stone-500">
          <Link href="/" className="hover:text-[#0284C7] transition-colors">
            {t("cart.home")}
          </Link>
          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="text-[#0284C7] font-semibold" aria-current="page">
            {t("wl.title")}
          </span>
        </nav>

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-stone-200">
          <div>
            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#0F2942]">{t("wl.title")}</h1>
            <p className="text-xs sm:text-sm text-stone-500 mt-1">{t("wl.sub")}</p>
          </div>

          {!loading && wishlistProducts.length > 0 && (
            <Button
              variant="primary"
              size="md"
              onClick={handleMoveAllToCart}
              icon={<ShoppingBag className="w-4 h-4" aria-hidden="true" />}
              className="self-start sm:self-auto"
            >
              {t("wl.addAll")}
            </Button>
          )}
        </div>

        {/* Content */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6" aria-busy="true">
            <span className="sr-only" role="status">
              {t("wl.loading")}
            </span>
            {Array.from({ length: Math.min(Math.max(ids.length, 1), 4) }).map((_, i) => (
              <div key={i} className="bg-white rounded-3xl border border-stone-200/90 overflow-hidden">
                <Skeleton className="aspect-square w-full !rounded-none" />
                <div className="p-5 space-y-2">
                  <Skeleton className="h-3 w-1/3" />
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-9 w-full mt-4" />
                </div>
              </div>
            ))}
          </div>
        ) : loadError ? (
          <StatusRow
            tone="error"
            title={t("wl.loadFail")}
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={loadProducts}
                icon={<RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />}
              >
                {t("ck.retry")}
              </Button>
            }
          >
            {t("wl.stillSaved")}
          </StatusRow>
        ) : wishlistProducts.length === 0 ? (
          <div className="bg-white rounded-3xl p-10 sm:p-16 border border-stone-200 shadow-xs">
            <EmptyState
              illustration={<EmptyWishlistIllustration size="md" />}
              title={t("wl.empty")}
              actions={
                <ButtonLink href="/shop" variant="primary" icon={<ShoppingBag className="w-4 h-4" aria-hidden="true" />}>
                  {t("wl.browse")}
                </ButtonLink>
              }
            >
              {t("wl.tapHeart")}
            </EmptyState>
          </div>
        ) : (
          <ul className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
            <AnimatePresence mode="popLayout" initial={false}>
              {wishlistProducts.map((p) => {
                const name = localizedName(p, locale);
                const href = `/product/${p.slug || p.id}`;
                return (
                  <m.li
                    key={p.id}
                    layout
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1, transition: { duration: DURATION.base, ease: EASE.entrance } }}
                    exit={{ opacity: 0, scale: 0.96, transition: { duration: DURATION.fast, ease: EASE.exit } }}
                    transition={{ layout: SPRING.gentle }}
                    className="bg-white rounded-3xl border border-stone-200/90 overflow-hidden shadow-xs [@media(hover:hover)]:hover:border-[#0284C7] [@media(hover:hover)]:hover:shadow-lg transition-[border-color,box-shadow] duration-base flex flex-col group"
                  >
                    <div className="relative aspect-square w-full bg-stone-50 overflow-hidden">
                      <Link href={href} tabIndex={-1} aria-hidden="true">
                        <img
                          src={p.image}
                          alt=""
                          className="w-full h-full object-cover transition-transform duration-slow ease-standard [@media(hover:hover)]:group-hover:scale-105"
                        />
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleRemove(p)}
                        aria-label={t("wish.removeAria", { name })}
                        title={t("wl.removeTitle")}
                        className="absolute top-2 right-2 w-11 h-11 flex items-center justify-center rounded-full bg-white/90 text-[#0284C7] shadow-sm transition-transform duration-fast ease-standard active:scale-90 cursor-pointer"
                      >
                        <Heart className="w-5 h-5 fill-[#0284C7]" aria-hidden="true" />
                      </button>

                      {p.originalPrice && p.originalPrice > p.price && (
                        <span className="absolute top-3 left-3 bg-brand-primary text-white text-xs font-extrabold px-2 py-0.5 rounded-md shadow-xs">
                          {Math.round(((p.originalPrice - p.price) / p.originalPrice) * 100)}% OFF
                        </span>
                      )}
                    </div>

                    <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                      <div>
                        <span className="text-xs text-[#736C66] uppercase font-bold tracking-wider">{p.category}</span>
                        <h3 className="font-bold text-sm sm:text-base text-[#0F2942] mt-0.5 truncate">
                          <Link href={href} className="hover:text-[#0284C7] transition-colors">
                            {name}
                          </Link>
                        </h3>
                        <p className="text-xs text-stone-500 mt-0.5">{p.weight}</p>
                      </div>

                      <div className="pt-3 border-t border-stone-100 flex items-center justify-between gap-2">
                        <div>
                          <span className="font-extrabold text-base sm:text-lg text-[#0284C7] tabular-nums">₹{p.price}</span>
                          {p.originalPrice && p.originalPrice > p.price && (
                            <span className="text-xs text-[#736C66] line-through ml-1.5">₹{p.originalPrice}</span>
                          )}
                        </div>

                        {isOutOfStock(p) ? (
                          <span className="text-xs font-semibold text-stone-500">Out of stock</span>
                        ) : (
                          <Button
                            variant="primary"
                            size="sm"
                            className="min-h-[44px]"
                            onClick={() => handleAddToCart(p)}
                            icon={<ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />}
                          >
                            {t("c.addToCart")}
                          </Button>
                        )}
                      </div>
                    </div>
                  </m.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}
      </div>
    </div>
  );
};
