"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, X, XCircle } from "lucide-react";

/**
 * Small in-page toast for admin pages (replaces alert()).
 *
 *   const { toast, showToast, dismissToast } = useAdminToast();
 *   showToast("Order updated");                 // success
 *   showToast("Could not save", "error");       // stays until dismissed
 *   <AdminToast toast={toast} onDismiss={dismissToast} />
 */
export type AdminToastTone = "success" | "error" | "warning";
export interface AdminToastState {
  id: number;
  message: string;
  tone: AdminToastTone;
}

export function useAdminToast(autoHideMs = 4000) {
  const [toast, setToast] = useState<AdminToastState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismissToast = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    setToast(null);
  }, []);

  const showToast = useCallback(
    (message: string, tone: AdminToastTone = "success") => {
      if (timer.current) clearTimeout(timer.current);
      setToast({ id: Date.now(), message, tone });
      // Errors stay until dismissed so they can be read; successes fade on their own.
      if (tone !== "error") timer.current = setTimeout(() => setToast(null), autoHideMs);
    },
    [autoHideMs]
  );

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  return { toast, showToast, dismissToast };
}

const TONE: Record<AdminToastTone, { icon: React.ElementType; iconCls: string }> = {
  success: { icon: CheckCircle2, iconCls: "text-[#E8D399]" },
  error: { icon: XCircle, iconCls: "text-red-300" },
  warning: { icon: AlertTriangle, iconCls: "text-amber-300" },
};

export function AdminToast({ toast, onDismiss }: { toast: AdminToastState | null; onDismiss: () => void }) {
  return (
    <div
      className="fixed bottom-6 right-4 sm:right-6 z-[60] max-w-sm"
      role={toast?.tone === "error" ? "alert" : "status"}
      aria-live={toast?.tone === "error" ? "assertive" : "polite"}
    >
      {toast && (
        <div
          key={toast.id}
          className="bg-[#0F2942] text-white pl-4 pr-2 py-2 rounded-2xl shadow-xl flex items-center gap-2.5 border border-white/10 text-sm animate-enter"
        >
          {React.createElement(TONE[toast.tone].icon, { className: `w-4 h-4 shrink-0 ${TONE[toast.tone].iconCls}`, "aria-hidden": true })}
          <span className="flex-1 py-1">{toast.message}</span>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss message"
            className="w-9 h-9 shrink-0 rounded-full flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
