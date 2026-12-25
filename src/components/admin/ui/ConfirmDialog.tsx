"use client";

import React, { useId, useRef } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { useDialogFocus } from "./useDialogFocus";

/**
 * In-page confirmation dialog (replaces window.confirm()).
 *
 *   <ConfirmDialog open={!!target} title="Cancel order?" confirmLabel="Cancel order" tone="danger"
 *     busy={saving} error={error} onConfirm={doIt} onCancel={() => setTarget(null)}>
 *     Items return to stock.
 *   </ConfirmDialog>
 */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel = "Confirm",
  cancelLabel = "Go back",
  tone = "default",
  busy = false,
  confirmDisabled = false,
  error,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: React.ReactNode;
  children?: React.ReactNode;
  confirmLabel?: React.ReactNode;
  cancelLabel?: React.ReactNode;
  tone?: "default" | "danger";
  busy?: boolean;
  confirmDisabled?: boolean;
  /** Server/validation message shown inside the dialog */
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const titleId = useId();
  const descId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const ref = useDialogFocus<HTMLDivElement>(open, () => {
    if (!busy) onCancel();
  }, cancelRef);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" aria-hidden="true" onClick={() => !busy && onCancel()} />
      <div
        ref={ref}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={children ? descId : undefined}
        className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-stone-200 p-5 animate-enter-scale"
      >
        <div className="flex items-start gap-3">
          {tone === "danger" && (
            <div className="w-10 h-10 rounded-full bg-red-50 text-red-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-base font-bold text-[#0F2942]">
              {title}
            </h2>
            {children && (
              <div id={descId} className="mt-1.5 text-sm text-stone-600 space-y-2">
                {children}
              </div>
            )}
          </div>
        </div>
        {error && (
          <p role="alert" className="mt-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
            {error}
          </p>
        )}
        <div className="mt-5 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="min-h-[44px] px-4 rounded-xl border border-stone-300 bg-white text-sm font-semibold text-[#0F2942] hover:bg-stone-50 disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy || confirmDisabled}
            className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold text-white inline-flex items-center justify-center gap-2 disabled:opacity-50 ${
              tone === "danger" ? "bg-red-600 hover:bg-red-700" : "bg-[#0284C7] hover:bg-[#0369A1]"
            }`}
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
