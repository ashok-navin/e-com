"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Sparkles, Loader2, CheckCircle2, AlertCircle } from "lucide-react";

interface Usage {
  spentUsd: number;
  generatedThisMonth: number;
  inFlight: number;
  budgetUsd: number | null;
}

const usd = (n: number) => `$${n.toFixed(2)}`;

/**
 * Monthly AI image budget (Settings). With no budget set, generation is off: the amount is the
 * business owner's decision, so nothing is pre-filled.
 */
export function AiBudgetCard({ canEdit }: { canEdit: boolean }) {
  const [usage, setUsage] = useState<Usage | null>(null);
  const [value, setValue] = useState("");
  const [state, setState] = useState<"loading" | "idle" | "saving" | "saved" | "error">("loading");
  const [error, setError] = useState("");
  const [updatedBy, setUpdatedBy] = useState<string | undefined>();

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/ai-studio/settings");
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Could not load");
      setUsage(data.usage);
      setValue(data.settings.monthlyBudgetUsd === null ? "" : String(data.settings.monthlyBudgetUsd));
      setUpdatedBy(data.settings.updatedBy);
      setState("idle");
    } catch {
      setError("AI budget couldn't load.");
      setState("error");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setState("saving");
    setError("");
    try {
      const res = await fetch("/api/admin/ai-studio/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ monthlyBudgetUsd: value.trim() === "" ? null : Number(value) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setError(data.error || "Could not save the budget.");
        setState("error");
        return;
      }
      setUsage(data.usage);
      setUpdatedBy(data.settings.updatedBy);
      setState("saved");
    } catch {
      setError("Network error. Try again.");
      setState("error");
    }
  };

  const budget = usage?.budgetUsd ?? null;
  const pct = budget && usage ? Math.min(100, (usage.spentUsd / budget) * 100) : 0;

  return (
    <div className="bg-white rounded-2xl border border-stone-200/90 shadow-xs p-6">
      <div className="flex items-center gap-3 mb-5 pb-4 border-b border-stone-100">
        <div className="w-9 h-9 rounded-xl bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center">
          <Sparkles className="w-4.5 h-4.5" aria-hidden="true" />
        </div>
        <div>
          <h2 className="font-bold text-[#0F2942]">AI image budget</h2>
          <p className="text-xs text-stone-500">Caps what the AI image studio may spend with OpenAI each calendar month.</p>
        </div>
      </div>

      {state === "loading" ? (
        <p className="text-sm text-stone-500 flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin motion-status" aria-hidden="true" /> Loading…
        </p>
      ) : (
        <div className="space-y-4">
          {usage && (
            <div>
              <p className="text-sm text-[#0F2942]">
                <span className="font-semibold">{usd(usage.spentUsd)}</span> spent this month
                {budget !== null ? <> of {usd(budget)}</> : null} · {usage.generatedThisMonth} image
                {usage.generatedThisMonth === 1 ? "" : "s"}
                {usage.inFlight > 0 ? ` · ${usage.inFlight} in progress` : ""}
              </p>
              {budget !== null && (
                <div
                  className="mt-2 h-2 rounded-full bg-stone-100 overflow-hidden"
                  role="progressbar"
                  aria-label="AI budget used this month"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(pct)}
                >
                  <div className={`h-full rounded-full ${pct >= 90 ? "bg-[#0284C7]" : "bg-[#38BDF8]"}`} style={{ width: `${pct}%` }} />
                </div>
              )}
              {budget === null && (
                <p className="text-xs text-[#7A5F14] mt-1.5">No budget is set, so AI image generation is switched off.</p>
              )}
            </div>
          )}

          {canEdit ? (
            <form onSubmit={save} className="flex flex-col sm:flex-row sm:items-end gap-3">
              <div className="flex-1">
                <label htmlFor="ai-budget" className="block text-xs font-semibold text-stone-600 mb-1.5 uppercase tracking-wider">
                  Monthly budget (USD)
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-[#736C66]" aria-hidden="true">$</span>
                  <input
                    id="ai-budget"
                    type="number"
                    min={0}
                    step="0.01"
                    inputMode="decimal"
                    value={value}
                    onChange={(e) => {
                      setValue(e.target.value);
                      if (state === "saved" || state === "error") setState("idle");
                    }}
                    placeholder="Not set: generation off"
                    className="w-full pl-7 pr-3.5 py-2.5 text-sm rounded-xl border border-stone-200 bg-stone-50 text-[#0F2942] focus:outline-none focus:border-[#0284C7] focus:bg-white focus:ring-2 focus:ring-[#0284C7]/10"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={state === "saving"}
                className="min-h-[44px] px-5 rounded-xl bg-[#0F2942] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {state === "saving" && <Loader2 className="w-4 h-4 animate-spin motion-status" aria-hidden="true" />}
                Save budget
              </button>
            </form>
          ) : (
            <p className="text-xs text-stone-500">Only an Owner or Admin can change the budget.</p>
          )}

          <div aria-live="polite" className="min-h-[1rem]">
            {state === "saved" && (
              <p className="text-xs text-[#2F6B3A] flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> Budget saved.
              </p>
            )}
            {state === "error" && error && (
              <p className="text-xs text-[#0369A1] flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" /> {error}
              </p>
            )}
            {state !== "saved" && state !== "error" && updatedBy && (
              <p className="text-[11px] text-[#736C66]">Last changed by {updatedBy}</p>
            )}
          </div>
          <p className="text-[11px] text-[#736C66] leading-relaxed">
            Cost is calculated from the token usage OpenAI reports for each image. Running jobs are counted at the price of the
            most expensive recent image so several requests at once can&apos;t overshoot the budget.
          </p>
        </div>
      )}
    </div>
  );
}
