"use client";

import React from "react";
import Link from "next/link";
import { Tag, ArrowRight } from "lucide-react";

const OFFERS = [
  {
    label: "NEEM WOOD COMB (Dual Tooth)",
    offer: "60% INTRODUCTORY OFFER @ just ₹99",
    href: "/product/dual-tooth-comb",
  },
  {
    label: "DETANGLE COMB",
    offer: "60% INTRODUCTORY OFFER @ just ₹99",
    href: "/product/detangle-comb",
  },
  {
    label: "PIN TAIL COMB",
    offer: "60% INTRODUCTORY OFFER @ just ₹99",
    href: "/product/pin-tail-comb",
  },
  {
    label: "WOODEN SCALP MASSAGER",
    offer: "50% INTRODUCTORY OFFER @ just ₹180",
    href: "/product/wooden-scalp-massager",
  },
  {
    label: "BAMBOO HAIR COMB",
    offer: "60% INTRODUCTORY OFFER @ just ₹380",
    href: "/product/bamboo-hair-comb",
  },
];

import { useT } from "@/lib/i18n/client";

export const IntroOfferStrip: React.FC = () => {
  const t = useT();
  return (
    <section className="w-full bg-[#E8F4FD] border-b border-[#CFE7FA] py-4">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#0284C7] text-white text-xs font-accent uppercase shrink-0 relative z-10 shadow-[6px_0_14px_6px_#E8F4FD]">
            <Tag className="w-3.5 h-3.5" />
            <span>{t("home.introOffers")}</span>
          </div>

          {/* Endless marquee (pauses on hover/focus); a plain scroller under reduced motion */}
          <div className="marquee relative flex-1 min-w-0 overflow-hidden no-scrollbar pb-1 [mask-image:linear-gradient(90deg,transparent,#000_4%,#000_92%,transparent)]">
            <div className="marquee-track flex w-max gap-3" style={{ ["--marquee-duration" as string]: `${OFFERS.length * 8}s` }}>
              {[0, 1].map((copy) => (
                <div key={copy} className={`flex gap-3 shrink-0 ${copy ? "marquee-dup" : ""}`} aria-hidden={copy ? true : undefined}>
                  {OFFERS.map((item) => (
                    <Link
                      key={`${copy}-${item.href}`}
                      href={item.href}
                      tabIndex={copy ? -1 : undefined}
                      className="group inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#CFE7FA] hover:border-[#38BDF8] text-xs shrink-0 transition-colors duration-fast shadow-2xs"
                    >
                      <span className="font-bold text-[#0F2942] group-hover:text-[#0284C7]">{item.label}</span>
                      <span className="text-[#86660F] font-semibold">{item.offer}</span>
                      <ArrowRight className="w-3 h-3 text-[#66584E] transition-transform duration-fast ease-standard [@media(hover:hover)]:group-hover:translate-x-0.5" />
                    </Link>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

