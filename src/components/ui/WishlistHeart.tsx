"use client";

import React from "react";
import { Heart } from "lucide-react";
import { m, useReducedMotion } from "motion/react";
import { useWishlist } from "@/hooks/useWishlist";
import { useCart } from "@/context/CartContext";
import { SPRING } from "@/lib/motion";
import { LeafBurst } from "@/components/motion/MicroAnimations";
import { useT } from "@/lib/i18n/client";

/**
 * Wishlist toggle with a spring "pop" when saved (fill-only fade when removed or under reduced motion).
 * Shared by product cards, the product page and quick view so every heart stays in sync.
 */
export function WishlistHeart({
  productId,
  productName,
  productImage,
  className = "",
  size = "md",
}: {
  productId: string;
  productName: string;
  productImage?: string;
  className?: string;
  size?: "sm" | "md";
}) {
  const t = useT();
  const { has, toggle } = useWishlist();
  const { showToast } = useCart();
  const reduce = useReducedMotion();
  const saved = has(productId);
  const [burst, setBurst] = React.useState(0);

  const onClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const nowSaved = toggle(productId);
    if (nowSaved) setBurst((n) => n + 1);
    showToast(nowSaved ? t("toast.wishSaved") : t("toast.wishRemoved"), productName, productImage, {
      type: nowSaved ? "success" : "info",
      actions: [{ label: t("toast.undo"), onClick: () => toggle(productId) }],
    });
  };

  const box = size === "sm" ? "w-9 h-9" : "w-11 h-11";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={saved}
      aria-label={saved ? t("wish.removeAria", { name: productName }) : t("wish.saveAria", { name: productName })}
      className={`relative ${box} rounded-full bg-white/95 border border-stone-200 shadow-sm flex items-center justify-center transition-colors duration-fast active:scale-[0.94] [@media(hover:hover)]:hover:border-[#0284C7] ${className}`}
    >
      <m.span
        key={burst}
        initial={burst && !reduce ? { scale: 0.6 } : false}
        animate={{ scale: 1 }}
        transition={SPRING.snappy}
        className="flex"
      >
        <Heart
          className={`w-5 h-5 transition-colors duration-fast ${saved ? "fill-[#0284C7] text-[#0284C7]" : "text-stone-500"}`}
          aria-hidden="true"
        />
      </m.span>
      {burst > 0 && saved && !reduce && <LeafBurst key={burst} count={7} />}
    </button>
  );
}
