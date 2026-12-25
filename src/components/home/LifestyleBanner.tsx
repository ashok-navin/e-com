"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Leaf, Sparkles, ShieldCheck, Globe } from "lucide-react";
import { ScrollReveal } from "@/components/common/ScrollReveal";
import { useT } from "@/lib/i18n/client";

const HIGHLIGHTS = [
  {
    icon: Leaf,
    title: "home.hl1",
    subtitle: "home.hl1s",
  },
  {
    icon: Sparkles,
    title: "home.hl2",
    subtitle: "home.hl2s",
  },
  {
    icon: ShieldCheck,
    title: "home.hl3",
    subtitle: "home.hl3s",
  },
  {
    icon: Globe,
    title: "home.hl4",
    subtitle: "home.hl4s",
  },
] as const;

interface LifestyleBannerProps {
  imageSrc?: string;
}

export const LifestyleBanner: React.FC<LifestyleBannerProps> = ({ imageSrc }) => {
  const t = useT();
  const displayImage = imageSrc || "/images/buddy/prod-chocolate-gift.png";

  return (
    <section className="py-12 sm:py-16 bg-[#E8F4FD] border-t border-[#CFE7FA] relative overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          {/* Left Column */}
          <div className="lg:col-span-6 flex flex-col justify-center">
            <ScrollReveal>
            <div className="inline-flex items-center gap-2 mb-4 self-start">
              <span className="flex h-2 w-2 rounded-full bg-[#0284C7]" />
              <span className="text-xs font-accent uppercase text-[#86660F]">
                {t("home.retailExport")}
              </span>
            </div>

            <div className="relative pl-5 mb-5">
              <span className="absolute left-0 top-1 bottom-1 w-1 rounded-full bg-gradient-to-b from-[#0284C7] to-[#38BDF8]" />
              <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#0F2942] tracking-tight leading-[1.12]">
                {t("home.lifeTitle1")}{" "}
                <span className="text-[#0284C7]">{t("home.lifeTitle2")}</span>
              </h2>
            </div>
            </ScrollReveal>

            <p className="text-base text-[#66584E] leading-relaxed max-w-md mb-7 pl-1">
              {t("home.lifeText")}
            </p>

            <div className="flex flex-wrap items-center gap-3 mb-8 pl-1">
              <Link
                href="/shop"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] rounded-full bg-[#0284C7] hover:bg-[#0369A1] text-white font-semibold text-sm transition-colors duration-fast shadow-sm group"
              >
                <span>{t("home.browseShop")}</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-fast ease-standard [@media(hover:hover)]:group-hover:translate-x-1" />
              </Link>
              <Link
                href="/contact"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] rounded-full border border-[#38BDF8] bg-white hover:bg-[#F0F9FF] text-[#0F2942] font-semibold text-sm transition-colors duration-fast"
              >
                <span>{t("nav.wholesale")}</span>
              </Link>
            </div>

            <div data-reveal-stagger className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {HIGHLIGHTS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={t(item.title)}
                    className="flex flex-col items-center text-center bg-white border border-[#CFE7FA] rounded-2xl p-3 hover:border-[#38BDF8] transition-colors"
                  >
                    <div className="w-9 h-9 rounded-full bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center mb-2">
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="text-xs font-bold text-[#0F2942] leading-tight">
                      {t(item.title)}
                    </span>
                    <span className="text-xs text-[#66584E] mt-0.5 leading-tight">
                      {t(item.subtitle)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Column */}
          <div className="lg:col-span-6 flex items-center justify-center">
            <div data-reveal="scale" className="relative w-full max-w-xl aspect-[16/10] rounded-2xl sm:rounded-3xl overflow-hidden shadow-card border border-[#CFE7FA] group">
              <Image
                src={displayImage}
                alt="Buddy Craftwork Eco Crafts & Daily Rituals"
                fill
                className="object-cover object-center transition-transform duration-slow ease-standard [@media(hover:hover)]:group-hover:scale-105"
                sizes="(min-width: 640px) 576px, 100vw"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
