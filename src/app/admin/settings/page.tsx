"use client";
import React, { useState, useEffect } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { AiBudgetCard } from "@/components/admin/AiBudgetCard";
import Link from "next/link";
import {
  Store,
  Shield,
  Save,
  CheckCircle2,
  Ticket,
  ArrowRight,
  Lock,
  AlertCircle,
  Loader2,
  Mail,
  Eye,
  EyeOff,
  Truck,
} from "lucide-react";

/* ── Reusable Section & Field — DEFINED OUTSIDE TO PREVENT UNMOUNT & FOCUS LOSS ── */
const Section = ({
  icon: Icon,
  title,
  action,
  children,
}: {
  icon: any;
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) => (
  <div className="bg-white rounded-2xl border border-stone-200/90 shadow-xs p-6">
    <div className="flex items-center justify-between gap-3 mb-5 pb-4 border-b border-stone-100">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center">
          <Icon className="w-4.5 h-4.5" />
        </div>
        <h2 className="font-bold text-[#0F2942]">{title}</h2>
      </div>
      {action}
    </div>
    <div className="space-y-4">{children}</div>
  </div>
);

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div>
    <label className="block text-xs font-semibold text-stone-600 mb-1.5 uppercase tracking-wider">
      {label}
    </label>
    {children}
  </div>
);

const inputCls =
  "w-full px-3.5 py-2.5 text-sm rounded-xl border border-stone-200 bg-stone-50 text-[#0F2942] focus:outline-none focus:border-[#0284C7] focus:bg-white focus:ring-2 focus:ring-[#0284C7]/10 transition-all";

