"use client";

import React, { useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, Loader2, XCircle } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { useT } from "@/lib/i18n/client";

/* ───────────────────────── Skeleton ───────────────────────── */

/** Shimmering placeholder. Size it like the final content so nothing shifts when data arrives. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={`skeleton rounded-xl ${className}`} />;
}

/* ───────────────────────── StatusRow ───────────────────────── */

export type StatusTone = "processing" | "success" | "warning" | "error" | "info";

const STATUS: Record<StatusTone, { wrap: string; icon: React.ElementType; spin?: boolean }> = {
  processing: { wrap: "bg-status-infoLight text-status-info border-stone-200", icon: Loader2, spin: true },
  success: { wrap: "bg-status-successLight text-status-success border-status-success/20", icon: CheckCircle2 },
  warning: { wrap: "bg-status-warningLight text-status-warning border-brand-gold/30", icon: AlertTriangle },
  error: { wrap: "bg-status-errorLight text-status-error border-brand-primary/20", icon: XCircle },
  info: { wrap: "bg-status-infoLight text-status-info border-stone-200", icon: Info },
};

/**
 * Inline status line for work in progress or its outcome. "processing" shows an indeterminate bar:
 * we never show a percentage unless the provider reports real progress.
 */
export function StatusRow({
  tone,
  title,
  children,
  action,
  className = "",
}: {
  tone: StatusTone;
  title: React.ReactNode;
  children?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  const s = STATUS[tone];
  const Icon = s.icon;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      aria-live={tone === "error" ? "assertive" : "polite"}
      className={`relative overflow-hidden rounded-2xl border px-4 py-3 animate-enter ${s.wrap} ${className}`}
    >
      <div className="flex items-start gap-3">
        <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${s.spin ? "animate-spin motion-status" : ""}`} aria-hidden="true" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold leading-snug">{title}</p>
          {children && <div className="text-xs mt-0.5 opacity-90 leading-relaxed">{children}</div>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {tone === "processing" && (
        <div className="absolute left-0 right-0 bottom-0 h-0.5 bg-stone-200/70 overflow-hidden" aria-hidden="true">
          <div className="h-full w-2/5 bg-[#0284C7] animate-indeterminate motion-status" />
        </div>
      )}
    </div>
  );
}

/* ───────────────────────── ProgressSteps ───────────────────────── */

export interface Step {
  label: string;
  /** Short status under the label, e.g. "Completed", "Pay on delivery" */
  note?: string;
}

/**
 * Horizontal step indicator. `current` is the index of the active step; steps before it are complete.
 * Only mark a step complete when it really is (validated input or a server-confirmed state).
 */
export function ProgressSteps({ steps, current, className = "" }: { steps: Step[]; current: number; className?: string }) {
  const t = useT();
  return (
    <ol className={`flex items-start justify-center ${className}`} aria-label={t("fb.progress")}>
      {steps.map((step, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={step.label} className="flex items-start" aria-current={active ? "step" : undefined}>
            {i > 0 && (
              <span className="relative mt-5 w-8 xs:w-14 sm:w-20 h-0.5 bg-stone-200 overflow-hidden" aria-hidden="true">
                <span
                  className="absolute inset-0 bg-[#0284C7] origin-left transition-transform duration-slow ease-standard"
                  style={{ transform: `scaleX(${i <= current ? 1 : 0})` }}
                />
              </span>
            )}
            <span className="flex flex-col items-center w-16 sm:w-20 text-center">
              <span
                className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold transition-colors duration-base ${
                  done
                    ? "bg-[#0284C7] text-white"
                    : active
                    ? "bg-[#0284C7] text-white ring-4 ring-[#E0F2FE]"
                    : "border-2 border-stone-300 text-stone-400 bg-white"
                }`}
              >
                {done ? <CheckMark /> : i + 1}
              </span>
              <span className={`text-xs mt-1.5 font-semibold ${done || active ? "text-[#0284C7]" : "text-[#736C66]"}`}>
                {step.label}
              </span>
              {step.note && <span className="text-xs text-stone-500 leading-tight">{step.note}</span>}
              <span className="sr-only">{done ? t("fb.done") : active ? t("fb.current") : t("fb.upcoming")}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Check mark whose stroke draws in once. */
export function CheckMark({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M5 12.5l4.5 4.5L19 7.5"
        stroke="currentColor"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={24}
        className="animate-check-draw"
        style={{ ["--check-length" as string]: 24 }}
      />
    </svg>
  );
}

/* ───────────────────────── AnimatedNumber ───────────────────────── */

/**
 * Tweens a number to its new value (≤ 300 ms) and always ends on the exact value.
 * Screen readers and reduced-motion users get the final value immediately.
 */
export function AnimatedNumber({
  value,
  format = (n: number) => Math.round(n).toLocaleString("en-IN"),
  className = "",
}: {
  value: number;
  format?: (n: number) => string;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const [display, setDisplay] = useState(value);
  const prev = useRef(value);

  useEffect(() => {
    if (reduce || prev.current === value) {
      setDisplay(value);
      prev.current = value;
      return;
    }
    // Small requestAnimationFrame tween (no animation library needed); always ends on the exact value
    const from = prev.current;
    const start = performance.now();
    const duration = 280;
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(t < 1 ? from + (value - from) * eased : value);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    prev.current = value;
    return () => cancelAnimationFrame(frame);
  }, [value, reduce]);

  return (
    <span className={`tabular-nums ${className}`}>
      <span aria-hidden="true">{format(display)}</span>
      <span className="sr-only">{format(value)}</span>
    </span>
  );
}

/* ───────────────────────── EmptyState ───────────────────────── */

/** Illustration + heading + body + actions. The illustration is decorative; the text carries the meaning. */
export function EmptyState({
  illustration,
  title,
  children,
  actions,
  className = "",
}: {
  illustration?: React.ReactNode;
  title: React.ReactNode;
  children?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col items-center text-center ${className}`}>
      {illustration && <div className="mb-4">{illustration}</div>}
      <h2 className="font-serif text-2xl font-bold text-[#0F2942]">{title}</h2>
      {children && <div className="text-sm text-stone-500 mt-2 max-w-sm leading-relaxed">{children}</div>}
      {actions && <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">{actions}</div>}
    </div>
  );
}
