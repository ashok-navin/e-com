"use client";

import React from "react";
import { AnimatedNumber, Skeleton } from "@/components/ui/Feedback";

type Accent = "neutral" | "gold" | "red" | "green" | "charcoal";

const ACCENT: Record<Accent, { bar: string; icon: string }> = {
  neutral: { bar: "bg-[#D8CEBA]", icon: "bg-[#E8F4FD] text-[#66584E]" },
  gold: { bar: "bg-[#38BDF8]", icon: "bg-[#F0F9FF] text-[#86660F]" },
  red: { bar: "bg-[#0284C7]", icon: "bg-[#E0F2FE] text-[#0284C7]" },
  green: { bar: "bg-[#2F6B3A]", icon: "bg-[#EEF5EF] text-[#2F6B3A]" },
  charcoal: { bar: "bg-[#0F2942]", icon: "bg-[#0F2942] text-[#E8D399]" },
};

/**
 * Metric card. The number animates to its exact value (AnimatedNumber) and screen readers get the
 * final value. `value === null` renders "—" (unknown), never a fake zero.
 */
export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  accent = "neutral",
  money = false,
  loading = false,
  emphasis = false,
  onClick,
  active = false,
}: {
  label: string;
  value: number | null;
  hint?: React.ReactNode;
  icon?: React.ElementType;
  accent?: Accent;
  money?: boolean;
  loading?: boolean;
  /** Larger card for headline money figures */
  emphasis?: boolean;
  /** Makes the card a filter button */
  onClick?: () => void;
  active?: boolean;
}) {
  const a = ACCENT[accent];
  const format = (n: number) => (money ? `₹${Math.round(n).toLocaleString("en-IN")}` : Math.round(n).toLocaleString("en-IN"));
  const body = (
    <>
      <span className={`absolute left-0 top-4 bottom-4 w-1 rounded-r-full ${a.bar}`} aria-hidden="true" />
      <div className="flex items-start justify-between gap-2">
        <p className="text-[12px] font-semibold text-stone-500 leading-snug">{label}</p>
        {Icon && (
          <span className={`w-8 h-8 shrink-0 rounded-xl flex items-center justify-center ${a.icon}`}>
            <Icon className="w-4 h-4" aria-hidden="true" />
          </span>
        )}
      </div>
      <div className={`mt-2 font-bold text-[#0F2942] ${emphasis ? "text-[28px]" : "text-2xl"} leading-none`}>
        {loading ? (
          <Skeleton className={`${emphasis ? "h-7 w-28" : "h-6 w-12"}`} />
        ) : value === null ? (
          <span aria-label="Not available">—</span>
        ) : (
          <AnimatedNumber value={value} format={format} />
        )}
      </div>
      {hint && <p className="text-[11px] text-[#736C66] mt-2 leading-snug">{hint}</p>}
    </>
  );
  const cls = `relative text-left bg-white rounded-2xl border p-4 pl-5 transition-[box-shadow,border-color,transform] duration-fast ease-standard ${
    active ? "border-[#0F2942] shadow-card" : "border-stone-200/80 shadow-subtle"
  }`;
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        className={`${cls} [@media(hover:hover)]:hover:shadow-card [@media(hover:hover)]:hover:-translate-y-0.5 active:scale-[0.99]`}
      >
        {body}
      </button>
    );
  }
  return <div className={cls}>{body}</div>;
}
