"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import { CalendarRange, Eye, EyeOff, Loader2, Pencil, Plus, Power, RefreshCw, Search, Ticket, Trash2, Users, X } from "lucide-react";
import { PageHeader } from "@/components/admin/ui/PageHeader";
import { TonePill, type StatusTone } from "@/components/ui/StatusTone";
import type { Coupon } from "@/lib/coupons-store";
import { ConfirmDialog } from "../products/_components/ConfirmDialog";
import { AdminToast, useAdminToast } from "../products/_components/AdminToast";

interface CategoryOption {
  id: string;
  name: string;
  slug: string;
}

interface FormState {
  code: string;
  description: string;
  discountType: "fixed" | "percentage";
  discountValue: string;
  minOrderValue: string;
  maxDiscount: string;
  startsAt: string; // datetime-local value (browser time zone)
  expiresAt: string;
  usageLimit: string;
  perCustomerLimit: string;
  applicableCategories: string[];
  isPublic: boolean;
  status: "Active" | "Inactive";
}

const EMPTY_FORM: FormState = {
  code: "",
  description: "",
  discountType: "percentage",
  discountValue: "",
  minOrderValue: "",
  maxDiscount: "",
  startsAt: "",
  expiresAt: "",
  usageLimit: "",
  perCustomerLimit: "",
  applicableCategories: [],
  isPublic: false,
  status: "Active",
};

const inputCls =
  "w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-xl border border-stone-200 bg-white text-[#0F2942] focus:outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/10";

