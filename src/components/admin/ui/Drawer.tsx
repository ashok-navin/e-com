"use client";

import React, { useId } from "react";
import { X } from "lucide-react";
import { useDialogFocus } from "./useDialogFocus";

/**
 * Right-hand slide-over panel for record details.
 *
 *   <Drawer open={!!order} title="Order DB-…" onClose={close} footer={<…buttons…/>}>…</Drawer>
 */
export function Drawer({
  open,
  title,
  subtitle,
  onClose,
  children,
  footer,
  widthClass = "max-w-2xl",
}: {
  open: boolean;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  widthClass?: string;
}) {
  const titleId = useId();
  const ref = useDialogFocus<HTMLDivElement>(open, onClose);
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/40" aria-hidden="true" onClick={onClose} />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`relative w-full ${widthClass} h-full bg-[#F4FAFF] shadow-2xl flex flex-col animate-enter outline-none`}
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 bg-white border-b border-stone-200 shrink-0">
          <div className="min-w-0">
            <h2 id={titleId} className="text-base font-bold text-[#0F2942] truncate">
              {title}
            </h2>
            {subtitle && <div className="text-xs text-stone-500 mt-0.5">{subtitle}</div>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="w-11 h-11 -mr-2 -mt-1 shrink-0 rounded-full flex items-center justify-center text-stone-500 hover:bg-stone-100 hover:text-[#0F2942]"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="shrink-0 px-5 py-3 bg-white border-t border-stone-200">{footer}</div>}
      </div>
    </div>
  );
}
