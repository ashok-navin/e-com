"use client";

import React, { useState, useEffect } from "react";
import { fetchPublicSettings } from "@/lib/public-settings";
import Link from "next/link";
import {
  MapPin,
  Phone,
  Clock,
  Mail,
} from "lucide-react";
import { Logo } from "@/components/common/Logo";
import { BRAND } from "@/lib/brand-tokens";
import { useT } from "@/lib/i18n/client";
import { PaperPlane } from "@/components/motion/MicroAnimations";

const QUICK_LINKS = [
  { name: "footer.home", href: "/" },
  { name: "footer.shopAll", href: "/shop" },
  { name: "nav.categories", href: "/category" },
  { name: "footer.about_us", href: "/about" },
  { name: "footer.contactUs", href: "/contact" },
] as const;

const POLICY_LINKS = [
  { name: "nav.faq", href: "/faq" },
  { name: "footer.shippingReturns", href: "/shipping" },
  { name: "footer.privacy", href: "/privacy" },
  { name: "footer.terms", href: "/terms" },
] as const;

export const Footer: React.FC = () => {
  const t = useT();
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState<"footer.subThanks" | "footer.subAlready">("footer.subThanks");

  const [storeSettings, setStoreSettings] = useState({
    storeName: BRAND.name,
    storeEmail: BRAND.supportEmail,
    storePhone: "",
    storeAddress: "",
    shopTimings: "",
  });

  useEffect(() => {
    fetchPublicSettings().then((settings) => {
      if (settings) {
        setStoreSettings((prev) => ({
          storeName: settings.storeName || prev.storeName,
          storeEmail: settings.storeEmail || prev.storeEmail,
          storePhone: settings.storePhone || "",
          storeAddress: settings.storeAddress || "",
          shopTimings: settings.shopTimings || "",
        }));
      }
    });
  }, []);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setStatus("error");
      setErrorMessage(t("footer.invalidEmail"));
      return;
    }

    setStatus("loading");
    try {
      const res = await fetch("/api/subscribers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), source: "footer" }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setStatus("success");
        setSuccessMessage(data.isDuplicate ? "footer.subAlready" : "footer.subThanks");
        setEmail("");
        setTimeout(() => setStatus("idle"), 5000);
      } else {
        setStatus("error");
        setErrorMessage(data.error || t("footer.subFailed"));
      }
    } catch {
      setStatus("error");
      setErrorMessage(t("footer.subFailedShort"));
    }
  };

  return (
    <footer className="bg-[#0F2942] text-[#ECE6D8] pt-14 pb-8 relative overflow-hidden border-t border-[#38BDF8]/25">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-6 pb-12 border-b border-white/10">
          {/* Brand Summary */}
          <div className="lg:col-span-3 space-y-4">
            <Logo variant="light" size="lg" brandName={storeSettings.storeName} />
            <p className="text-xs sm:text-sm text-[#CFC6B8] leading-relaxed max-w-sm mt-3">
              {t("footer.about")}
            </p>
          </div>

          {/* Quick Links */}
          <div className="lg:col-span-2">
            <h4 className="text-xs font-bold tracking-[0.18em] text-[#38BDF8] uppercase mb-4">
              {t("footer.explore")}
            </h4>
            <ul className="space-y-2 text-xs sm:text-sm text-[#CFC6B8]">
              {QUICK_LINKS.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="hover:text-[#E8D399] transition-colors inline-block">
                    {t(link.name)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Customer Care & Policies */}
          <div className="lg:col-span-2">
            <h4 className="text-xs font-bold tracking-[0.18em] text-[#38BDF8] uppercase mb-4">
              {t("footer.policies")}
            </h4>
            <ul className="space-y-2 text-xs sm:text-sm text-[#CFC6B8]">
              {POLICY_LINKS.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="hover:text-[#E8D399] transition-colors inline-block">
                    {t(link.name)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Store Contact */}
          <div className="lg:col-span-2">
            <h4 className="text-xs font-bold tracking-[0.18em] text-[#38BDF8] uppercase mb-4">
              {t("footer.contact")}
            </h4>
            <ul className="space-y-2.5 text-xs text-[#CFC6B8]">
              {storeSettings.storeEmail && (
                <li className="flex items-start gap-2">
                  <Mail className="w-4 h-4 text-[#38BDF8] shrink-0 mt-0.5" />
                  <a href={`mailto:${storeSettings.storeEmail}`} className="hover:text-[#E8D399] break-all">
                    {storeSettings.storeEmail}
                  </a>
                </li>
              )}
              {storeSettings.storePhone && (
                <li className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-[#38BDF8] shrink-0" />
                  <a href={`tel:${storeSettings.storePhone.replace(/\s+/g, "")}`} className="hover:text-[#E8D399]">
                    {storeSettings.storePhone}
                  </a>
                </li>
              )}
              {storeSettings.storeAddress &&
                !storeSettings.storeAddress.toLowerCase().includes("editable via admin") && (
                  <li className="flex items-start gap-2">
                    <MapPin className="w-4 h-4 text-[#38BDF8] shrink-0 mt-0.5" />
                    <span>{storeSettings.storeAddress}</span>
                  </li>
                )}
              {storeSettings.shopTimings &&
                !storeSettings.shopTimings.toLowerCase().includes("editable in admin") && (
                  <li className="flex items-start gap-2">
                    <Clock className="w-4 h-4 text-[#38BDF8] shrink-0 mt-0.5" />
                    <span>{storeSettings.shopTimings}</span>
                  </li>
                )}
            </ul>
          </div>

          {/* Newsletter */}
          <div className="lg:col-span-3">
            <h4 className="text-xs font-bold tracking-[0.18em] text-[#38BDF8] uppercase mb-3">
              {t("footer.newsletter")}
            </h4>
            <p className="text-xs text-[#CFC6B8] mb-3.5 leading-relaxed">
              {t("footer.newsletterText")}
            </p>

            {status === "success" ? (
              <div className="p-3 bg-white/10 border border-[#38BDF8]/40 rounded-xl flex items-center gap-2 text-[#E8D399] text-xs">
                <PaperPlane className="text-[#38BDF8]" />
                <span>{t(successMessage)}</span>
              </div>
            ) : (
              <form onSubmit={handleSubscribe} className="space-y-2">
                <div className="flex items-center rounded-full bg-[#F4FAFF] p-1 min-h-[42px] focus-within:ring-2 focus-within:ring-[#38BDF8]">
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (status === "error") setStatus("idle");
                    }}
                    placeholder={t("footer.emailPlaceholder")}
                    className="flex-1 min-w-0 px-3 py-1.5 text-xs text-[#0F2942] bg-transparent placeholder-[#66584E] focus:outline-none"
                    aria-label={t("footer.emailLabel")}
                  />
                  <button
                    type="submit"
                    disabled={status === "loading"}
                    className="min-h-[44px] px-4 py-2 rounded-full bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold transition-colors shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    {status === "loading" ? "..." : t("footer.subscribe")}
                  </button>
                </div>
                {status === "error" && <p className="text-xs text-red-300 pl-3">{errorMessage}</p>}
              </form>
            )}
          </div>
        </div>

        {/* Bottom Strip */}
        <div className="pt-7 flex flex-col md:flex-row items-center justify-between text-xs sm:text-xs text-[#B5AB9C] gap-3 text-center md:text-left">
          <p>© {new Date().getFullYear()} {storeSettings.storeName}. {t("footer.rights")}</p>

          <div className="flex items-center gap-2 flex-wrap justify-center">
            <span className="px-2.5 py-0.5 rounded bg-white/10 text-[#F4FAFF] font-semibold text-xs">
              UPI
            </span>
            <span className="px-2.5 py-0.5 rounded bg-white/10 text-[#F4FAFF] font-semibold text-xs">
              {t("footer.cards")}
            </span>
            <span className="px-2.5 py-0.5 rounded bg-white/10 text-[#F4FAFF] font-semibold text-xs">
              {t("footer.netBanking")}
            </span>
          </div>

          <div className="flex items-center gap-4">
            <Link href="/privacy" className="hover:text-[#E8D399] transition-colors">
              {t("footer.privacy")}
            </Link>
            <span>•</span>
            <Link href="/terms" className="hover:text-[#E8D399] transition-colors">
              {t("footer.termsShort")}
            </Link>
            <span>•</span>
            <Link href="/shipping" className="hover:text-[#E8D399] transition-colors">
              {t("footer.shippingShort")}
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
};
