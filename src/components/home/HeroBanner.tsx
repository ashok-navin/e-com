"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Leaf, Sparkles, ShieldCheck, Globe, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { useCarouselAutoplay } from "@/hooks/useCarouselAutoplay";

interface HeroShowcaseItem {
  id: string;
  name: string;
  badge: string;
  price: number;
  offerText: string;
  image: string;
  description: string;
  link: string;
}

const MOBILE_SHOWCASE: HeroShowcaseItem[] = [
  {
    id: "magic-box",
    name: "SIGNATURE MAGIC BOX",
    badge: "SIGNATURE SURPRISE",
    price: 1299,
    offerText: "@ ₹1,299",
    image: "/images/buddy/prod-magic-box.png",
    description: "3-layer handcrafted exploding magic box with photo flaps, notes, and keepsake chamber.",
    link: "/product/signature-exploding-magic-box",
  },
  {
    id: "bouquet",
    name: "HOMEMADE BOUQUET",
    badge: "HANDCRAFTED",
    price: 799,
    offerText: "@ ₹799",
    image: "/images/buddy/prod-bouquet.png",
    description: "Everlasting satin ribbon bouquet wrapped in pastel sky-blue and cream kraft paper.",
    link: "/product/sky-blue-satin-forever-bouquet",
  },
  {
    id: "keychains",
    name: "CUSTOM KEYCHAINS",
    badge: "GIFT FAVOURITE",
    price: 249,
    offerText: "@ ₹249",
    image: "/images/buddy/prod-keychains.png",
    description: "Handmade resin and polymer clay keychains crafted with pastel charms and initials.",
    link: "/product/pastel-resin-charm-keychain-set",
  },
];

const AUTOPLAY_MS = 4200;

interface HeroBannerProps {
  desktopImage?: string;
  mobileImage1?: string;
  mobileImage2?: string;
  mobileImage3?: string;
}

