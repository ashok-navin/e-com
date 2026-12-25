"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { AnimatePresence, m } from "motion/react";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { useCart, ToastMessage, ToastTone } from "@/context/CartContext";
import { DURATION, EASE } from "@/lib/motion";
import { useT } from "@/lib/i18n/client";

const TONE: Record<ToastTone, { icon: React.ElementType; ring: string; iconWrap: string; role: "status" | "alert" }> = {
  success: { icon: CheckCircle2, ring: "border-status-success/25", iconWrap: "bg-status-successLight text-status-success", role: "status" },
  warning: { icon: AlertTriangle, ring: "border-brand-gold/40", iconWrap: "bg-status-warningLight text-status-warning", role: "status" },
  error: { icon: XCircle, ring: "border-brand-primary/30", iconWrap: "bg-status-errorLight text-status-error", role: "alert" },
  info: { icon: Info, ring: "border-stone-200", iconWrap: "bg-status-infoLight text-status-info", role: "status" },
};

/**
 * Global toast stack. Sits above the mobile bottom navigation, pauses its timer while hovered or focused,
 * and animates in/out with the shared motion tokens.
 */
export const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useCart();

  return (
    <div
      className="fixed left-3 right-3 sm:left-auto sm:right-6 z-[9999] flex flex-col gap-2.5 w-auto sm:w-full sm:max-w-sm pointer-events-none bottom-[calc(var(--mobile-nav-h)+var(--sticky-bar-h,0px)+0.75rem)] lg:bottom-6 transition-[bottom] duration-base ease-standard"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onClose={() => removeToast(toast.id)} />
        ))}
      </AnimatePresence>
    </div>
  );
};

function ToastItem({ toast, onClose }: { toast: ToastMessage; onClose: () => void }) {
  const t = useT();
  const [paused, setPaused] = useState(false);
  const remaining = useRef(toast.durationMs);
  const startedAt = useRef(Date.now());
  const tone = TONE[toast.type] || TONE.success;
  const Icon = tone.icon;

  useEffect(() => {
    if (paused) {
      remaining.current -= Date.now() - startedAt.current;
      return;
    }
    startedAt.current = Date.now();
    const timer = setTimeout(onClose, Math.max(800, remaining.current));
    return () => clearTimeout(timer);
    // onClose is stable enough for this purpose; re-running on it would restart the timer
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused]);

  return (
    <m.div
      layout
      role={tone.role}
      aria-live={tone.role === "alert" ? "assertive" : "polite"}
      initial={{ opacity: 0, y: 16, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: DURATION.base, ease: EASE.entrance } }}
      exit={{ opacity: 0, y: 8, scale: 0.98, transition: { duration: DURATION.fast, ease: EASE.exit } }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={`pointer-events-auto bg-white/95 backdrop-blur-md border ${tone.ring} shadow-[0_10px_35px_rgba(30,25,22,0.16)] rounded-2xl p-3 sm:p-3.5 w-full`}
    >
      <div className="flex items-start gap-3">
        <div className="relative shrink-0">
          {toast.image ? (
            <div className="relative w-12 h-12 rounded-xl overflow-hidden bg-cream-100 border border-stone-100">
              <Image src={toast.image} alt="" fill className="object-cover" sizes="48px" />
            </div>
          ) : (
            <div className={`w-10 h-10 rounded-full flex items-center justify-center ${tone.iconWrap}`}>
              <Icon className="w-5 h-5" aria-hidden="true" />
            </div>
          )}
          {toast.image && (
            <span className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full flex items-center justify-center ring-2 ring-white ${tone.iconWrap}`}>
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
          )}
        </div>

        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-[#0F2942] leading-tight">{toast.title}</p>
          <p className="text-xs text-stone-600 truncate mt-0.5">{toast.message}</p>
          {toast.meta && <p className="text-xs font-medium text-stone-500 mt-0.5">{toast.meta}</p>}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="-mr-1 -mt-1 w-9 h-9 shrink-0 flex items-center justify-center rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-colors duration-fast"
          aria-label={t("toast.dismiss")}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {toast.actions && toast.actions.length > 0 && (
        <div className="flex gap-2 mt-2.5 pl-[60px]">
          {toast.actions.map((action, i) => (
            <button
              key={action.label}
              type="button"
              onClick={() => {
                action.onClick();
                onClose();
              }}
              className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold transition-colors duration-fast active:scale-[0.97] ${
                i === 0
                  ? "bg-[#0284C7] text-white hover:bg-[#0369A1]"
                  : "border border-stone-300 text-[#0F2942] hover:border-[#0F2942]"
              }`}
            >
              {action.label}
            </button>
          ))}
        </div>
      )}
    </m.div>
  );
}
