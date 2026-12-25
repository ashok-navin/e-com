"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { Leaf, Sparkles, ShieldCheck, Globe, ArrowRight } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/core";

interface OurStoryClientProps {
  siteImages?: Record<string, string>;
}

const CATEGORIES_OVERVIEW: MessageKey[] = ["about.c1", "about.c2", "about.c3", "about.c4", "about.c5", "about.c6", "about.c7"];

export const OurStoryClient: React.FC<OurStoryClientProps> = ({ siteImages }) => {
  const t = useT();
  const heroImg = siteImages?.story_hero_slide_1 || "/images/buddy/hero-desktop.png";
  const storyBanner = siteImages?.story_promise_banner || "/images/buddy/prod-cards.png";

  return (
    <div className="bg-[#F4FAFF]">
      {/* Hero Banner */}
      <section className="relative py-16 sm:py-24 bg-[#0F2942] text-[#F4FAFF] overflow-hidden">
        <div className="absolute inset-0 opacity-30">
          <Image src={heroImg} alt={t("about.heroAlt")} fill className="object-cover" sizes="100vw" />
        </div>
        <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 text-center space-y-4">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-[#38BDF8]/40 text-[#E8D399] text-xs font-bold uppercase tracking-wider">
            <Leaf className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span>{t("about.badge")}</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight">
            {t("about.h1")}
          </h1>
          <p className="text-sm sm:text-base text-[#CFC6B8] max-w-2xl mx-auto leading-relaxed">
            {t("about.intro")}
          </p>
        </div>
      </section>

      {/* Core Focus */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-6 space-y-5">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#86660F]">
            {t("about.focus")}
          </p>
          <h2 className="font-serif text-3xl font-bold text-[#0F2942]">
            {t("about.focusTitle")}
          </h2>
          <p className="text-sm sm:text-base text-[#66584E] leading-relaxed">
            {t("about.focusText")}
          </p>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
            {CATEGORIES_OVERVIEW.map((cat) => (
              <li
                key={cat}
                className="flex items-center gap-2 text-xs sm:text-sm font-medium text-[#0F2942] bg-white border border-[#CFE7FA] rounded-xl px-3.5 py-2.5"
              >
                <span className="w-2 h-2 rounded-full bg-[#0284C7] shrink-0" />
                <span>{t(cat)}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-6">
          <div className="relative aspect-[4/3] rounded-3xl overflow-hidden border border-[#CFE7FA] shadow-card">
            <Image src={storyBanner} alt={t("about.craftAlt")} fill className="object-cover" sizes="600px" />
          </div>
        </div>
      </section>

      {/* Pillars */}
      <section className="bg-[#E8F4FD] border-y border-[#CFE7FA] py-14">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white rounded-2xl border border-[#CFE7FA] p-6 space-y-2">
            <Sparkles className="w-6 h-6 text-[#0284C7]" />
            <h3 className="font-serif text-lg font-bold text-[#0F2942]">{t("about.p1")}</h3>
            <p className="text-sm sm:text-base text-[#66584E] leading-relaxed">
              {t("about.p1t")}
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-[#CFE7FA] p-6 space-y-2">
            <ShieldCheck className="w-6 h-6 text-[#0F766E]" />
            <h3 className="font-serif text-lg font-bold text-[#0F2942]">{t("about.p2")}</h3>
            <p className="text-sm sm:text-base text-[#66584E] leading-relaxed">
              {t("about.p2t")}
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-[#CFE7FA] p-6 space-y-2">
            <Globe className="w-6 h-6 text-[#86660F]" />
            <h3 className="font-serif text-lg font-bold text-[#0F2942]">{t("nav.wholesale")}</h3>
            <p className="text-sm sm:text-base text-[#66584E] leading-relaxed">
              {t("about.p3t")}
            </p>
          </div>
        </div>

        <div className="text-center mt-10 flex justify-center gap-4 flex-wrap px-4">
          <Link
            href="/shop"
            className="inline-flex items-center gap-2 px-7 py-3 rounded-full bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold"
          >
            <span>{t("about.exploreShop")}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href="/contact"
            className="inline-flex items-center gap-2 px-7 py-3 rounded-full border border-[#38BDF8] bg-white text-[#0F2942] text-sm font-semibold"
          >
            <span>{t("about.wholesaleEnq")}</span>
          </Link>
        </div>
      </section>
    </div>
  );
};
