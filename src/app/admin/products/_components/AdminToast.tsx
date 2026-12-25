"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle, Info, X } from "lucide-react";

export type ToastTone = "success" | "error" | "info";
interface ToastState {
  id: number;
  tone: ToastTone;
  message: string;
}

/** Local in-page feedback for catalogue admin pages (replaces alert()). */
export function useAdminToast() {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismiss = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    setToast(null);
  }, []);

  const show = useCallback((message: string, tone: ToastTone = "success") => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ id: Date.now(), tone, message });
    // Errors stay until dismissed so they can be read; other messages fade after a few seconds
    if (tone !== "error") timer.current = setTimeout(() => setToast(null), 4000);
  }, []);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  return { toast, show, dismiss };
}

export function AdminToast({ toast, onDismiss }: { toast: ToastState | null; onDismiss: () => void }) {
  return (
    <div className="fixed bottom-24 right-4 sm:right-6 z-[60] max-w-sm" aria-live="polite">
      {toast && (
        <div
          key={toast.id}
          role={toast.tone === "error" ? "alert" : "status"}
          className={`flex items-start gap-2.5 px-4 py-3 rounded-2xl shadow-xl text-sm border animate-enter ${
            toast.tone === "error"
              ? "bg-red-50 text-red-800 border-red-200"
              : toast.tone === "info"
              ? "bg-white text-stone-800 border-stone-200"
              : "bg-[#0F2942] text-white border-brand-primary/30"
          }`}
        >
          {toast.tone === "error" ? (
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
          ) : toast.tone === "info" ? (
            <Info className="w-4 h-4 mt-0.5 shrink-0 text-stone-500" aria-hidden="true" />
          ) : (
            <CheckCircle className="w-4 h-4 mt-0.5 shrink-0 text-brand-gold" aria-hidden="true" />
          )}
          <span className="flex-1">{toast.message}</span>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss message"
            className="-m-2 p-2 rounded-lg opacity-70 hover:opacity-100 min-w-[36px] min-h-[36px] flex items-center justify-center"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