/** "" -> null so a cleared box clears the saved amount; never substitutes a default */
function amountOrNull(v: number | string): number | null {
  if (v === "" || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export default function AdminSettingsPage() {
  const [storeName, setStoreName] = useState("Buddy Craftwork");
  const [storeEmail, setStoreEmail] = useState("");
  const [storePhone, setStorePhone] = useState("");
  const [storeAddress, setStoreAddress] = useState("");
  const [shopTimings, setShopTimings] = useState("");
  const [hideEmptyCategories, setHideEmptyCategories] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState("");

  // ── SMTP Server State ──
  const [smtpHost, setSmtpHost] = useState("smtp.gmail.com");
  const [smtpPort, setSmtpPort] = useState(465);
  const [smtpUser, setSmtpUser] = useState("");
  const [smtpPass, setSmtpPass] = useState("");
  const [smtpPassSaved, setSmtpPassSaved] = useState(false);
  const [senderName, setSenderName] = useState("Buddy Craftwork");
  const [showSmtpPass, setShowSmtpPass] = useState(false);

  // ── Delivery & Shipping Tiers State ── (empty = not set; nothing is pre-filled)
  const [tier1MaxAmount, setTier1MaxAmount] = useState<number | string>("");
  const [tier1DeliveryFee, setTier1DeliveryFee] = useState<number | string>("");
  const [tier2MaxAmount, setTier2MaxAmount] = useState<number | string>("");
  const [tier2DeliveryFee, setTier2DeliveryFee] = useState<number | string>("");
  const [freeShippingMinAmount, setFreeShippingMinAmount] = useState<number | string>("");

  // Load store settings from API
  const loadSettings = async () => {
    try {
      const res = await fetch("/api/settings");
      const data = await res.json();
      if (data.success && data.settings) {
        setStoreName(data.settings.storeName || "Buddy Craftwork");
        setStoreEmail(data.settings.storeEmail || "");
        setStorePhone(data.settings.storePhone || "");
        setStoreAddress(data.settings.storeAddress || "");
        setShopTimings(data.settings.shopTimings || "");
        setHideEmptyCategories(data.settings.hideEmptyCategories !== false);
        setSmtpHost(data.settings.smtpHost || "smtp.gmail.com");
        setSmtpPort(data.settings.smtpPort || 465);
        setSmtpUser(data.settings.smtpUser || "");
        setSmtpPass("");
        setSmtpPassSaved(!!data.settings.smtpPassSet);
        setSenderName(data.settings.senderName || "Buddy Craftwork");
        setTier1MaxAmount(data.settings.tier1MaxAmount ?? "");
        setTier1DeliveryFee(data.settings.tier1DeliveryFee ?? "");
        setTier2MaxAmount(data.settings.tier2MaxAmount ?? "");
        setTier2DeliveryFee(data.settings.tier2DeliveryFee ?? "");
        setFreeShippingMinAmount(data.settings.freeShippingMinAmount ?? "");
      }
    } catch (err) {
      console.error("Failed to load settings:", err);
    }
  };

  // ── Security & Authentication State ──
  const { user, refresh } = useAdminAuth();
  const [adminEmail, setAdminEmail] = useState(user?.email || "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [savingSecurity, setSavingSecurity] = useState(false);
  const [securitySuccess, setSecuritySuccess] = useState("");
  const [securityError, setSecurityError] = useState("");

  // Load admin credentials from API
  const loadAdminAuth = async () => {
    try {
      const res = await fetch("/api/admin/auth");
      const data = await res.json();
      if (data.success && data.email) {
        setAdminEmail(data.email);
      }
    } catch (err) {
      console.error("Failed to load admin auth:", err);
    }
  };

  useEffect(() => {
    loadSettings();
    loadAdminAuth();
  }, []);

  const handleUpdateSecurity = async () => {
    setSecurityError("");
    setSecuritySuccess("");

    if (!adminEmail.trim()) {
      setSecurityError("Admin email cannot be empty.");
      return;
    }

    if (!currentPassword) {
      setSecurityError("Enter your current password to confirm this change.");
      return;
    }

    if (newPassword || confirmPassword) {
      if (newPassword !== confirmPassword) {
        setSecurityError("New password and confirm password do not match.");
        return;
      }
      if (newPassword.length < 10) {
        setSecurityError("New password must be at least 10 characters.");
        return;
      }
    }

    setSavingSecurity(true);
    try {
      const res = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          email: adminEmail.trim(),
          newPassword: newPassword || undefined,
          confirmPassword: confirmPassword || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSecuritySuccess(data.message || "Admin credentials updated successfully!");
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        await refresh();
        setTimeout(() => setSecuritySuccess(""), 5000);
      } else {
        setSecurityError(data.error || "Failed to update admin credentials.");
      }
    } catch (err) {
      console.error("Update security error:", err);
      setSecurityError("An error occurred while updating admin credentials.");
    } finally {
      setSavingSecurity(false);
    }
  };

  const handleSave = async () => {
    setSavingSettings(true);
    setSaveError("");
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeName,
          storeEmail,
          storePhone,
          storeAddress,
          shopTimings,
          hideEmptyCategories,
          smtpHost,
          smtpPort: Number(smtpPort) || 465,
          smtpUser,
          smtpPass,
          senderName,
          tier1MaxAmount: amountOrNull(tier1MaxAmount),
          tier1DeliveryFee: amountOrNull(tier1DeliveryFee),
          tier2MaxAmount: amountOrNull(tier2MaxAmount),
          tier2DeliveryFee: amountOrNull(tier2DeliveryFee),
          freeShippingMinAmount: amountOrNull(freeShippingMinAmount),
        }),
      });
      if (res.ok) {
        setSaved(true);
        setTimeout(() => setSaved(false), 2500);
      } else {
        const data = await res.json().catch(() => ({}));
        setSaveError(data.error || `Settings were not saved (HTTP ${res.status}).`);
      }
    } catch (err) {
      console.error("Failed to save settings:", err);
      setSaveError("Settings were not saved: network error. Please try again.");
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <AdminShell title="Settings">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-[#0F2942]">Settings</h1>
          <p className="text-sm text-stone-500">Manage store details, delivery charges, email and your sign-in.</p>
        </div>
        <button
          onClick={handleSave}
          disabled={savingSettings}
          className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all shadow-md cursor-pointer ${
            saved
              ? "bg-brand-primary text-white"
              : "bg-[#0284C7] hover:bg-[#0369A1] text-white hover:shadow-lg disabled:opacity-60"
          }`}
        >
          {savingSettings ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Save className="w-4 h-4" />
          )}
          {savingSettings ? "Saving..." : saved ? "Saved!" : "Save Changes"}
        </button>
      </div>

      {saveError && (
        <div role="alert" className="mb-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{saveError}</span>
        </div>
      )}

      <div className="space-y-6">
        {/* Store Info */}
        <Section icon={Store} title="Store Information">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Field label="Store Name">
              <input
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                placeholder="e.g. Buddy Craftwork"
                className={inputCls}
              />
            </Field>
            <Field label="Support Email">
              <input
                type="email"
                value={storeEmail}
                onChange={(e) => setStoreEmail(e.target.value)}
                placeholder="Pending client confirmation"
                className={inputCls}
              />
            </Field>
            <Field label="Phone Number">
              <input
                value={storePhone}
                onChange={(e) => setStorePhone(e.target.value)}
                placeholder="Pending client confirmation"
                className={inputCls}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
            <Field label="Shop Timings / Operating Hours">
              <input
                value={shopTimings}
                onChange={(e) => setShopTimings(e.target.value)}
                placeholder="e.g. Mon - Sat: 8:00 AM - 8:00 PM (Sunday Closed)"
                className={inputCls}
              />
            </Field>
            <Field label="Store Address">
              <input
                value={storeAddress}
                onChange={(e) => setStoreAddress(e.target.value)}
                placeholder="e.g. Door no., Street, City, State - PIN code"
                className={inputCls}
              />
            </Field>
          </div>

          <label className="flex items-start gap-3 pt-3 cursor-pointer">
            <input
              type="checkbox"
              checked={hideEmptyCategories}
              onChange={(e) => setHideEmptyCategories(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[#0284C7]"
              data-testid="hide-empty-categories"
            />
            <span>
              <span className="block text-sm font-medium text-[#0F2942]">Hide categories with no products</span>
              <span className="block text-xs text-stone-500">
                When on, the shop menu, category pages and filters list only categories that have published products. Direct links still open.
              </span>
            </span>
          </label>
        </Section>

        {/* ═════════════════════════════════════════════
            DELIVERY & SHIPPING CHARGES (3 TIERS)
           ═════════════════════════════════════════════ */}
        <Section icon={Truck} title="Delivery & Shipping Charges Module (3 Tiers)">
          <p className="text-xs text-stone-500 -mt-2 mb-3">
            Configure delivery fee slabs based on customer cart order value. Changes take effect across Cart Drawer, Cart page, Checkout page, and Orders automatically.
          </p>

          {/* Active Live Slabs Preview Card */}
          <div className="bg-[#F4FAFF] border border-[#CFE7FA] rounded-2xl p-4 mb-4">
            <span className="text-[11px] font-bold text-[#0284C7] uppercase tracking-wider block mb-2">
              ⚡ Active Live Shipping Rates Preview
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-white rounded-xl p-3 border border-brand-primaryLight shadow-2xs">
                <span className="text-[11px] text-stone-500 font-medium block">Tier 1 (Base Range)</span>
                <p className="text-sm font-bold text-[#0F2942] mt-0.5">
                  {tier1MaxAmount !== "" ? <>₹0 to ₹{tier1MaxAmount}</> : <span className="text-[#736C66]">not set</span>}
                </p>
                <div className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-amber-50 text-amber-800 text-xs font-bold border border-amber-200/60">
                  Delivery: {tier1DeliveryFee !== "" ? <>₹{tier1DeliveryFee}</> : "not set"}
                </div>
              </div>

              <div className="bg-white rounded-xl p-3 border border-brand-primaryLight shadow-2xs">
                <span className="text-[11px] text-stone-500 font-medium block">Tier 2 (Mid Range)</span>
                <p className="text-sm font-bold text-[#0F2942] mt-0.5">
                  {tier1MaxAmount !== "" ? <>Above ₹{tier1MaxAmount}{freeShippingMinAmount !== "" && Number(freeShippingMinAmount) > 0 ? <> (below ₹{freeShippingMinAmount})</> : null}</> : <span className="text-[#736C66]">not set</span>}
                </p>
                <div className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-800 text-xs font-bold border border-blue-200/60">
                  Delivery: {tier2DeliveryFee !== "" ? <>₹{tier2DeliveryFee}</> : "not set"}
                </div>
              </div>

              <div className="bg-white rounded-xl p-3 border border-brand-primaryLight shadow-2xs">
                <span className="text-[11px] text-stone-500 font-medium block">Tier 3 (Free Shipping)</span>
                <p className="text-sm font-bold text-[#0F2942] mt-0.5">
                  {freeShippingMinAmount !== "" && Number(freeShippingMinAmount) > 0 ? <>₹{freeShippingMinAmount} and above</> : <span className="text-[#736C66]">No free-delivery offer</span>}
                </p>
                <div className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-brand-primaryLight text-[#0284C7] text-xs font-bold border border-brand-cream200/60">
                  Delivery: FREE (₹0)
                </div>
              </div>
            </div>
          </div>

          {/* Form Fields for 3 Tiers */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Tier 1 Box */}
            <div className="border border-stone-200 rounded-2xl p-4 bg-stone-50/50 space-y-3">
              <div className="flex items-center gap-2 pb-2 border-b border-stone-200">
                <div className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                <h3 className="text-xs font-bold text-stone-800 uppercase tracking-wide">
                  Tier 1{tier1MaxAmount !== "" ? <>: Up to ₹{tier1MaxAmount}</> : null}
                </h3>
              </div>
              <Field label="Max Order Amount (₹)">
                <input
                  type="number"
                  min="0"
                  value={tier1MaxAmount}
                  onChange={(e) => setTier1MaxAmount(e.target.value)}
                  placeholder="Not set"
                  className={inputCls}
                />
                <span className="text-[10px] text-stone-500 mt-1 block">Orders up to this amount pay the Tier 1 charge.</span>
              </Field>
              <Field label="Delivery Charge (₹)">
                <input
                  type="number"
                  min="0"
                  value={tier1DeliveryFee}
                  onChange={(e) => setTier1DeliveryFee(e.target.value)}
                  placeholder="Not set"
                  className={inputCls}
                />
                <span className="text-[10px] text-stone-500 mt-1 block">Required before customers can check out.</span>
              </Field>
            </div>

            {/* Tier 2 Box */}
            <div className="border border-stone-200 rounded-2xl p-4 bg-stone-50/50 space-y-3">
              <div className="flex items-center gap-2 pb-2 border-b border-stone-200">
                <div className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                <h3 className="text-xs font-bold text-stone-800 uppercase tracking-wide">
                  Tier 2{tier1MaxAmount !== "" ? <>: Above ₹{tier1MaxAmount}</> : null}
                </h3>
              </div>
              <Field label="Max Order Amount (₹)">
                <input
                  type="number"
                  min="0"
                  value={tier2MaxAmount}
                  onChange={(e) => setTier2MaxAmount(e.target.value)}
                  placeholder="Not set"
                  className={inputCls}
                />
                <span className="text-[10px] text-stone-500 mt-1 block">For reference only; orders above Tier 1 pay the Tier 2 charge.</span>
              </Field>
              <Field label="Delivery Charge (₹)">
                <input
                  type="number"
                  min="0"
                  value={tier2DeliveryFee}
                  onChange={(e) => setTier2DeliveryFee(e.target.value)}
                  placeholder="Not set"
                  className={inputCls}
                />
                <span className="text-[10px] text-stone-500 mt-1 block">Required before customers can check out.</span>
              </Field>
            </div>

            {/* Tier 3 Box */}
            <div className="border border-stone-200 rounded-2xl p-4 bg-stone-50/50 space-y-3">
              <div className="flex items-center gap-2 pb-2 border-b border-stone-200">
                <div className="w-2.5 h-2.5 rounded-full bg-[#0284C7]" />
                <h3 className="text-xs font-bold text-stone-800 uppercase tracking-wide">
                  Tier 3: Free Shipping
                </h3>
              </div>
              <Field label="Free Shipping Starting From (₹)">
                <input
                  type="number"
                  min="0"
                  value={freeShippingMinAmount}
                  onChange={(e) => setFreeShippingMinAmount(e.target.value)}
                  placeholder="Leave empty for no offer"
                  className={inputCls}
                />
                <span className="text-[10px] text-stone-500 mt-1 block">Optional. Empty means no free-delivery offer is shown.</span>
              </Field>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1.5 uppercase tracking-wider">
                  Delivery Charge
                </label>
                <div className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-brand-cream200 bg-brand-primaryLight text-[#0284C7] font-bold">
                  ₹0 (FREE DELIVERY)
                </div>
                <span className="text-[10px] text-brand-primary mt-1 block">Customer gets 100% free delivery</span>
              </div>
            </div>
          </div>
        </Section>

        {/* ═════════════════════════════════════════════
            EMAIL & SMTP SERVER CONFIGURATION
           ═════════════════════════════════════════════ */}
        <Section icon={Mail} title="Email Server (SMTP) & Newsletter Dispatch">
          <p className="text-xs text-stone-500 -mt-2 mb-2">
            Configure your Gmail or SMTP credentials so that subscriber newsletter emails, coupon broadcasts, and special offers are delivered to customer inboxes.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Field label="SMTP Host / Service">
              <input
                value={smtpHost}
                onChange={(e) => setSmtpHost(e.target.value)}
                placeholder="smtp.gmail.com"
                className={inputCls}
              />
            </Field>

            <Field label="SMTP Port">
              <input
                type="number"
                value={smtpPort}
                onChange={(e) => setSmtpPort(Number(e.target.value))}
                placeholder="465 (SSL) or 587 (TLS)"
                className={inputCls}
              />
            </Field>

            <Field label="Sender Display Name">
              <input
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                placeholder="e.g. Buddy Craftwork"
                className={inputCls}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="SMTP Username / Gmail Address">
              <input
                type="email"
                value={smtpUser}
                onChange={(e) => setSmtpUser(e.target.value)}
                placeholder="e.g. yourbusiness@gmail.com"
                className={inputCls}
              />
            </Field>

            <Field label="SMTP Password / Google App Password">
              <div className="relative">
                <input
                  type={showSmtpPass ? "text" : "password"}
                  value={smtpPass}
                  onChange={(e) => setSmtpPass(e.target.value)}
                  placeholder={smtpPassSaved ? "Saved. Leave blank to keep the current password" : "16-character Google App Password"}
                  className={`${inputCls} pr-10 font-mono`}
                />
                <button
                  type="button"
                  onClick={() => setShowSmtpPass(!showSmtpPass)}
                  aria-label={showSmtpPass ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#736C66] hover:text-stone-700 cursor-pointer"
                >
                  {showSmtpPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </Field>
          </div>
        </Section>

        {/* Coupons moved to their own module */}
        <Section icon={Ticket} title="Discount coupons">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-sm text-stone-600">
              Discount coupons are now managed on their own Coupons page.
            </p>
            <Link
              href="/admin/coupons"
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl border border-stone-300 bg-white text-sm font-semibold text-[#0F2942] hover:border-[#0F2942] shrink-0"
            >
              Open Coupons <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        </Section>

        {/* AI image budget (Phase 4) */}
        <AiBudgetCard canEdit={Boolean(user?.permissions?.includes("settings.manage"))} />

        {/* Security & Authentication */}
        <Section icon={Shield} title="Security & Authentication">
          {securitySuccess && (
            <div role="status" className="p-3.5 rounded-xl bg-brand-primaryLight border border-brand-cream200 text-brand-primaryDark text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-brand-primary shrink-0" />
              <span>{securitySuccess}</span>
            </div>
          )}

          {securityError && (
            <div role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{securityError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Current Password (required)">
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#736C66] pointer-events-none" />
                <input
                  type={showCurrentPw ? "text" : "password"}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  autoComplete="current-password"
                  aria-label="Current password"
                  placeholder="Needed to confirm any change"
                  className={inputCls + " pl-10 pr-11"}
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPw((prev) => !prev)}
                  className="absolute right-1 top-1/2 -translate-y-1/2 text-[#736C66] hover:text-stone-700 transition-colors cursor-pointer w-10 h-10 flex items-center justify-center rounded-md"
                  aria-label={showCurrentPw ? "Hide current password" : "Show current password"}
                >
                  {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </Field>

            <Field label="Admin Email">
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#736C66] pointer-events-none" />
                <input
                  type="email"
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  autoComplete="email"
                  aria-label="Admin email"
                  className={inputCls + " pl-10"}
                />
              </div>
            </Field>

            <Field label="New Password">
              <div className="relative">
                <input
                  type={showNewPw ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
                  aria-label="New password"
                  placeholder="Leave blank to keep current (min. 10 characters)"
                  className={inputCls + " pr-11"}
                />
                <button
                  type="button"
                  onClick={() => setShowNewPw((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#736C66] hover:text-stone-700 transition-colors cursor-pointer p-1 rounded-md"
                  title={showNewPw ? "Hide password" : "Show password"}
                >
                  {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </Field>

            <Field label="Confirm Password">
              <div className="relative">
                <input
                  type={showConfirmPw ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  aria-label="Confirm new password"
                  placeholder="Confirm new password"
                  className={inputCls + " pr-11"}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPw((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#736C66] hover:text-stone-700 transition-colors cursor-pointer p-1 rounded-md"
                  title={showConfirmPw ? "Hide password" : "Show password"}
                >
                  {showConfirmPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </Field>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
            <p className="text-xs text-stone-500">
              Change your own sign-in email and/or password. Your current password is always required; new passwords need at least 10 characters.
            </p>
            <button
              onClick={handleUpdateSecurity}
              disabled={savingSecurity}
              className="px-5 py-2.5 rounded-xl bg-[#0284C7] text-white text-xs font-semibold hover:bg-[#0369A1] transition-colors cursor-pointer flex items-center justify-center gap-2 shadow-xs disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {savingSecurity ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Updating...</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  <span>Update Admin Credentials</span>
                </>
              )}
            </button>
          </div>
        </Section>
      </div>
    </AdminShell>
  );
}
