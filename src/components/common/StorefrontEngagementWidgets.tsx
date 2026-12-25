"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { MessageCircle, Phone } from "lucide-react";

interface PublicContactConfig {
  storePhone?: string;
}

export const StorefrontEngagementWidgets: React.FC = () => {
  const pathname = usePathname();
  const [config, setConfig] = useState<PublicContactConfig | null>(null);

  const isAdminRoute = pathname?.startsWith("/admin");

  useEffect(() => {
    if (isAdminRoute) return;

    fetch("/api/settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.success && d.settings) setConfig(d.settings);
      })
      .catch(() => {});
  }, [isAdminRoute]);

  if (isAdminRoute) return null;

  const phone = (config?.storePhone || "").trim();
  const waDigits = phone.replace(/\D/g, "");
  const waHref = waDigits
    ? `https://wa.me/${waDigits}?text=${encodeURIComponent(
        "Hi Buddy Craftwork! I would like help with your bouquets, gifts & craftwork."
      )}`
    : "";
  const telHref = phone ? `tel:${phone.replace(/\s+/g, "")}` : "";

  if (!waHref && !telHref) return null;

  return (
    <div
      aria-label="Direct Customer Support Actions"
      className="fixed bottom-[calc(5rem+var(--assistant-offset,0px))] right-4 lg:bottom-[calc(1.5rem+var(--assistant-offset,0px))] lg:right-6 z-40 flex flex-col gap-2.5 items-end"
    >
      {telHref && (
        <a
          href={telHref}
          title={`Call ${phone}`}
          aria-label={`Call ${phone}`}
          className="group flex items-center gap-2 rounded-full bg-brand-charcoal hover:bg-brand-primary text-white border border-brand-primary/40 shadow-lg px-3.5 py-3 transition-all duration-200 hover:scale-105"
        >
          <Phone className="w-5 h-5 text-sky-300" />
          <span className="hidden group-hover:inline-block text-xs font-bold pr-1 whitespace-nowrap">
            Call Us
          </span>
        </a>
      )}

      {waHref && (
        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          title="Chat with Buddy Craftwork on WhatsApp"
          aria-label="Chat on WhatsApp"
          className="group flex items-center gap-2 rounded-full bg-[#25D366] hover:bg-[#1EB956] text-white shadow-[0_6px_22px_rgba(37,211,102,0.38)] px-3.5 py-3 transition-all duration-200 hover:scale-105"
        >
          <MessageCircle className="w-5 h-5 fill-white/15" />
          <span className="hidden group-hover:inline-block text-xs font-bold pr-1 whitespace-nowrap">
            WhatsApp
          </span>
        </a>
      )}
    </div>
  );
};
