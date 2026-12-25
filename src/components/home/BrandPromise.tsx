import React from "react";
import Image from "next/image";
import Link from "next/link";
import { getT } from "@/lib/i18n/server";
import { Leaf, Sparkles, ShieldCheck, ArrowRight } from "lucide-react";
import { ScrollReveal } from "@/components/common/ScrollReveal";

const PILLARS = [
  {
    icon: Leaf,
    title: "home.pillar1",
    detail: "home.pillar1d",
  },
  {
    icon: Sparkles,
    title: "home.pillar2",
    detail: "home.pillar2d",
  },
  {
    icon: ShieldCheck,
    title: "home.pillar3",
    detail: "home.pillar3d",
  },
] as const;

interface BrandPromiseProps {
  imageSrc?: string;
}

export const BrandPromise = async ({ imageSrc }: BrandPromiseProps) => {
  const t = await getT();
  const bannerImage = imageSrc || "/images/buddy/prod-cards.png";

  return (
    <section className="relative w-full overflow-hidden bg-[#0F2942] border-y border-[#38BDF8]/25">
      <div className="absolute inset-0 z-0 opacity-45 overflow-hidden">
        <Image
          data-parallax="0.06"
          src={bannerImage}
          alt="Buddy Craftwork Material Craftsmanship"
          fill
          className="object-cover object-right"
          sizes="100vw"
        />
      </div>
      <div className="absolute inset-0 bg-gradient-to-r from-[#0F2942] via-[#0F2942]/90 to-[#0F2942]/55 z-[1] pointer-events-none" />

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
        <div className="max-w-2xl text-left">
          <ScrollReveal>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-[#38BDF8]/40 text-[#E8D399] text-xs font-accent uppercase mb-4">
            <Leaf className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span>{t("home.craftBadge")}</span>
          </div>

          <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#F4FAFF] tracking-tight mb-4 leading-[1.14]">
            {t("home.craftTitle1")}{" "}
            <span className="text-[#E8D399]">{t("home.craftTitle2")}</span>
          </h2>
          </ScrollReveal>

          <p className="text-sm sm:text-base text-[#CFC6B8] leading-relaxed max-w-xl mb-8">
            {t("home.craftText")}
          </p>

          <div data-reveal-stagger className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
            {PILLARS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl bg-white/5 border border-white/10 p-4 backdrop-blur-xs"
                >
                  <div className="w-9 h-9 rounded-full bg-[#0284C7]/25 border border-[#38BDF8]/40 text-[#E8D399] flex items-center justify-center mb-3">
                    <Icon className="w-4 h-4" />
                  </div>
                  <h3 className="font-serif text-sm font-bold text-[#F4FAFF]">{t(item.title)}</h3>
                  <p className="text-sm text-[#B5AB9C] mt-1 leading-relaxed">{t(item.detail)}</p>
                </div>
              );
            })}
          </div>

          <Link
            href="/about"
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-[#E8D399] hover:text-white transition-colors group"
          >
            <span>{t("home.readStory")}</span>
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
      </div>
    </section>
  );
};
