import React from "react";
import { OrderPageSkeleton } from "./OrderPageClient";

/** Order page skeleton: header card, tracking timeline and items, sized like the loaded page. */
export default function OrderLoading() {
  return (
    <div className="min-h-screen bg-[#faf8f3]">
      <div className="h-16 sm:h-20 bg-white border-b border-stone-100" />
      <OrderPageSkeleton />
    </div>
  );
}
