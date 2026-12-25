"use client";

import React from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle, Loader2, RotateCcw, Save } from "lucide-react";

export type SaveState =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved"; at: Date }
  | { kind: "error"; message: string };

/**
 * Sticky bottom save bar for long admin forms. Shows only what actually happened:
 * Unsaved changes / Saving… / Saved ✓ (time of the server's success response) / Error + Retry.
 */
export function SaveBar({
  state,
  dirty,
  onSave,
  saveLabel = "Save changes",
  cancelHref,
  disabled,
  leftSlot,
}: {
  state: SaveState;
  dirty: boolean;
  onSave: () => void;
  saveLabel?: string;
  cancelHref?: string;
  disabled?: boolean;
  leftSlot?: React.ReactNode;
}) {
  const saving = state.kind === "saving";
  return (
    <div className="sticky bottom-0 z-40 -mx-4 sm:mx-0 mt-6">
      <div className="bg-white/95 backdrop-blur border-t sm:border border-stone-200 sm:rounded-2xl shadow-[0_-4px_16px_rgba(0,0,0,0.06)] px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          {leftSlot}
          <div role="status" aria-live="polite" className="text-xs font-semibold flex items-center gap-1.5">
            {state.kind === "saving" ? (
              <span className="text-stone-600 inline-flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> Saving…
              </span>
            ) : state.kind === "error" ? (
              <span className="text-red-700 inline-flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" /> Not saved: {state.message}
              </span>
            ) : dirty ? (
              <span className="text-amber-700">Unsaved changes</span>
            ) : state.kind === "saved" ? (
              <span className="text-emerald-700 inline-flex items-center gap-1.5">
                <CheckCircle className="w-3.5 h-3.5" aria-hidden="true" />
                Saved ✓ {state.at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </span>
            ) : (
              <span className="text-[#736C66]">No changes</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 justify-end">
          {cancelHref && (
            <Link
              href={cancelHref}
              className="min-h-[44px] inline-flex items-center px-5 rounded-xl border border-stone-200 hover:bg-stone-50 text-stone-600 text-sm font-semibold"
            >
              {dirty ? "Cancel" : "Back to list"}
            </Link>
          )}
          <button
            type="button"
            onClick={onSave}
            disabled={saving || disabled}
            className="min-h-[44px] inline-flex items-center gap-2 px-6 rounded-xl text-sm font-bold bg-[#0284C7] hover:bg-[#0369A1] text-white shadow-md disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : state.kind === "error" ? (
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Save className="w-4 h-4" aria-hidden="true" />
            )}
            {saving ? "Saving…" : state.kind === "error" ? "Retry" : saveLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
