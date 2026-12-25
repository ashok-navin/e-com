"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X, ShoppingBag, Check } from "lucide-react";
import { useT, useTM } from "@/lib/i18n/client";

const REASONS = [
  "Found a better deal elsewhere",
  "Technical issues with the website",
  "I changed my mind",
  "Have issues with coupons",
  "I need to add or modify items in my cart",
  "Others",
];

interface ExitIntentModalProps {
  open: boolean;
  /** User chose to stay and finish the order. */
  onStay: () => void;
  /** User is leaving; reasons may be empty when they skip. */
  onExit: (reasons: string[], other: string) => void;
}

export function ExitIntentModal({ open, onStay, onExit }: ExitIntentModalProps) {
  const t = useT();
  const tm = useTM();
  const [step, setStep] = useState<1 | 2>(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [other, setOther] = useState("");

  // Reset to the first step every time the modal opens
  useEffect(() => {
    if (open) {
      setStep(1);
      setSelected([]);
      setOther("");
    }
  }, [open]);

  // Lock page scroll and let Escape mean "stay"
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onStay();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onStay]);

  if (!open || typeof document === "undefined") return null;

  const toggle = (reason: string) =>
    setSelected((prev) =>
      prev.includes(reason) ? prev.filter((r) => r !== reason) : [...prev, reason]
    );

  const hasAnswer = selected.length > 0 || other.trim().length > 0;

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="exit-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onStay();
      }}
    >
      <div className="relative w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col animate-enter">
        <button
          type="button"
          onClick={onStay}
          aria-label={t("exit.close")}
          className="absolute right-3 top-3 w-9 h-9 rounded-full bg-white/80 hover:bg-white text-stone-600 flex items-center justify-center shadow-sm cursor-pointer z-10"
        >
          <X className="w-4 h-4" />
        </button>

        {step === 1 ? (
          <>
            <div className="bg-[#E0F2FE] px-6 pt-7 pb-5 pr-14">
              <div className="w-11 h-11 rounded-2xl bg-[#0284C7] text-white flex items-center justify-center mb-3">
                <ShoppingBag className="w-5 h-5" />
              </div>
              <h2 id="exit-modal-title" className="font-serif text-xl font-bold text-[#0F2942]">
                {t("exit.sure")}
              </h2>
              <p className="text-xs text-[#4A647D] mt-1">
                {t("exit.saved")}
              </p>
            </div>
            <div className="p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-3">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="w-full min-h-[48px] rounded-xl border-2 border-[#0284C7] text-[#0284C7] hover:bg-[#E0F2FE] font-semibold text-sm transition cursor-pointer"
              >
                {t("exit.yes")}
              </button>
              <button
                type="button"
                onClick={onStay}
                autoFocus
                className="w-full min-h-[48px] rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white font-semibold text-sm transition shadow-md cursor-pointer"
              >
                {t("exit.no")}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="bg-[#E0F2FE] px-6 pt-7 pb-5 pr-14">
              <h2 id="exit-modal-title" className="font-serif text-xl font-bold text-[#0F2942]">
                {t("exit.sorry")}
              </h2>
              <p className="text-xs text-[#4A647D] mt-1">
                {t("exit.help")}
              </p>
            </div>
            <div className="p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-2.5 overflow-y-auto">
              {REASONS.map((reason) => {
                const checked = selected.includes(reason);
                return (
                  <label
                    key={reason}
                    className="flex items-center gap-3 cursor-pointer group py-1"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggle(reason)}
                      className="sr-only"
                    />
                    <span
                      className={`w-5 h-5 shrink-0 rounded flex items-center justify-center border-2 transition-colors ${
                        checked
                          ? "bg-[#0284C7] border-[#0284C7]"
                          : "border-stone-300 bg-white group-hover:border-stone-400"
                      }`}
                    >
                      {checked && <Check className="w-3.5 h-3.5 text-white" strokeWidth={3} />}
                    </span>
                    <span className="text-sm text-stone-700">{tm(reason)}</span>
                  </label>
                );
              })}

              {selected.includes("Others") && (
                <textarea
                  value={other}
                  onChange={(e) => setOther(e.target.value.slice(0, 300))}
                  rows={3}
                  placeholder={t("exit.otherPh")}
                  className="w-full mt-1 px-4 py-3 rounded-xl border border-stone-200 text-sm text-[#0F2942] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 focus:border-[#0284C7] resize-none"
                />
              )}

              <button
                type="button"
                onClick={() => onExit(selected, other.trim())}
                className="w-full min-h-[48px] mt-3 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white font-semibold text-sm transition shadow-md cursor-pointer"
              >
                {hasAnswer ? t("exit.submit") : t("exit.skip")}
              </button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body
  );
}
