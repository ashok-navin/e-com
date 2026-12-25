"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AdminShell } from "@/components/admin/AdminShell";
import { PageTitle } from "@/components/admin/ui/PageHeader";
import { AlertTriangle, Boxes, History, Loader2, RefreshCw, Search, SlidersHorizontal, X } from "lucide-react";
import type { InventoryMovement, StockOverviewItem } from "@/lib/inventory-store";
import { AdminToast, useAdminToast } from "../products/_components/AdminToast";

type Level = "all" | "low" | "out" | "attention" | "ok";
type Mode = "add" | "remove" | "set";

const REASONS: { value: string; label: string }[] = [
  { value: "manual_adjustment", label: "Manual adjustment" },
  { value: "correction", label: "Stock count correction" },
  { value: "return", label: "Customer return" },
  { value: "damaged", label: "Damaged / written off" },
  { value: "initial", label: "Initial stock" },
];

const inputCls =
  "w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-xl border border-stone-200 bg-white text-[#0F2942] focus:outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/10";

function levelBadge(item: StockOverviewItem) {
  switch (item.level) {
    case "out":
      return <span className="text-xs px-2.5 py-1 rounded-full font-semibold border bg-red-50 text-red-700 border-red-200">Out of stock</span>;
    case "low":
      return <span className="text-xs px-2.5 py-1 rounded-full font-semibold border bg-amber-50 text-amber-800 border-amber-200">Low stock</span>;
    case "untracked":
      return <span className="text-xs px-2.5 py-1 rounded-full font-semibold border bg-stone-50 text-stone-600 border-stone-200">Not tracked</span>;
    default:
      return <span className="text-xs px-2.5 py-1 rounded-full font-semibold border bg-emerald-50 text-emerald-800 border-emerald-200">In stock</span>;
  }
}