function toLocalInput(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromLocalInput(v: string): string | null {
  if (!v) return null;
  const d = new Date(v); // parsed in the browser's time zone
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Calendar date only. Date-only values ("2026-12-31") are read as local dates, so no timezone shift. */
function fmtDate(iso?: string): string {
  if (!iso) return "—";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function couponState(c: Coupon): { label: string; tone: StatusTone } {
  const now = Date.now();
  if (c.status !== "Active") return { label: "Inactive", tone: "neutral" };
  if (c.expiresAt && new Date(c.expiresAt).getTime() < now) return { label: "Expired", tone: "danger" };
  if (c.startsAt && new Date(c.startsAt).getTime() > now) return { label: "Scheduled", tone: "acknowledged" };
  if (c.usageLimit !== undefined && (c.usedCount || 0) >= c.usageLimit) return { label: "Used up", tone: "warning" };
  return { label: "Active", tone: "success" };
}

/** Client-side checks mirror the server's (the server re-validates everything). */
function validateForm(f: FormState): Partial<Record<keyof FormState, string>> {
  const errors: Partial<Record<keyof FormState, string>> = {};
  const code = f.code.trim().toUpperCase();
  if (!/^[A-Z0-9]{3,30}$/.test(code)) errors.code = "3–30 characters, letters A–Z and digits 0–9 only (no spaces).";
  const value = Number(f.discountValue);
  if (!f.discountValue || !Number.isFinite(value) || value <= 0) errors.discountValue = "Enter a value greater than 0.";
  else if (f.discountType === "percentage" && value > 100) errors.discountValue = "A percentage cannot be more than 100.";
  if (f.minOrderValue && (!Number.isFinite(Number(f.minOrderValue)) || Number(f.minOrderValue) < 0)) {
    errors.minOrderValue = "Enter 0 or more, or leave empty.";
  }
  if (f.maxDiscount && (!Number.isFinite(Number(f.maxDiscount)) || Number(f.maxDiscount) <= 0)) {
    errors.maxDiscount = "Enter an amount greater than 0, or leave empty for no cap.";
  }
  if (f.startsAt && f.expiresAt && new Date(f.startsAt).getTime() >= new Date(f.expiresAt).getTime()) {
    errors.expiresAt = "Expiry must be after the start date.";
  }
  for (const key of ["usageLimit", "perCustomerLimit"] as const) {
    const v = f[key];
    if (v && (!Number.isInteger(Number(v)) || Number(v) < 1)) errors[key] = "Whole number of 1 or more, or empty for unlimited.";
  }
  if (!errors.usageLimit && !errors.perCustomerLimit && f.usageLimit && f.perCustomerLimit && Number(f.perCustomerLimit) > Number(f.usageLimit)) {
    errors.perCustomerLimit = "Cannot be higher than the total usage limit.";
  }
  return errors;
}

export default function AdminCouponsPage() {
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "Active" | "Inactive">("all");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Coupon | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Coupon | null>(null);
  const { toast, show: notify, dismiss } = useAdminToast();

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [cRes, catRes] = await Promise.all([fetch("/api/coupons"), fetch("/api/categories")]);
      const cData = await cRes.json();
      if (!cRes.ok || !cData.success) throw new Error(cData.error || "Could not load coupons.");
      setCoupons(cData.coupons || []);
      const catData = await catRes.json().catch(() => ({}));
      if (Array.isArray(catData.categories)) setCategories(catData.categories);
    } catch (err: any) {
      setLoadError(err?.message || "Could not load coupons.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const errors = useMemo(() => validateForm(form), [form]);
  const hasErrors = Object.keys(errors).length > 0;

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setTouched(false);
    setFormError("");
    setFormOpen(true);
  };

  const openEdit = (c: Coupon) => {
    setEditing(c);
    setForm({
      code: c.code,
      description: c.description || "",
      discountType: c.discountType,
      discountValue: String(c.discountValue ?? ""),
      minOrderValue: c.minOrderValue ? String(c.minOrderValue) : "",
      maxDiscount: c.maxDiscount ? String(c.maxDiscount) : "",
      startsAt: toLocalInput(c.startsAt),
      expiresAt: toLocalInput(c.expiresAt),
      usageLimit: c.usageLimit !== undefined ? String(c.usageLimit) : "",
      perCustomerLimit: c.perCustomerLimit !== undefined ? String(c.perCustomerLimit) : "",
      applicableCategories: c.applicableCategories || [],
      isPublic: c.isPublic === true,
      status: c.status,
    });
    setTouched(false);
    setFormError("");
    setFormOpen(true);
  };

  const closeForm = () => {
    if (saving) return;
    setFormOpen(false);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (hasErrors) {
      setFormError("Please fix the highlighted fields.");
      return;
    }
    setSaving(true);
    setFormError("");
    // Never sends usedCount: it is maintained by the order service
    const payload = {
      ...(editing ? { id: editing.id } : {}),
      code: form.code.trim().toUpperCase(),
      description: form.description.trim(),
      discountType: form.discountType,
      discountValue: Number(form.discountValue),
      minOrderValue: form.minOrderValue ? Number(form.minOrderValue) : null,
      maxDiscount: form.discountType === "percentage" && form.maxDiscount ? Number(form.maxDiscount) : null,
      startsAt: fromLocalInput(form.startsAt),
      expiresAt: fromLocalInput(form.expiresAt),
      usageLimit: form.usageLimit ? Number(form.usageLimit) : null,
      perCustomerLimit: form.perCustomerLimit ? Number(form.perCustomerLimit) : null,
      applicableCategories: form.applicableCategories,
      isPublic: form.isPublic,
      status: form.status,
    };
    try {
      const res = await fetch("/api/coupons", {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Could not save the coupon.");
      setCoupons((prev) =>
        editing ? prev.map((c) => (c.id === editing.id ? data.coupon : c)) : [data.coupon, ...prev]
      );
      setFormOpen(false);
      notify(editing ? `Coupon ${data.coupon.code} updated.` : `Coupon ${data.coupon.code} created.`);
    } catch (err: any) {
      setFormError(err?.message || "Could not save the coupon.");
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (c: Coupon) => {
    const next = c.status === "Active" ? "Inactive" : "Active";
    setBusyId(c.id);
    try {
      const res = await fetch("/api/coupons", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: c.id, status: next }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Could not change the status.");
      setCoupons((prev) => prev.map((x) => (x.id === c.id ? data.coupon : x)));
      notify(next === "Active" ? `${c.code} activated.` : `${c.code} deactivated. Shoppers can no longer apply it.`);
    } catch (err: any) {
      notify(err?.message || "Could not change the status.", "error");
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const c = deleteTarget;
    setBusyId(c.id);
    try {
      const res = await fetch(`/api/coupons?id=${encodeURIComponent(c.id)}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Could not delete the coupon.");
      setCoupons((prev) => prev.filter((x) => x.id !== c.id));
      notify(`Coupon ${c.code} deleted.`);
    } catch (err: any) {
      notify(err?.message || "Could not delete the coupon.", "error");
    } finally {
      setBusyId(null);
      setDeleteTarget(null);
    }
  };

  const visible = coupons.filter((c) => {
    const term = search.trim().toLowerCase();
    const matches = !term || c.code.toLowerCase().includes(term) || (c.description || "").toLowerCase().includes(term);
    const statusOk = statusFilter === "all" || c.status === statusFilter;
    return matches && statusOk;
  });

  const categoryName = (slug: string) => categories.find((c) => c.slug === slug)?.name || slug.replace(/-/g, " ");
  const fieldError = (k: keyof FormState) => (touched ? errors[k] : undefined);

  return (
    <AdminShell title="Coupons">
      <AdminToast toast={toast} onDismiss={dismiss} />
      <ConfirmDialog
        open={deleteTarget !== null}
        tone="danger"
        title={`Delete coupon ${deleteTarget?.code ?? ""}?`}
        description="Only coupons that were never used on an order can be deleted. A used coupon must be deactivated instead so order history stays accurate."
        confirmLabel="Delete coupon"
        busy={Boolean(deleteTarget && busyId === deleteTarget.id)}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <div className="mb-6">
        <PageHeader
          icon={Ticket}
          eyebrow="Sales"
          title="Coupons"
          description="Discount codes with a date window and usage limits. Usage updates automatically as orders are placed."
          actions={
            <>
              <button
                type="button"
                onClick={load}
                aria-label="Refresh coupons"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-stone-600 transition-colors duration-fast"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin motion-status text-[#0284C7]" : ""}`} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={openCreate}
                className="min-h-[44px] inline-flex items-center gap-2 px-4 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold shadow-md transition-colors duration-fast active:scale-[0.98]"
              >
                <Plus className="w-4 h-4" aria-hidden="true" /> New coupon
              </button>
            </>
          }
        />
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#736C66]" aria-hidden="true" />
          <label htmlFor="coupon-search" className="sr-only">Search coupons</label>
          <input
            id="coupon-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search code or description"
            className={inputCls + " pl-9"}
          />
        </div>
        <label htmlFor="coupon-status-filter" className="sr-only">Filter by status</label>
        <select
          id="coupon-status-filter"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          className={inputCls + " sm:w-48"}
        >
          <option value="all">All statuses</option>
          <option value="Active">Active</option>
          <option value="Inactive">Inactive</option>
        </select>
      </div>

      <div className="bg-[#F4FAFF] rounded-2xl border border-stone-200/70 overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-[#736C66] flex flex-col items-center gap-2" role="status">
            <Loader2 className="w-6 h-6 animate-spin text-[#0284C7]" aria-hidden="true" />
            <span className="text-sm">Loading coupons…</span>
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
            <Ticket className="w-8 h-8 mx-auto mb-2 text-stone-300" aria-hidden="true" />
            <p className="font-semibold text-stone-700 mb-1">{coupons.length ? "No coupons match" : "No coupons yet"}</p>
            <p className="text-xs">Create a coupon to offer a discount at checkout.</p>
          </div>
        ) : (
          <ul className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4 p-4" aria-label="Coupons">
            {visible.map((c) => {
              const state = couponState(c);
              const used = c.usedCount || 0;
              const limited = c.usageLimit !== undefined;
              const pct = limited && c.usageLimit ? Math.min(100, (used / c.usageLimit) * 100) : 0;
              const live = state.label === "Active";
              return (
                <li
                  key={c.id}
                  className={`relative flex rounded-2xl border bg-white overflow-hidden transition-shadow duration-fast [@media(hover:hover)]:hover:shadow-card ${
                    live ? "border-stone-200" : "border-stone-200/70"
                  }`}
                >
                  {/* Ticket stub: the discount headline */}
                  <div
                    className={`relative w-28 shrink-0 flex flex-col items-center justify-center text-center px-2 py-4 ${
                      live ? "bg-[#0284C7] text-white" : "bg-[#E8F4FD] text-[#66584E]"
                    }`}
                  >
                    <span className="font-serif text-2xl font-bold leading-none">
                      {c.discountType === "percentage" ? `${c.discountValue}%` : `₹${c.discountValue}`}
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-[0.16em] mt-1 opacity-90">off</span>
                    {c.discountType === "percentage" && c.maxDiscount ? (
                      <span className="text-[10px] mt-1.5 opacity-90">up to ₹{c.maxDiscount}</span>
                    ) : null}
                    {/* perforation */}
                    <span aria-hidden="true" className="absolute -right-2 top-0 bottom-0 flex flex-col justify-around py-2">
                      {Array.from({ length: 7 }).map((_, i) => (
                        <span key={i} className="w-4 h-4 rounded-full bg-[#F4FAFF]" />
                      ))}
                    </span>
                  </div>

                  <div className="flex-1 min-w-0 p-4 pl-5 flex flex-col gap-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-mono font-bold text-[15px] tracking-wider text-[#0F2942] break-all">{c.code}</p>
                        {c.description && <p className="text-xs text-stone-500 mt-0.5 line-clamp-2">{c.description}</p>}
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <TonePill tone={state.tone}>{state.label}</TonePill>
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-semibold ${c.isPublic ? "text-[#2F6B3A]" : "text-stone-500"}`}
                          title={
                            c.isPublic
                              ? "Shown to all shoppers in the cart's Available Offers list"
                              : "Not listed anywhere. Works only for people who have the code"
                          }
                        >
                          {c.isPublic ? <Eye className="w-3.5 h-3.5" aria-hidden="true" /> : <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />}
                          {c.isPublic ? "Public" : "Private"}
                        </span>
                      </div>
                    </div>

                    <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11.5px]">
                      <div>
                        <dt className="text-[#736C66]">Min. order</dt>
                        <dd className="font-semibold text-stone-700">{c.minOrderValue ? `₹${c.minOrderValue}` : "None"}</dd>
                      </div>
                      <div>
                        <dt className="text-[#736C66]">Applies to</dt>
                        <dd className="font-semibold text-stone-700 truncate">
                          {c.applicableCategories && c.applicableCategories.length
                            ? c.applicableCategories.map(categoryName).join(", ")
                            : "Whole cart"}
                        </dd>
                      </div>
                      <div className="col-span-2 flex items-center gap-1.5 text-stone-600">
                        <CalendarRange className="w-3.5 h-3.5 text-[#736C66] shrink-0" aria-hidden="true" />
                        <dt className="sr-only">Valid</dt>
                        <dd>
                          {c.startsAt ? fmtDate(c.startsAt) : "Now"} – {c.expiresAt ? fmtDate(c.expiresAt) : "no end date"}
                        </dd>
                      </div>
                    </dl>

                    <div>
                      <div className="flex items-center justify-between text-[11.5px]">
                        <span className="text-stone-500">
                          Used <span className="font-bold text-[#0F2942] tabular-nums">{used}</span>
                          {limited ? <> of {c.usageLimit}</> : " · no total limit"}
                        </span>
                        <span className="inline-flex items-center gap-1 text-stone-500">
                          <Users className="w-3 h-3" aria-hidden="true" />
                          {c.perCustomerLimit !== undefined ? `${c.perCustomerLimit} per customer` : "Any number per customer"}
                        </span>
                      </div>
                      {limited && (
                        <div
                          className="mt-1.5 h-1.5 rounded-full bg-stone-100 overflow-hidden"
                          role="progressbar"
                          aria-label={`${c.code} usage`}
                          aria-valuemin={0}
                          aria-valuemax={c.usageLimit}
                          aria-valuenow={used}
                        >
                          <span
                            className={`block h-full rounded-full origin-left transition-transform duration-slow ease-standard ${
                              pct >= 100 ? "bg-[#38BDF8]" : "bg-[#0F2942]"
                            }`}
                            style={{ transform: `scaleX(${pct / 100})` }}
                          />
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1 pt-1 mt-auto border-t border-stone-100 -mx-1">
                      <button
                        type="button"
                        onClick={() => openEdit(c)}
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-semibold text-stone-600 hover:text-[#0284C7] hover:bg-brand-primaryLight transition-colors duration-fast"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleStatus(c)}
                        disabled={busyId === c.id}
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-semibold text-stone-600 hover:bg-stone-100 disabled:opacity-50 transition-colors duration-fast"
                      >
                        {busyId === c.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin motion-status" aria-hidden="true" />
                        ) : (
                          <Power className={`w-3.5 h-3.5 ${c.status === "Active" ? "text-[#2F6B3A]" : ""}`} aria-hidden="true" />
                        )}
                        {c.status === "Active" ? "Deactivate" : "Activate"}
                      </button>
                      {used === 0 ? (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(c)}
                          aria-label={`Delete coupon ${c.code}`}
                          className="ml-auto min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-[#736C66] hover:text-[#0284C7] hover:bg-red-50 transition-colors duration-fast"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      ) : (
                        <span className="ml-auto text-[10.5px] text-[#736C66] pr-2">Used — deactivate instead of deleting</span>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {formOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-black/40" aria-hidden="true" onClick={closeForm} />
          <CouponFormPanel
            title={editing ? `Edit coupon ${editing.code}` : "New coupon"}
            editing={editing}
            form={form}
            setForm={setForm}
            categories={categories}
            fieldError={fieldError}
            formError={formError}
            saving={saving}
            onSubmit={submit}
            onClose={closeForm}
          />
        </div>
      )}
    </AdminShell>
  );
}

function CouponFormPanel({
  title,
  editing,
  form,
  setForm,
  categories,
  fieldError,
  formError,
  saving,
  onSubmit,
  onClose,
}: {
  title: string;
  editing: Coupon | null;
  form: FormState;
  setForm: React.Dispatch<React.SetStateAction<FormState>>;
  categories: CategoryOption[];
  fieldError: (k: keyof FormState) => string | undefined;
  formError: string;
  saving: boolean;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}) {
  const firstFieldRef = React.useRef<HTMLInputElement>(null);
  const closeRef = React.useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  // Focus the first field once when the panel opens; Escape closes it; focus returns to the opener
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    firstFieldRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, []);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));

  const err = (k: keyof FormState) =>
    fieldError(k) ? (
      <p id={`err-${k}`} className="mt-1 text-xs text-red-700">
        {fieldError(k)}
      </p>
    ) : null;
  const aria = (k: keyof FormState) =>
    fieldError(k) ? { "aria-invalid": true as const, "aria-describedby": `err-${k}` } : {};

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="coupon-form-title"
      className="relative w-full max-w-xl h-full bg-white shadow-2xl flex flex-col"
    >
      <div className="flex items-center justify-between px-6 py-4 border-b border-stone-100">
        <h2 id="coupon-form-title" className="text-lg font-bold text-[#0F2942]">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-stone-100 text-stone-500"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>
      <form onSubmit={onSubmit} noValidate className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
        {formError && (
          <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
            {formError}
          </div>
        )}
        {editing && (
          <p className="text-xs text-stone-500 bg-stone-50 border border-stone-200 rounded-xl p-3">
            Used on {editing.usedCount || 0} order{(editing.usedCount || 0) === 1 ? "" : "s"} so far. This count is kept
            by checkout and cannot be edited here.
          </p>
        )}

        <div>
          <label htmlFor="cf-code" className="block text-xs font-semibold text-stone-700 mb-1.5">
            Code <span className="text-red-500">*</span>
          </label>
          <input
            id="cf-code"
            ref={firstFieldRef}
            value={form.code}
            onChange={(e) => set("code", e.target.value.toUpperCase().replace(/\s+/g, ""))}
            placeholder="e.g. WELCOME10"
            autoComplete="off"
            className={inputCls + " font-mono uppercase"}
            {...aria("code")}
          />
          {err("code")}
        </div>

        <div>
          <label htmlFor="cf-desc" className="block text-xs font-semibold text-stone-700 mb-1.5">
            Description (shown to shoppers)
          </label>
          <input
            id="cf-desc"
            value={form.description}
            onChange={(e) => set("description", e.target.value)}
            maxLength={255}
            placeholder="e.g. 10% off your first order"
            className={inputCls}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="cf-type" className="block text-xs font-semibold text-stone-700 mb-1.5">
              Discount type
            </label>
            <select
              id="cf-type"
              value={form.discountType}
              onChange={(e) => set("discountType", e.target.value as FormState["discountType"])}
              className={inputCls}
            >
              <option value="percentage">Percentage (%)</option>
              <option value="fixed">Fixed amount (₹)</option>
            </select>
          </div>
          <div>
            <label htmlFor="cf-value" className="block text-xs font-semibold text-stone-700 mb-1.5">
              Value {form.discountType === "percentage" ? "(%)" : "(₹)"} <span className="text-red-500">*</span>
            </label>
            <input
              id="cf-value"
              type="number"
              min={0}
              max={form.discountType === "percentage" ? 100 : undefined}
              step="any"
              value={form.discountValue}
              onChange={(e) => set("discountValue", e.target.value)}
              className={inputCls}
              {...aria("discountValue")}
            />
            {err("discountValue")}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="cf-min" className="block text-xs font-semibold text-stone-700 mb-1.5">
              Minimum order (₹)
            </label>
            <input
              id="cf-min"
              type="number"
              min={0}
              value={form.minOrderValue}
              onChange={(e) => set("minOrderValue", e.target.value)}
              placeholder="No minimum"
              className={inputCls}
              {...aria("minOrderValue")}
            />
            {err("minOrderValue")}
          </div>
          {form.discountType === "percentage" && (
            <div>
              <label htmlFor="cf-max" className="block text-xs font-semibold text-stone-700 mb-1.5">
                Maximum discount (₹)
              </label>
              <input
                id="cf-max"
                type="number"
                min={0}
                value={form.maxDiscount}
                onChange={(e) => set("maxDiscount", e.target.value)}
                placeholder="No cap"
                className={inputCls}
                {...aria("maxDiscount")}
              />
              {err("maxDiscount")}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="cf-start" className="block text-xs font-semibold text-stone-700 mb-1.5">
              Starts
            </label>
            <input
              id="cf-start"
              type="datetime-local"
              value={form.startsAt}
              onChange={(e) => set("startsAt", e.target.value)}
              className={inputCls}
            />
            <p className="mt-1 text-[11px] text-stone-500">Empty = valid immediately.</p>
          </div>
          <div>
            <label htmlFor="cf-exp" className="block text-xs font-semibold text-stone-700 mb-1.5">
              Expires
            </label>
            <input
              id="cf-exp"
              type="datetime-local"
              value={form.expiresAt}
              onChange={(e) => set("expiresAt", e.target.value)}
              className={inputCls}
              {...aria("expiresAt")}
            />
            {err("expiresAt")}
            {!fieldError("expiresAt") && <p className="mt-1 text-[11px] text-stone-500">Empty = never expires.</p>}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="cf-limit" className="block text-xs font-semibold text-stone-700 mb-1.5">
              Total usage limit
            </label>
            <input
              id="cf-limit"
              type="number"
              min={1}
              step={1}
              value={form.usageLimit}
              onChange={(e) => set("usageLimit", e.target.value)}
              placeholder="Unlimited"
              className={inputCls}
              {...aria("usageLimit")}
            />
            {err("usageLimit")}
          </div>
          <div>
            <label htmlFor="cf-per" className="block text-xs font-semibold text-stone-700 mb-1.5">
              Uses per customer
            </label>
            <input
              id="cf-per"
              type="number"
              min={1}
              step={1}
              value={form.perCustomerLimit}
              onChange={(e) => set("perCustomerLimit", e.target.value)}
              placeholder="Unlimited"
              className={inputCls}
              {...aria("perCustomerLimit")}
            />
            {err("perCustomerLimit")}
          </div>
        </div>

        <fieldset>
          <legend className="block text-xs font-semibold text-stone-700 mb-1.5">Limit to categories</legend>
          <p className="text-[11px] text-stone-500 mb-2">None selected = the discount applies to the whole cart.</p>
          <div className="flex flex-wrap gap-2">
            {categories.length === 0 && <span className="text-xs text-[#736C66]">No categories loaded.</span>}
            {categories.map((cat) => {
              const checked = form.applicableCategories.includes(cat.slug);
              return (
                <label
                  key={cat.id}
                  className={`min-h-[40px] inline-flex items-center gap-2 px-3 rounded-xl border text-xs font-semibold cursor-pointer ${
                    checked ? "border-[#0284C7] bg-[#E0F2FE] text-[#0284C7]" : "border-stone-200 text-stone-600"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      set(
                        "applicableCategories",
                        checked
                          ? form.applicableCategories.filter((s) => s !== cat.slug)
                          : [...form.applicableCategories, cat.slug]
                      )
                    }
                    className="accent-[#0284C7]"
                  />
                  {cat.name}
                </label>
              );
            })}
          </div>
        </fieldset>

        <div>
          <p className="block text-xs font-semibold text-stone-700 mb-1.5">Visibility</p>
          <label
            htmlFor="cf-is-public"
            className={`min-h-[44px] flex items-start gap-3 px-4 py-3 rounded-xl border cursor-pointer ${
              form.isPublic ? "border-[#0284C7] bg-[#E0F2FE]" : "border-stone-200"
            }`}
          >
            <input
              id="cf-is-public"
              type="checkbox"
              checked={form.isPublic}
              onChange={(e) => set("isPublic", e.target.checked)}
              aria-describedby="cf-is-public-help"
              className="mt-0.5 w-4 h-4 accent-[#0284C7]"
            />
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-[#0F2942]">Show in cart offers (public)</span>
              <span id="cf-is-public-help" className="block text-xs text-stone-500 mt-0.5">
                {form.isPublic
                  ? "Every shopper sees this code in the cart's Available Offers list while it is active."
                  : "Private: the code is not listed anywhere. It still works for anyone who types it in at cart or checkout."}
              </span>
            </span>
          </label>
        </div>

        <fieldset>
          <legend className="block text-xs font-semibold text-stone-700 mb-1.5">Status</legend>
          <div className="flex gap-2">
            {(["Active", "Inactive"] as const).map((st) => (
              <label
                key={st}
                className={`min-h-[44px] inline-flex items-center gap-2 px-4 rounded-xl border text-sm font-semibold cursor-pointer ${
                  form.status === st ? "border-[#0284C7] bg-[#E0F2FE] text-[#0284C7]" : "border-stone-200 text-stone-600"
                }`}
              >
                <input
                  type="radio"
                  name="cf-status"
                  checked={form.status === st}
                  onChange={() => set("status", st)}
                  className="accent-[#0284C7]"
                />
                {st}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="sticky bottom-0 -mx-6 px-6 py-4 bg-white border-t border-stone-100 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="min-h-[44px] px-5 rounded-xl border border-stone-200 text-sm font-semibold text-stone-700 hover:bg-stone-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] inline-flex items-center gap-2 px-6 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold disabled:opacity-60"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            {saving ? "Saving…" : editing ? "Save coupon" : "Create coupon"}
          </button>
        </div>
      </form>
    </div>
  );
}
