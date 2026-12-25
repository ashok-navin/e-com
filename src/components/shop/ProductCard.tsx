"use client";

import React, { useCallback, useEffect, useId, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { Eye, ShoppingBag } from "lucide-react";
import { Product } from "@/types";
import { useCart } from "@/context/CartContext";
import { Button, useFlashState, type ButtonState } from "@/components/ui/Button";
import { WishlistHeart } from "@/components/ui/WishlistHeart";
import { useT, useLocale } from "@/lib/i18n/client";
import { localizedName } from "@/lib/i18n/content";
import { GiftIdeaBadge } from "./GiftIdeaBadge";

/** True when the store reports the product as unavailable. */
export function isProductOutOfStock(product: Pick<Product, "stock" | "inStock">): boolean {
  return (typeof product.stock === "number" && product.stock <= 0) || product.inStock === false;
}

/**
 * Shared add-to-cart button state for cards, the product page, its sticky bar and quick view.
 * The button only flashes "success" when the cart line really grew after the click
 * (addToCart may refuse or cap the add for stock reasons, and then shows its own warning toast).
 */
export function useAddToCartFeedback(productId: string | undefined, selectedWeight?: string, ms = 1500) {
  const { cart } = useCart();
  const [state, flash] = useFlashState(ms);
  const lineQty = cart
    .filter(
      (item) =>
        item.product.id === productId &&
        (!selectedWeight || (item.selectedWeight || item.product.weight || "Standard") === selectedWeight)
    )
    .reduce((sum, item) => sum + item.quantity, 0);

  const attempt = useRef<{ before: number; at: number } | null>(null);

  useEffect(() => {
    const a = attempt.current;
    if (a && lineQty > a.before && Date.now() - a.at < 2000) {
      attempt.current = null;
      flash();
    }
  }, [lineQty, flash]);

  /** Call right before addToCart(). */
  const markAttempt = useCallback(() => {
    attempt.current = { before: lineQty, at: Date.now() };
  }, [lineQty]);

  return { state: state as ButtonState, lineQty, markAttempt };
}

/**
 * Compact text for the small corner badge: a long offer text ("60% INTRODUCTORY OFFER") would run into the
 * quick-view and wishlist buttons, so it shows "60% OFF"; the full offer text stays under the product name.
 */
export function shortOfferBadge(text: string, off = "OFF"): string {
  const pct = text.match(/(\d{1,3})\s*%/);
  return pct ? `${pct[1]}% ${off}` : text;
}

interface ProductCardProps {
  product: Product;
  priority?: boolean;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product, priority = false }) => {
  const t = useT();
  const locale = useLocale();
  const { addToCart, openQuickView } = useCart();
  const reasonId = useId();
  const { state, lineQty, markAttempt } = useAddToCartFeedback(product.id);

  const displayedTitle = localizedName(product, locale);
  const isOutOfStock = isProductOutOfStock(product);
  const hasConfirmedMrp = product.mrp !== undefined && product.mrp > product.price;

  return (
    <div
      className={[
        "group relative bg-white rounded-2xl border border-[#CFE7FA] shadow-subtle flex flex-col overflow-hidden",
        "transition-[transform,box-shadow,border-color] duration-fast ease-standard",
        "[@media(hover:hover)]:hover:-translate-y-1 [@media(hover:hover)]:hover:shadow-card-hover [@media(hover:hover)]:hover:border-[#38BDF8]",
        "[@media(hover:none)]:active:scale-[0.98] [@media(hover:none)]:active:duration-instant",
        "has-[a[data-card-link]:focus-visible]:ring-2 has-[a[data-card-link]:focus-visible]:ring-[#38BDF8] has-[a[data-card-link]:focus-visible]:ring-offset-2",
      ].join(" ")}
    >
      {/* Image Box */}
      <div data-cursor="view" className="card-media relative aspect-[4/3] w-full bg-[#F4FAFF] border-b border-[#E8F4FD] overflow-hidden">
        {isOutOfStock ? (
          <div className="absolute top-2.5 left-2.5 z-10 px-2.5 py-1 rounded-full text-xs font-accent uppercase bg-stone-700/90 text-white">
            {t("c.outOfStock")}
          </div>
        ) : product.offerBadge ? (
          <div
            className="absolute top-2.5 left-2.5 z-10 max-w-[calc(100%-6.75rem)] truncate px-2.5 py-1 rounded-full text-xs font-accent uppercase bg-[#0284C7] text-white shadow-xs"
            title={product.offerBadge}
          >
            {shortOfferBadge(product.offerBadge, t("c.off"))}
          </div>
        ) : null}

        <Image
          src={product.image}
          alt={displayedTitle}
          fill
          priority={priority}
          className={`object-cover object-center ${
            isOutOfStock ? "opacity-60 grayscale-[30%]" : ""
          }`}
          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
        />

        <div className="absolute top-2.5 right-2.5 z-20 flex items-center gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              openQuickView(product);
            }}
            className="relative w-9 h-9 rounded-full bg-white/95 text-[#66584E] shadow-xs border border-[#CFE7FA] flex items-center justify-center transition-colors duration-fast hover:text-[#0284C7] active:scale-[0.94] before:absolute before:-inset-1 before:content-['']"
            aria-label={t("card.quickView", { name: displayedTitle })}
          >
            <Eye className="w-4 h-4" aria-hidden="true" />
          </button>

          <WishlistHeart
            productId={product.id}
            productName={displayedTitle}
            productImage={product.image}
            size="sm"
            className="before:absolute before:-inset-1 before:content-['']"
          />
        </div>
      </div>

      {/* Card Body */}
      <div className="p-4 flex-1 flex flex-col justify-between bg-white">
        <div>
          <p className="text-xs font-accent uppercase text-[#86660F] mb-1">{product.category}</p>
          {product.isGiftIdea && <GiftIdeaBadge className="mb-1" />}
          {/* Stretched link: the whole card is one keyboard stop that opens the product page */}
          <Link
            href={`/product/${product.slug}`}
            data-card-link
            className="after:absolute after:inset-0 after:z-[1] after:content-['']"
          >
            <h3 className="font-serif font-bold text-base text-[#0F2942] group-hover:text-[#0284C7] transition-colors duration-fast line-clamp-2 leading-snug">
              {displayedTitle}
            </h3>
          </Link>
          {product.offerLabel && (
            <p className="text-xs font-semibold text-[#0284C7] mt-1.5 leading-snug">{product.offerLabel}</p>
          )}
        </div>

        <div className="mt-4">
          <div className="flex items-baseline gap-2 mb-3">
            <span className="font-sans tabular-nums font-bold text-xl text-[#0F2942]">₹{product.price}</span>
            {hasConfirmedMrp && <span className="text-xs text-[#66584E] line-through">₹{product.mrp}</span>}
          </div>

          {isOutOfStock ? (
            <>
              <Button
                variant="secondary"
                size="md"
                fullWidth
                aria-disabled="true"
                aria-describedby={reasonId}
                onClick={(e) => e.preventDefault()}
                className="relative z-10 !rounded-xl !text-xs opacity-60 cursor-not-allowed active:!scale-100"
                aria-label={t("card.addAria", { name: displayedTitle })}
              >
                {t("c.addToCart")}
              </Button>
              <p id={reasonId} className="mt-1.5 text-xs font-semibold text-stone-500 text-center">
                {t("c.outOfStock")}
              </p>
            </>
          ) : (
            <>
              <Button
                variant="primary"
                size="md"
                fullWidth
                state={state}
                successLabel={t("card.added")}
                icon={<ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  markAttempt();
                  addToCart(product, 1, undefined, e);
                }}
                className="relative z-10 !rounded-xl !text-xs tracking-wide"
                aria-label={
                  state === "success"
                    ? t("card.addedAria", { name: displayedTitle })
                    : lineQty > 0
                    ? t("card.addAnotherAria", { name: displayedTitle, n: lineQty })
                                : t("card.addAria", { name: displayedTitle })
                }
              >
                {lineQty > 0 ? t("card.addMore", { n: lineQty }) : t("c.addToCart")}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