function fmtTime(iso: string) {
  return new Date(iso).toLocaleString([], { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export default function AdminInventoryPage() {
  const [items, setItems] = useState<StockOverviewItem[]>([]);
  const [historyAvailable, setHistoryAvailable] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState<"all" | "product" | "combo">("all");
  const [level, setLevel] = useState<Level>("all");
  const [showArchived, setShowArchived] = useState(false);

  // The dashboard's "Open inventory" link arrives as ?level=attention
  useEffect(() => {
    const l = new URLSearchParams(window.location.search).get("level");
    if (l === "low" || l === "out" || l === "attention") setLevel(l);
  }, []);

  const [adjusting, setAdjusting] = useState<StockOverviewItem | null>(null);
  const [historyFor, setHistoryFor] = useState<StockOverviewItem | null>(null);
  const { toast, show: notify, dismiss } = useAdminToast();

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const res = await fetch("/api/admin/inventory");
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Could not load inventory.");
      setItems(data.items || []);
      setHistoryAvailable(Boolean(data.historyAvailable));
    } catch (err: any) {
      setLoadError(err?.message || "Could not load inventory.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const counts = useMemo(() => {
    const active = items.filter((i) => !i.archived);
    return {
      out: active.filter((i) => i.level === "out").length,
      low: active.filter((i) => i.level === "low").length,
    };
  }, [items]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return items
      .filter((i) => showArchived || !i.archived)
      .filter((i) => kind === "all" || i.kind === kind)
      .filter((i) =>
        level === "all"
          ? true
          : level === "attention"
          ? i.level === "low" || i.level === "out"
          : i.level === level
      )
      .filter(
        (i) =>
          !term ||
          i.name.toLowerCase().includes(term) ||
          (i.sku || "").toLowerCase().includes(term) ||
          i.id.toLowerCase().includes(term) ||
          (i.category || "").toLowerCase().includes(term)
      )
      .sort((a, b) => {
        // Out of stock first, then low stock, then the rest by name
        const rank = (x: StockOverviewItem) => (x.level === "out" ? 0 : x.level === "low" ? 1 : 2);
        return rank(a) - rank(b) || a.name.localeCompare(b.name);
      });
  }, [items, search, kind, level, showArchived]);

  const onAdjusted = (item: StockOverviewItem, stockAfter: number, recorded: boolean) => {
    setItems((prev) =>
      prev.map((i) => {
        if (i.id !== item.id || i.kind !== item.kind) return i;
        const lvl: StockOverviewItem["level"] = stockAfter <= 0 ? "out" : stockAfter <= i.lowStockThreshold ? "low" : "ok";
        return { ...i, stock: stockAfter, inStock: stockAfter > 0, level: lvl };
      })
    );
    notify(
      `${item.name}: stock is now ${stockAfter}.` + (recorded ? " Recorded in the movement history." : "")
    );
  };

  return (
    <AdminShell title="Inventory">
      <AdminToast toast={toast} onDismiss={dismiss} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 animate-enter">
        <PageTitle icon={Boxes} eyebrow="Catalogue" title="Inventory" description={<>Stock levels for products and combos. Every adjustment needs a reason and is recorded with who made it.</>} />
        <button
          type="button"
          onClick={load}
          aria-label="Refresh inventory"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-stone-600 self-start"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-[#0284C7]" : ""}`} aria-hidden="true" />
        </button>
      </div>

      {!historyAvailable && (
        <div role="status" className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
          No database is connected (local file mode). Stock changes are saved, but <strong>no movement history is kept</strong>{" "}
          in this mode.
        </div>
      )}

      {!loading && !loadError && (counts.out > 0 || counts.low > 0) && (
        <div className="mb-4 flex flex-wrap gap-2">
          {counts.out > 0 && (
            <button
              type="button"
              onClick={() => setLevel("out")}
              className="min-h-[40px] inline-flex items-center gap-2 px-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm font-semibold"
            >
              <AlertTriangle className="w-4 h-4" aria-hidden="true" /> {counts.out} out of stock
            </button>
          )}
          {counts.low > 0 && (
            <button
              type="button"
              onClick={() => setLevel("low")}
              className="min-h-[40px] inline-flex items-center gap-2 px-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm font-semibold"
            >
              <AlertTriangle className="w-4 h-4" aria-hidden="true" /> {counts.low} low on stock
            </button>
          )}
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-3 mb-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#736C66]" aria-hidden="true" />
          <label htmlFor="inv-search" className="sr-only">Search inventory</label>
          <input
            id="inv-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, SKU, ID or category"
            className={inputCls + " pl-9"}
          />
        </div>
        <label htmlFor="inv-kind" className="sr-only">Item type</label>
        <select id="inv-kind" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className={inputCls + " lg:w-44"}>
          <option value="all">Products &amp; combos</option>
          <option value="product">Products</option>
          <option value="combo">Combos</option>
        </select>
        <label htmlFor="inv-level" className="sr-only">Stock level</label>
        <select id="inv-level" value={level} onChange={(e) => setLevel(e.target.value as Level)} className={inputCls + " lg:w-48"}>
          <option value="all">All stock levels</option>
          <option value="attention">Needs attention</option>
          <option value="out">Out of stock</option>
          <option value="low">Low stock</option>
          <option value="ok">In stock</option>
        </select>
        <label className="min-h-[44px] inline-flex items-center gap-2 text-sm text-stone-600 px-1 cursor-pointer">
          <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} className="w-4 h-4 accent-[#0284C7]" />
          Show archived
        </label>
      </div>

      <div className="bg-white rounded-2xl border border-stone-100 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-[#736C66] flex flex-col items-center gap-2" role="status">
            <Loader2 className="w-6 h-6 animate-spin text-[#0284C7]" aria-hidden="true" />
            <span className="text-sm">Loading stock levels…</span>
          </div>
        ) : loadError ? (
          <div className="p-8 text-center" role="alert">
            <p className="text-sm text-red-700 mb-3">{loadError}</p>
            <button type="button" onClick={load} className="min-h-[44px] px-4 rounded-xl border border-stone-200 text-sm font-semibold">
              Try again
            </button>
          </div>
        ) : visible.length === 0 ? (
          <div className="p-12 text-center text-stone-500">
            <p className="font-semibold text-stone-700">No items match these filters.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-stone-100 bg-stone-50 text-left text-xs font-semibold text-stone-500 uppercase tracking-wider">
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3 text-right">Stock</th>
                  <th className="px-4 py-3 text-right">Low at</th>
                  <th className="px-4 py-3">Level</th>
                  <th className="px-4 py-3">Listing</th>
                  <th className="px-4 py-3 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-50">
                {visible.map((i) => (
                  <tr
                    key={`${i.kind}-${i.id}`}
                    className={
                      i.level === "out" && !i.archived
                        ? "bg-red-50/40"
                        : i.level === "low" && !i.archived
                        ? "bg-amber-50/40"
                        : undefined
                    }
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {i.image && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={i.image} alt="" className="w-10 h-10 rounded-lg object-contain border border-stone-200 bg-white" />
                        )}
                        <div className="min-w-0">
                          {i.kind === "product" ? (
                            <Link href={`/admin/products/edit/${encodeURIComponent(i.id)}`} className="font-semibold text-[#0F2942] hover:text-[#0284C7]">
                              {i.name}
                            </Link>
                          ) : (
                            <span className="font-semibold text-[#0F2942]">{i.name}</span>
                          )}
                          <div className="text-xs text-[#736C66]">{i.category}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-stone-600 capitalize">{i.kind}</td>
                    <td className="px-4 py-3 font-mono text-xs text-stone-600">{i.sku || "—"}</td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums">
                      <span className={i.level === "out" ? "text-red-700" : i.level === "low" ? "text-amber-800" : "text-[#0F2942]"}>
                        {i.stock === null ? "—" : i.stock}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right text-stone-500 tabular-nums">{i.stock === null ? "—" : i.lowStockThreshold}</td>
                    <td className="px-4 py-3">{levelBadge(i)}</td>
                    <td className="px-4 py-3 text-xs">
                      {i.archived ? (
                        <span className="px-2 py-1 rounded-full bg-stone-200 text-stone-700 font-semibold">Archived</span>
                      ) : (
                        <span className={i.status === "Published" ? "text-emerald-700 font-semibold" : "text-amber-700 font-semibold"}>{i.status}</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setAdjusting(i)}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 rounded-xl bg-[#0F2942] hover:bg-[#0284C7] text-white text-xs font-bold"
                          aria-label={`Adjust stock of ${i.name}`}
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" /> Adjust
                        </button>
                        <button
                          type="button"
                          onClick={() => setHistoryFor(i)}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 rounded-xl border border-stone-200 hover:bg-stone-50 text-stone-700 text-xs font-semibold"
                          aria-label={`Stock history of ${i.name}`}
                        >
                          <History className="w-3.5 h-3.5" aria-hidden="true" /> History
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {adjusting && (
        <AdjustDialog
          item={adjusting}
          historyAvailable={historyAvailable}
          onClose={() => setAdjusting(null)}
          onDone={(stockAfter, recorded) => {
            onAdjusted(adjusting, stockAfter, recorded);
            setAdjusting(null);
          }}
        />
      )}
      {historyFor && (
        <HistoryDrawer item={historyFor} historyAvailable={historyAvailable} onClose={() => setHistoryFor(null)} />
      )}
    </AdminShell>
  );
}

/* ───────────── Adjust dialog ───────────── */

function useDialogFocus(onClose: () => void, busy = false) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  const busyRef = useRef(busy);
  useEffect(() => {
    closeRef.current = onClose;
    busyRef.current = busy;
  });
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const first = panelRef.current?.querySelector<HTMLElement>("[data-autofocus]") || panelRef.current;
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busyRef.current) closeRef.current();
      if (e.key === "Tab" && panelRef.current) {
        const f = panelRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled])'
        );
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) {
          e.preventDefault();
          f[f.length - 1].focus();
        } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) {
          e.preventDefault();
          f[0].focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, []);
  return panelRef;
}

function AdjustDialog({
  item,
  historyAvailable,
  onClose,
  onDone,
}: {
  item: StockOverviewItem;
  historyAvailable: boolean;
  onClose: () => void;
  onDone: (stockAfter: number, recorded: boolean) => void;
}) {
  const untracked = item.stock === null;
  const [mode, setMode] = useState<Mode>(untracked ? "set" : "add");
  const [qty, setQty] = useState("");
  const [reason, setReason] = useState(untracked ? "initial" : "manual_adjustment");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const panelRef = useDialogFocus(onClose, busy);

  const current = item.stock ?? 0;
  const n = Number(qty);
  const qtyValid = qty !== "" && Number.isInteger(n) && (mode === "set" ? n >= 0 : n > 0);
  const resulting = !qtyValid ? null : mode === "add" ? current + n : mode === "remove" ? current - n : n;
  const belowZero = resulting !== null && resulting < 0;
  const unchanged = resulting !== null && resulting === current && !untracked;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qtyValid) {
      setError(mode === "set" ? "Enter the new stock level (0 or more)." : "Enter a whole number greater than 0.");
      return;
    }
    if (belowZero) {
      setError(`You can remove at most ${current}.`);
      return;
    }
    if (unchanged) {
      setError("That is the current stock level; nothing to change.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const body: Record<string, unknown> = { kind: item.kind, id: item.id, reason, note: note.trim() || undefined };
      if (mode === "set") body.setTo = n;
      else body.change = mode === "add" ? n : -n;
      const res = await fetch("/api/admin/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Could not update stock.");
      onDone(Number(data.result.stockAfter), Boolean(data.result.movementRecorded));
    } catch (err: any) {
      setError(err?.message || "Could not update stock.");
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" aria-hidden="true" onClick={() => !busy && onClose()} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="adjust-title"
        tabIndex={-1}
        className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-stone-200 p-6"
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <h2 id="adjust-title" className="text-base font-bold text-[#0F2942]">
              Adjust stock
            </h2>
            <p className="text-sm text-stone-600">{item.name}</p>
            <p className="text-xs text-stone-500 mt-0.5">
              Current stock: <strong>{untracked ? "not tracked" : current}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close"
            className="min-w-[44px] min-h-[44px] -m-2 flex items-center justify-center rounded-xl hover:bg-stone-100 text-stone-500"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={submit} noValidate className="space-y-4">
          {error && (
            <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
              {error}
            </div>
          )}
          <fieldset>
            <legend className="block text-xs font-semibold text-stone-700 mb-1.5">Change</legend>
            <div className="grid grid-cols-3 gap-1 bg-stone-100 p-1 rounded-xl">
              {(
                [
                  ["add", "Add"],
                  ["remove", "Remove"],
                  ["set", "Set to"],
                ] as const
              ).map(([m, label]) => (
                <label
                  key={m}
                  className={`min-h-[40px] flex items-center justify-center rounded-lg text-sm font-semibold cursor-pointer ${
                    mode === m ? "bg-white shadow-xs text-[#0284C7]" : "text-stone-600"
                  } ${untracked && m !== "set" ? "opacity-40 cursor-not-allowed" : ""}`}
                >
                  <input
                    type="radio"
                    name="adjust-mode"
                    value={m}
                    checked={mode === m}
                    disabled={untracked && m !== "set"}
                    onChange={() => setMode(m)}
                    className="sr-only"
                  />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <label htmlFor="adjust-qty" className="block text-xs font-semibold text-stone-700 mb-1.5">
              {mode === "set" ? "New stock level" : "Quantity"}
            </label>
            <input
              id="adjust-qty"
              data-autofocus
              type="number"
              inputMode="numeric"
              min={mode === "set" ? 0 : 1}
              step={1}
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor="adjust-reason" className="block text-xs font-semibold text-stone-700 mb-1.5">
              Reason
            </label>
            <select id="adjust-reason" value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls}>
              {REASONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="adjust-note" className="block text-xs font-semibold text-stone-700 mb-1.5">
              Note (optional)
            </label>
            <textarea
              id="adjust-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
              rows={2}
              placeholder="e.g. Recount after delivery from supplier"
              className={inputCls + " resize-none"}
            />
          </div>

          <div role="status" aria-live="polite" className="p-3 rounded-xl bg-stone-50 border border-stone-200 text-sm">
            {resulting === null ? (
              <span className="text-stone-500">Enter a quantity to preview the result.</span>
            ) : belowZero ? (
              <span className="text-red-700 font-semibold">Stock cannot go below 0 (only {current} in stock).</span>
            ) : (
              <span>
                Stock after this change:{" "}
                <strong className={resulting === 0 ? "text-red-700" : resulting <= item.lowStockThreshold ? "text-amber-800" : "text-[#0F2942]"}>
                  {untracked ? "" : `${current} → `}
                  {resulting}
                </strong>
                {resulting === 0 && " (will show as out of stock)"}
              </span>
            )}
          </div>
          {!historyAvailable && (
            <p className="text-xs text-amber-800">Local file mode: this change will not appear in a movement history.</p>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="min-h-[44px] px-5 rounded-xl border border-stone-200 text-sm font-semibold text-stone-700 hover:bg-stone-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || belowZero}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-6 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold disabled:opacity-60"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              {busy ? "Saving…" : "Save adjustment"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ───────────── History drawer ───────────── */

function HistoryDrawer({
  item,
  historyAvailable,
  onClose,
}: {
  item: StockOverviewItem;
  historyAvailable: boolean;
  onClose: () => void;
}) {
  const [movements, setMovements] = useState<InventoryMovement[] | null>(null);
  const [error, setError] = useState("");
  const panelRef = useDialogFocus(onClose);

  useEffect(() => {
    let alive = true;
    fetch(`/api/admin/inventory?id=${encodeURIComponent(item.id)}&kind=${item.kind}`)
      .then((r) => r.json())
      .then((data) => {
        if (!alive) return;
        if (!data.success) throw new Error(data.error || "Could not load history.");
        setMovements(data.movements || []);
      })
      .catch((err) => alive && setError(err?.message || "Could not load history."));
    return () => {
      alive = false;
    };
  }, [item.id, item.kind]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/40" aria-hidden="true" onClick={onClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="history-title"
        tabIndex={-1}
        className="relative w-full max-w-lg h-full bg-white shadow-2xl flex flex-col"
      >
        <div className="flex items-start justify-between gap-3 px-6 py-4 border-b border-stone-100">
          <div>
            <h2 id="history-title" className="text-lg font-bold text-[#0F2942]">
              Stock history
            </h2>
            <p className="text-sm text-stone-600">
              {item.name} · now {item.stock === null ? "not tracked" : item.stock}
            </p>
          </div>
          <button
            type="button"
            data-autofocus
            onClick={onClose}
            aria-label="Close history"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-stone-100 text-stone-500"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {!historyAvailable ? (
            <p className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3">
              No movement history is kept in local file mode (no database connected).
            </p>
          ) : error ? (
            <p role="alert" className="text-sm text-red-700">{error}</p>
          ) : movements === null ? (
            <div role="status" className="flex items-center gap-2 text-sm text-stone-500">
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Loading history…
            </div>
          ) : movements.length === 0 ? (
            <p className="text-sm text-stone-500">No stock movements recorded for this item yet.</p>
          ) : (
            <ol className="space-y-3">
              {movements.map((m) => (
                <li key={m.id} className="rounded-xl border border-stone-200 p-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-semibold text-[#0F2942]">{m.reasonLabel}</span>
                    <span
                      className={`text-sm font-bold tabular-nums ${m.change > 0 ? "text-emerald-700" : m.change < 0 ? "text-red-700" : "text-stone-600"}`}
                    >
                      {m.change > 0 ? `+${m.change}` : m.change}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-stone-600 flex flex-wrap gap-x-3 gap-y-1">
                    <span>Stock after: <strong>{m.stockAfter ?? "—"}</strong></span>
                    <span>By: {m.actor}</span>
                    <time dateTime={m.createdAt}>{fmtTime(m.createdAt)}</time>
                    {m.orderId && (
                      <Link href={`/admin/orders?id=${encodeURIComponent(m.orderId)}`} className="underline text-[#0284C7]">
                        Order {m.orderId}
                      </Link>
                    )}
                  </div>
                  {m.note && <p className="mt-1.5 text-xs text-stone-500">{m.note}</p>}
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}