/** Slide dots (44 px hit area, small visual pill) plus the pause/play control. */
function SlideControls({
  slides,
  activeIdx,
  onSelect,
  autoplayAllowed,
  userPaused,
  onTogglePaused,
}: {
  slides: HeroShowcaseItem[];
  activeIdx: number;
  onSelect: (idx: number) => void;
  autoplayAllowed: boolean;
  userPaused: boolean;
  onTogglePaused: () => void;
}) {
  const t = useT();
  return (
    <div className="flex items-center justify-center">
      {slides.map((s, idx) => {
        const active = activeIdx === idx;
        return (
          <button
            key={s.id}
            type="button"
            onClick={() => onSelect(idx)}
            aria-label={t("home.slideShowName", { name: s.name, n: idx + 1, total: slides.length })}
            aria-current={active ? "true" : undefined}
            className="w-11 h-11 flex items-center justify-center cursor-pointer"
          >
            <span
              aria-hidden="true"
              className={`block h-1.5 w-5 rounded-full transition-transform duration-base ease-standard ${
                active ? "scale-x-100 bg-[#0284C7]" : "scale-x-[0.3] bg-[#D8CEBA]"
              }`}
            />
          </button>
        );
      })}
      {/* Rendered only after hydration and never under reduced motion (autoplay does not run then). */}
      {autoplayAllowed ? (
        <button
          type="button"
          onClick={onTogglePaused}
          aria-label={userPaused ? t("home.slidePlay") : t("home.slidePause")}
          className="w-11 h-11 ml-1 rounded-full flex items-center justify-center cursor-pointer border bg-white border-[#CFE7FA] text-[#0F2942] hover:border-[#38BDF8] transition-colors duration-fast"
        >
          {userPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
        </button>
      ) : (
        <span aria-hidden="true" className="w-11 h-11 ml-1" />
      )}
    </div>
  );
}

export const HeroBanner: React.FC<HeroBannerProps> = ({
  desktopImage,
  mobileImage1,
  mobileImage2,
  mobileImage3,
}) => {
  const t = useT();
  const desktopImg = desktopImage || "/images/buddy/hero-desktop.png";
  const slides = [
    { ...MOBILE_SHOWCASE[0], image: mobileImage1 || MOBILE_SHOWCASE[0].image },
    { ...MOBILE_SHOWCASE[1], image: mobileImage2 || MOBILE_SHOWCASE[1].image },
    { ...MOBILE_SHOWCASE[2], image: mobileImage3 || MOBILE_SHOWCASE[2].image },
  ];

  const [activeIdx, setActiveIdx] = useState(0);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);

  const next = () => setActiveIdx((p) => (p + 1) % slides.length);
  const prev = () => setActiveIdx((p) => (p - 1 + slides.length) % slides.length);

  const { running, autoplayAllowed, userPaused, togglePaused, containerProps } = useCarouselAutoplay({
    intervalMs: AUTOPLAY_MS,
    onTick: next,
    resetKey: activeIdx,
  });

  const current = slides[activeIdx];

  /**
   * All slides are stacked in a frame that is reserved with a cream background, and cross-fade on opacity.
   * The first slide is the only visible one in the server HTML, so the frame is never blank.
   */
  const renderSlideImages = (sizes: string, hoverZoom: boolean) =>
    slides.map((s, idx) => {
      const active = idx === activeIdx;
      return (
        <Image
          key={s.id}
          src={s.image}
          alt={active ? s.name : ""}
          aria-hidden={active ? undefined : true}
          fill
          priority={idx === 0}
          className={`object-cover object-center transition-[opacity,transform] duration-base ease-standard ${
            active ? "opacity-100" : "opacity-0"
          } ${hoverZoom ? "[@media(hover:hover)]:group-hover:scale-105" : ""}`}
          sizes={sizes}
        />
      );
    });

  const controls = (
    <SlideControls
      slides={slides}
      activeIdx={activeIdx}
      onSelect={setActiveIdx}
      autoplayAllowed={autoplayAllowed}
      userPaused={userPaused}
      onTogglePaused={togglePaused}
    />
  );

  return (
    <section className="relative w-full overflow-hidden bg-[#0F2942]">
      {/* The page's single <h1>; the visible headlines below are presentational copies per breakpoint. */}
      <h1 className="sr-only">{t("home.heroSr")}</h1>

      {/* Desktop Luxury Editorial Hero */}
      <div className="hidden lg:flex relative w-full min-h-[540px] xl:min-h-[590px] items-center">
        <div className="absolute inset-0 z-0 overflow-hidden">
          <Image
            src={desktopImg}
            alt=""
            fill
            priority
            className="object-cover object-center hero-kenburns"
            // Hidden below lg, so mobile only fetches the smallest candidate for the preload.
            sizes="(min-width: 1024px) 100vw, 1px"
          />
        </div>

        <div className="absolute inset-0 bg-gradient-to-r from-[#0F2942]/95 via-[#0F2942]/75 to-[#0F2942]/25 z-[1] pointer-events-none" />

        <div className="relative z-10 max-w-7xl mx-auto px-8 xl:px-14 w-full py-14 grid grid-cols-12 gap-10 items-center">
          {/* Left Editorial Copy */}
          <div className="col-span-7 space-y-5 hero-seq">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-[#38BDF8]/40 text-[#E8D399] text-xs font-accent uppercase">
              <Leaf className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>{t("home.heroBadge")}</span>
            </div>

            <p aria-hidden="true" className="font-serif text-4xl xl:text-[54px] font-bold text-[#F4FAFF] tracking-tight leading-[1.08]">
              {t("home.heroTitle1")}{" "}
              <span className="text-[#E8D399]">{t("home.heroTitle2")}</span>
              <span className="block text-2xl xl:text-3xl font-normal text-[#DFD7C8] mt-2">
                {t("home.heroSub")}
              </span>
            </p>

            <p className="text-sm xl:text-base text-[#CFC6B8] leading-relaxed max-w-xl">
              {t("home.heroText")}
            </p>

            <div className="flex items-center gap-4 pt-1">
              <Link
                href="/category/daily-eco-essentials"
                className="btn-shine inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full bg-[#0284C7] hover:bg-[#0369A1] text-white font-semibold text-sm tracking-wide transition-colors duration-fast ease-standard shadow-[0_6px_24px_rgba(184,29,36,0.4)] group"
              >
                <span>{t("home.heroCta1")}</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-fast ease-standard [@media(hover:hover)]:group-hover:translate-x-1" />
              </Link>
              <Link
                href="/shop"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full border border-[#38BDF8]/50 text-[#F4FAFF] hover:bg-white/10 font-semibold text-sm transition-colors duration-fast"
              >
                <span>{t("home.heroCta2")}</span>
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-5 max-w-lg pt-5 border-t border-white/15">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-white/10 border border-[#38BDF8]/40 flex items-center justify-center text-[#38BDF8] shrink-0">
                  <Leaf className="w-4 h-4" />
                </div>
                <span className="text-xs font-medium text-[#ECE6D8] leading-tight">
                  {t("home.trust1")}
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-white/10 border border-[#38BDF8]/40 flex items-center justify-center text-[#38BDF8] shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <span className="text-xs font-medium text-[#ECE6D8] leading-tight">
                  {t("home.trust2")}
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-white/10 border border-[#38BDF8]/40 flex items-center justify-center text-[#38BDF8] shrink-0">
                  <Globe className="w-4 h-4" />
                </div>
                <span className="text-xs font-medium text-[#ECE6D8] leading-tight">
                  {t("home.trust3")}
                </span>
              </div>
            </div>
          </div>

          {/* Right Product Spotlight Card */}
          <div className="col-span-5 flex justify-end hero-float">
            <div
              role="region"
              aria-roledescription="carousel"
              aria-label={t("home.offersAria")}
              {...containerProps}
              className="w-full max-w-[390px] bg-[#F4FAFF] rounded-3xl p-5 shadow-2xl border border-[#38BDF8]/35"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-accent uppercase px-2.5 py-1 rounded-full bg-[#E0F2FE] text-[#0284C7] border border-[#0284C7]/20">
                  {current.badge}
                </span>
              </div>

              <Link
                href={current.link}
                aria-label={`${current.name}, ₹${current.price}`}
                className="block relative aspect-[4/3] w-full rounded-2xl overflow-hidden bg-[#E8F4FD] border border-[#CFE7FA] mb-4 group"
              >
                {renderSlideImages("(min-width: 1024px) 360px, 1px", true)}
              </Link>

              <div aria-live={running ? "off" : "polite"} className="flex items-baseline justify-between gap-2">
                <div>
                  <h2 className="font-serif text-lg font-bold text-[#0F2942]">{current.name}</h2>
                  <p className="text-sm text-[#66584E] line-clamp-2 mt-0.5">{current.description}</p>
                </div>
                <div className="text-right shrink-0">
                  <span className="font-sans tabular-nums text-xl font-bold text-[#0284C7]">₹{current.price}</span>
                </div>
              </div>

              <div className="mt-2 -mb-2">{controls}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile & Tablet Showcase */}
      <div className="block lg:hidden relative w-full overflow-hidden bg-gradient-to-b from-[#F4FAFF] via-white to-[#E8F4FD] py-7 px-4 sm:px-8 border-b border-[#CFE7FA]">
        <div className="relative z-10 max-w-xl mx-auto flex flex-col items-center text-center gap-4 hero-seq">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E0F2FE] border border-[#0284C7]/20 text-[#0284C7] text-xs font-accent uppercase">
            <Sparkles className="w-3 h-3" />
            <span>{t("home.ecoBadge")}</span>
          </div>

          <p aria-hidden="true" className="font-serif text-3xl sm:text-4xl font-bold text-[#0F2942] tracking-tight leading-tight">
            {t("home.heroMobile1")} <span className="text-[#0284C7]">{t("home.heroTitle2")}</span>
          </p>

          <div
            role="region"
            aria-roledescription="carousel"
            aria-label={t("home.offersAria")}
            {...containerProps}
            className="w-full flex flex-col items-center touch-pan-y"
            onTouchStart={(e) => setTouchStartX(e.touches[0].clientX)}
            onTouchEnd={(e) => {
              if (touchStartX === null) return;
              const diff = touchStartX - e.changedTouches[0].clientX;
              if (diff > 40) next();
              else if (diff < -40) prev();
              setTouchStartX(null);
            }}
          >
            <div aria-live={running ? "off" : "polite"} className="flex flex-col items-center">
              <span className="px-3 py-1 rounded-full bg-[#F0F9FF] border border-[#38BDF8]/40 text-[#6B520F] text-xs font-bold uppercase tracking-wider mb-3">
                {current.badge} • {current.offerText}
              </span>

              <Link
                href={current.link}
                aria-label={`${current.name}, ₹${current.price}`}
                className="relative w-72 sm:w-80 aspect-[4/3] rounded-2xl overflow-hidden bg-[#E8F4FD] border border-[#CFE7FA] shadow-card"
              >
                {renderSlideImages("(min-width: 1024px) 1px, (min-width: 640px) 320px, 288px", false)}
              </Link>

              <h2 className="font-serif text-lg font-bold text-[#0F2942] mt-3">{current.name}</h2>
              <p className="text-sm text-[#66584E] max-w-sm mt-1">{current.description}</p>
            </div>

            <div className="flex items-center gap-3 mt-4">
              <button
                type="button"
                onClick={prev}
                className="w-11 h-11 rounded-full bg-white border border-[#CFE7FA] text-[#0F2942] flex items-center justify-center cursor-pointer"
                aria-label={t("home.prevProduct")}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <Link
                href={current.link}
                className="inline-flex items-center gap-2 px-7 py-2.5 min-h-[44px] rounded-full bg-[#0284C7] text-white text-xs font-semibold shadow-sm"
              >
                <span>Shop Now — ₹{current.price}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <button
                type="button"
                onClick={next}
                className="w-11 h-11 rounded-full bg-white border border-[#CFE7FA] text-[#0F2942] flex items-center justify-center cursor-pointer"
                aria-label={t("home.nextProduct")}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-1">{controls}</div>
          </div>
        </div>
      </div>
    </section>
  );
};
