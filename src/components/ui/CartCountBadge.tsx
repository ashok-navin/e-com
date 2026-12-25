"use client";

import React from "react";
import { AnimatePresence, m } from "motion/react";
import { useCart } from "@/context/CartContext";
import { DURATION, EASE, SPRING } from "@/lib/motion";

/**
 * Cart item count. The number rolls when it changes and the badge springs on every add,
 * so shoppers see the cart react even when the count looks the same (e.g. after Undo).
 */
export function CartCountBadge({ className = "", variant = "corner" }: { className?: string; variant?: "corner" | "inline" }) {
  const { totalItems, cartPulse } = useCart();
  if (totalItems <= 0) return null;
  return (
    <m.span
      key={`pulse-${cartPulse}`}
      initial={cartPulse ? { scale: 1.35 } : false}
      animate={{ scale: 1 }}
      transition={SPRING.snappy}
      className={
        variant === "inline"
          ? `flex items-center justify-center min-w-[20px] h-5 bg-[#F4FAFF] text-[#0284C7] rounded-full text-xs font-bold px-1.5 ml-0.5 overflow-hidden ${className}`
          : `absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-[#38BDF8] text-[#0F2942] text-xs font-bold flex items-center justify-center overflow-hidden ring-2 ring-white ${className}`
      }
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <m.span
          key={totalItems}
          initial={{ y: 10, opacity: 0 }}
          animate={{ y: 0, opacity: 1, transition: { duration: DURATION.fast, ease: EASE.entrance } }}
          exit={{ y: -10, opacity: 0, transition: { duration: DURATION.fast, ease: EASE.exit } }}
          className="tabular-nums"
        >
          {totalItems > 99 ? "99+" : totalItems}
        </m.span>
      </AnimatePresence>
    </m.span>
  );
}
