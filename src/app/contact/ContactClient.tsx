"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Mail,
  Phone,
  Clock,
  MapPin,
  CheckCircle2,
  Loader2,
  Send,
  Globe,
} from "lucide-react";
import { fetchPublicSettings } from "@/lib/public-settings";
import { BRAND } from "@/lib/brand-tokens";
import { useT, useTM } from "@/lib/i18n/client";

interface ContactClientProps {
  siteImages?: Record<string, string>;
}

export const ContactClient: React.FC<ContactClientProps> = () => {
  const t = useT();
  const tm = useTM();
  const [settings, setSettings] = useState({
    storeEmail: BRAND.supportEmail,
    storePhone: "",
    storeAddress: "",
    shopTimings: "",
  });

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    topic: "Order & Product Support",
    message: "",
  });
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchPublicSettings().then((s) => {
      if (s) {
        setSettings({
          storeEmail: s.storeEmail || BRAND.supportEmail,
          storePhone: s.storePhone || "",
          storeAddress: s.storeAddress || "",
          shopTimings: s.shopTimings || "",
        });
      }
    });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSuccess(true);
        setFormData({
          name: "",
          email: "",
          phone: "",
          topic: "Order & Product Support",
          message: "",
        });
      } else {
        setError(tm(data.error || "") || t("ct.fail"));
      }
    } catch {
      setError(t("ct.network"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="py-12 sm:py-16 bg-[#F4FAFF]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-10">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#86660F] mb-2">
            {t("ct.support")}
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold text-[#0F2942] tracking-tight">
            {t("ct.title")}
          </h1>
          <p className="text-sm sm:text-base text-[#66584E] mt-2">
            {t("ct.sub")}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Contact Details */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white rounded-3xl border border-[#CFE7FA] p-6 space-y-4 shadow-subtle">
              <h2 className="font-serif text-xl font-bold text-[#0F2942]">{t("ct.direct")}</h2>

              {settings.storeEmail && (
                <div className="flex items-start gap-3">
                  <Mail className="w-5 h-5 text-[#0284C7] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold uppercase text-[#66584E]">{t("ct.email")}</p>
                    <a
                      href={`mailto:${settings.storeEmail}`}
                      className="text-sm font-semibold text-[#0F2942] hover:text-[#0284C7]"
                    >
                      {settings.storeEmail}
                    </a>
                  </div>
                </div>
              )}

              {settings.storePhone && (
                <div className="flex items-start gap-3">
                  <Phone className="w-5 h-5 text-[#0284C7] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold uppercase text-[#66584E]">{t("ct.phone")}</p>
                    <p className="text-sm font-semibold text-[#0F2942]">{settings.storePhone}</p>
                  </div>
                </div>
              )}

              {settings.shopTimings &&
                !settings.shopTimings.toLowerCase().includes("editable in admin") && (
                  <div className="flex items-start gap-3">
                    <Clock className="w-5 h-5 text-[#86660F] shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-bold uppercase text-[#66584E]">{t("ct.hours")}</p>
                      <p className="text-sm text-[#0F2942]">{settings.shopTimings}</p>
                    </div>
                  </div>
                )}

              {settings.storeAddress &&
                !settings.storeAddress.toLowerCase().includes("editable via admin") && (
                  <div className="flex items-start gap-3">
                    <MapPin className="w-5 h-5 text-[#0F766E] shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-bold uppercase text-[#66584E]">{t("ct.address")}</p>
                      <p className="text-sm text-[#0F2942]">{settings.storeAddress}</p>
                    </div>
                  </div>
                )}
            </div>

            <div className="bg-[#0F2942] text-[#F4FAFF] rounded-3xl p-6 space-y-3">
              <div className="flex items-center gap-2 text-[#38BDF8] text-xs font-bold uppercase tracking-wider">
                <Globe className="w-4 h-4" />
                <span>{t("nav.wholesale")}</span>
              </div>
              <h3 className="font-serif text-xl font-bold">{t("ct.bulkTitle")}</h3>
              <p className="text-sm text-[#CFC6B8] leading-relaxed">
                {t("ct.bulkText")}
              </p>
              <Link
                href="/shop"
                className="inline-block px-5 py-2.5 rounded-full bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold"
              >
                {t("ct.bulkLink")}
              </Link>
            </div>
          </div>

          {/* Contact Form */}
          <div className="lg:col-span-7 bg-white rounded-3xl border border-[#CFE7FA] p-6 sm:p-9 shadow-card">
            {success ? (
              <div className="py-12 text-center space-y-3">
                <CheckCircle2 className="w-12 h-12 text-[#0F766E] mx-auto" />
                <h2 className="font-serif text-2xl font-bold text-[#0F2942]">{t("ct.sent")}</h2>
                <p className="text-sm text-[#66584E]">
                  {t("ct.sentText")}
                </p>
                <button
                  onClick={() => setSuccess(false)}
                  className="mt-4 px-6 py-2.5 rounded-full bg-[#0284C7] text-white text-xs font-semibold cursor-pointer"
                >
                  {t("ct.another")}
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <h2 className="font-serif text-2xl font-bold text-[#0F2942]">{t("ct.formTitle")}</h2>

                {error && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                    {error}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="contact-name" className="block text-xs font-bold text-[#0F2942] mb-1">{t("ct.name")}</label>
                    <input
                      id="contact-name"
                      autoComplete="name"
                      type="text"
                      required
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#CFE7FA] bg-[#F4FAFF] focus:border-[#0284C7] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="contact-email" className="block text-xs font-bold text-[#0F2942] mb-1">{t("ct.emailReq")}</label>
                    <input
                      id="contact-email"
                      autoComplete="email"
                      type="email"
                      required
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#CFE7FA] bg-[#F4FAFF] focus:border-[#0284C7] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="contact-phone" className="block text-xs font-bold text-[#0F2942] mb-1">{t("ct.phoneLabel")}</label>
                    <input
                      id="contact-phone"
                      autoComplete="tel"
                      type="text"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#CFE7FA] bg-[#F4FAFF] focus:border-[#0284C7] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="contact-topic" className="block text-xs font-bold text-[#0F2942] mb-1">{t("ct.topic")}</label>
                    <select
                      id="contact-topic"
                      value={formData.topic}
                      onChange={(e) => setFormData({ ...formData, topic: e.target.value })}
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#CFE7FA] bg-[#F4FAFF] focus:border-[#0284C7] focus:outline-none"
                    >
                      <option value="Order & Product Support">{t("ct.t1")}</option>
                      <option value="Shipping & Delivery">{t("ct.t2")}</option>
                      <option value="Bulk & Wholesale Purchases">{t("ct.t3")}</option>
                      <option value="General Feedback">{t("ct.t4")}</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="contact-message" className="block text-xs font-bold text-[#0F2942] mb-1">{t("ct.message")}</label>
                  <textarea
                    id="contact-message"
                    required
                    rows={5}
                    value={formData.message}
                    onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                    placeholder={t("ct.messagePh")}
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#CFE7FA] bg-[#F4FAFF] focus:border-[#0284C7] focus:outline-none resize-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 rounded-full bg-[#0284C7] hover:bg-[#0369A1] text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span>{loading ? t("ct.sending") : t("ct.send")}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
