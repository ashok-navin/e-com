"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, type Locale } from "./core";
import { useLocale, useT } from "./client";

function setLocale(next: Locale) {
  try {
    const secure = typeof location !== "undefined" && location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${LOCALE_COOKIE}=${next}; Path=/; Max-Age=${LOCALE_COOKIE_MAX_AGE}; SameSite=Lax${secure}`;
    document.documentElement.lang = next;
  } catch {
    /* cookies blocked: the page simply stays in the current language */
  }
}

/**
 * English / Tamil switch. Each language is its own button (aria-pressed) with a 44px touch target.
 * Language names are always written in their own language so they stay readable from either side.
 */
export function LanguageToggle({ variant = "header", className = "" }: { variant?: "header" | "footer" | "menu"; className?: string }) {
  const locale = useLocale();
  const t = useT();
  const router = useRouter();

  const choose = (next: Locale) => {
    if (next === locale) return;
    setLocale(next);
    router.refresh();
  };

  const tone =
    variant === "footer"
      ? { on: "bg-[#E8D399] text-[#0F2942]", off: "text-[#E6DDCF] hover:bg-white/10", wrap: "border-white/25" }
      : { on: "bg-[#0284C7] text-white", off: "text-[#3B312B] hover:bg-[#E8F4FD]", wrap: "border-[#E3D9C8] bg-white" };
  const size = variant === "footer" ? "min-h-[44px] min-w-[44px] px-3 text-sm" : "min-h-[44px] min-w-[44px] px-3 text-sm";

  const item = (code: Locale, label: string, aria: string, lang: string) => (
    <button
      type="button"
      lang={lang}
      aria-label={aria}
      aria-pressed={locale === code}
      data-testid={`lang-${code}`}
      onClick={() => choose(code)}
      className={`${size} rounded-full font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284C7] ${
        locale === code ? tone.on : tone.off
      }`}
    >
      {label}
    </button>
  );

  return (
    <div role="group" aria-label={t("lang.label")} className={`inline-flex items-center rounded-full border p-0.5 ${tone.wrap} ${className}`}>
      {item("en", "English", "English", "en")}
      {item("ta", "தமிழ்", "தமிழ்", "ta")}
    </div>
  );
}
