"use client";

import React from "react";
import { Gift } from "lucide-react";
import { useT } from "@/lib/i18n/client";

/** Small "Gift idea" badge for products the owner tagged "Show as a gift idea" (never shown by default). */
export const GiftIdeaBadge: React.FC<{ className?: string }> = ({ className = "" }) => {
  const t = useT();
  return (
    <span
      data-testid="gift-idea-badge"
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[#38BDF8]/40 bg-[#F0F9FF] text-[#6B520C] text-xs font-semibold ${className}`}
    >
      <Gift className="w-3 h-3" aria-hidden="true" />
      {t("c.giftIdea")}
    </span>
  );
};
