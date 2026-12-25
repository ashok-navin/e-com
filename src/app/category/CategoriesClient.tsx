"use client";

import React, { useRef, useEffect, useState } from "react";
import { Pause, Play } from "lucide-react";
import { useCarouselAutoplay } from "@/hooks/useCarouselAutoplay";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Leaf,
  Coffee,
  Cookie,
  UtensilsCrossed,
  Users,
  Home,
  FlaskConical,
  Zap,
  Sprout,
  Flame,
  Sparkles,
  Heart,
  Sun,
  Package,
} from "lucide-react";
import { Category } from "@/types";
import { useLocale } from "@/lib/i18n/client";
import { localizedName } from "@/lib/i18n/content";
import { EverydayNeedsData } from "@/lib/everyday-needs-store";
import { CategoryVisual } from "@/components/common/CategoryVisual";
import { useT } from "@/lib/i18n/client";

const ICON_MAP: Record<string, React.ElementType> = {
  coffee: Coffee,
  cookie: Cookie,
  cooking: UtensilsCrossed,
  utensils: UtensilsCrossed,
  family: Users,
  users: Users,
  home: Home,
  leaf: Leaf,
  flame: Flame,
  sparkles: Sparkles,
  sprout: Sprout,
  heart: Heart,
  sun: Sun,
  package: Package,
};

/* ──────────────────────────────────────────────
   Animate on scroll hook
────────────────────────────────────────────── */
function useInView(threshold = 0.08) {
  const ref = useRef<HTMLDivElement>(null);
  // Visible in the server HTML. Hidden (for the entrance) only if the block starts below the fold, so
  // content on screen never flashes visible -> hidden -> visible. Never hidden under reduced motion.
  const [inView, setInView] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (el.getBoundingClientRect().top <= window.innerHeight) return;
    setInView(false);
    const obs = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setInView(true);
          obs.disconnect();
        }
      },
      { threshold }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [threshold]);
  return { ref, inView };
}

/* ──────────────────────────────────────────────
   Category Card
────────────────────────────────────────────── */
const CategoryCard: React.FC<{
  slug: string;
  name: string;
  image: string;
  itemCount: number;
  delay?: number;
  inView: boolean;
}> = ({ slug, name, image, itemCount, delay = 0, inView }) => {
  const t = useT();
  return (
  <div
    className="flex flex-col gap-2"
    style={{
      opacity: inView ? 1 : 0,
      transform: inView ? undefined : "translateY(16px)",
      transition: `opacity var(--dur-slow) var(--ease-entrance) ${delay}ms, transform var(--dur-slow) var(--ease-entrance) ${delay}ms`,
    }}
  >
  <Link
    href={`/category/${slug}`}
    className="group relative rounded-2xl overflow-hidden bg-white border border-[#CFE7FA] hover:border-[#38BDF8] shadow-sm hover:shadow-[0_12px_32px_rgba(30,25,22,0.12)] [@media(hover:hover)]:hover:-translate-y-1.5 block"
    style={{
      transition: "box-shadow var(--dur-fast) var(--ease-standard), border-color var(--dur-fast) var(--ease-standard), transform var(--dur-fast) var(--ease-standard)",
    }}
  >
    {/* Image */}
    <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#E8F4FD]">
      <CategoryVisual
        src={image}
        alt={name}
        slug={slug}
        sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
      />
      <div className="absolute inset-0 -translate-x-full [@media(hover:hover)]:group-hover:translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-slow ease-standard pointer-events-none z-10" />
    </div>

    {/* Bottom Label Bar */}
    <div className="px-3 py-2.5 sm:px-4 sm:py-3 flex items-center justify-between bg-[#0F2942] group-hover:bg-[#0284C7] transition-colors duration-fast">
      <div className="flex items-center gap-2 min-w-0">
        <Leaf className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
        <div className="min-w-0">
          <p className="text-white text-xs sm:text-xs font-bold leading-tight truncate">
            {name}
          </p>
          <p className="text-[#E8D399] text-xs sm:text-xs font-medium">
            {itemCount > 0 ? `${itemCount} ${t(itemCount === 1 ? "cat.product" : "cat.products")}` : t("cat.curated")}
          </p>
        </div>
      </div>
      <div className="w-6 h-6 rounded-full bg-white/15 group-hover:bg-white/30 flex items-center justify-center shrink-0 transition-colors duration-fast ml-1">
        <ArrowRight className="w-3 h-3 text-white transition-transform duration-fast ease-standard [@media(hover:hover)]:group-hover:translate-x-0.5" />
      </div>
    </div>
  </Link>
  </div>
  );
};

export const CategoriesClient: React.FC<{
  initialCategories?: Category[];
  initialEverydayNeeds?: EverydayNeedsData;
  siteImages?: Record<string, string>;
  productCounts?: Record<string, number>;
}> = ({ initialCategories, initialEverydayNeeds, siteImages, productCounts }) => {
  const locale = useLocale();
  const t = useT();
  const heroSlides = [
    {
      image: siteImages?.category_hero_slide_1 || "/images/buddy/hero-desktop.png",
      alt: "Buddy Craftwork Daily Eco Essentials & Artisanal Collections",
      tag: "Daily Eco Essentials",
    },
    {
      image: siteImages?.category_hero_slide_2 || "/images/buddy/prod-cards.png",
      alt: "Buddy Craftwork Neem Wood & Bamboo Hair Care",
      tag: "Neem & Bamboo",
    },
    {
      image: siteImages?.category_hero_slide_3 || "/images/buddy/prod-chocolate-gift.png",
      alt: "Buddy Craftwork Handcrafted Wooden Living",
      tag: "Botanical Craft",
    },
  ];
  const headerBannerImg = siteImages?.category_header_banner || "/images/buddy/prod-chocolate-gift.png";

  const lifestyleSection = useInView();
  const categoriesSection = useInView();
  const familySection = useInView();

  const [currentSlide, setCurrentSlide] = useState(0);

  // Cross-fading background slides. Autoplay pauses on hover / keyboard focus / hidden tab, never runs
  // under reduced motion, and has a visible pause/play control (WCAG 2.2.2).
  const heroAutoplay = useCarouselAutoplay({
    intervalMs: 4500,
    onTick: () => setCurrentSlide((curr) => (curr + 1) % heroSlides.length),
    resetKey: currentSlide,
  });

  const [liveCategories, setLiveCategories] = useState<Category[]>(
    (initialCategories ?? []).filter((c) => c.status !== "Unpublished")
  );

  const [everydayNeeds, setEverydayNeeds] = useState<EverydayNeedsData>(
    initialEverydayNeeds || {
      sectionHeading: t("cat.needsHeading"),
      sectionSubtitle: t("cat.needsSub"),
      items: [],
    }
  );

  useEffect(() => {
    fetch("/api/categories?published=true&storefront=true")
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.categories)) {
          setLiveCategories(data.categories.filter((c: Category) => c.status !== "Unpublished"));
        }
      })
      .catch((err) => console.error("Failed to load categories:", err));

    fetch("/api/everyday-needs?storefront=true")
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.data) {
          setEverydayNeeds(data.data);
        }
      })
      .catch((err) => console.error("Failed to load everyday needs:", err));
  }, []);

  // Only published categories — unpublished stay in CRM only. This page lists main categories only; a main
  // category's sub-categories are shown on its own page. Its product count includes its sub-categories.
  const mainCategories = liveCategories.filter((c) => !c.parentId);
  const subsByParent = new Map<string, Category[]>();
  for (const c of liveCategories) {
    if (!c.parentId) continue;
    subsByParent.set(c.parentId, [...(subsByParent.get(c.parentId) ?? []), c]);
  }
  // A sub-category whose parent is not published would otherwise vanish; show it as its own card.
  const mainIds = new Set(mainCategories.map((c) => c.id));
  const orphanSubs = liveCategories.filter((c) => c.parentId && !mainIds.has(c.parentId));
  const displayCategories = [...mainCategories, ...orphanSubs];

  return (
    <div className="w-full bg-[#faf8f3]">
      {/* ═══════════════════════════════════════════
          1. HERO BANNER — Carousel with 3 Slides
         ═══════════════════════════════════════════ */}
      <section
        className="relative w-full overflow-hidden bg-black border-b border-[#e8e4d8]"
        {...heroAutoplay.containerProps}
      >
        <div className="relative w-full min-h-[380px] sm:min-h-[440px] lg:h-[480px] flex items-center py-14 sm:py-20 lg:py-24">
          {heroAutoplay.autoplayAllowed && (
            <button
              type="button"
              onClick={heroAutoplay.togglePaused}
              aria-label={heroAutoplay.userPaused ? t("cat.slidePlay") : t("cat.slidePause")}
              className="absolute z-20 bottom-3 right-3 sm:bottom-4 sm:right-4 w-11 h-11 rounded-full bg-black/45 border border-white/25 text-white flex items-center justify-center backdrop-blur-sm cursor-pointer hover:bg-black/60 transition-colors duration-fast"
            >
              {heroAutoplay.userPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            </button>
          )}
          
          {/* Background Image Carousel (cross-fade; the first slide is the only visible one in the server HTML) */}
          <div className="absolute inset-0 z-0 overflow-hidden bg-[#0F2942]" aria-hidden="true">
            {heroSlides.map((slide, idx) => (
              <div
                key={slide.image}
                className={`absolute inset-0 transition-opacity duration-slow ease-standard ${
                  idx === currentSlide ? "opacity-100" : "opacity-0"
                }`}
              >
                <Image
                  src={slide.image}
                  alt=""
                  fill
                  priority={idx === 0}
                  className="object-cover object-[center_right] sm:object-center"
                  sizes="100vw"
                />
              </div>
            ))}
          </div>

          {/* Left-focused Black Shadow / Scrim Overlay for crystal-clear text contrast while showcasing the banner image on the right */}
          <div className="absolute inset-0 bg-black/40 z-[5] pointer-events-none" />
          <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/70 sm:via-black/55 to-black/20 z-[5] pointer-events-none" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/30 z-[5] pointer-events-none" />

          {/* Left-aligned Content Container */}
          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
            <div className="max-w-xl lg:max-w-2xl flex flex-col items-start text-left space-y-3.5 sm:space-y-4">
              
              {/* Tag Pill */}
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-black/40 backdrop-blur-md border border-white/20 text-[#a3e635] text-xs font-bold uppercase tracking-[0.2em] shadow-sm">
                <Leaf className="w-3.5 h-3.5 text-[#a3e635]" />
                {t("cat.ourCats")}
              </span>

              {/* Headline */}
              <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-bold text-white tracking-tight leading-[1.15] drop-shadow-lg">
                <span>{t("cat.heroLine1")} </span>
                <span className="text-[#fcd34d] drop-shadow-[0_2px_12px_rgba(252,211,77,0.35)]">{t("cat.heroLine2")}</span>
              </h1>

              {/* Subtitle */}
              <p className="text-base sm:text-lg lg:text-xl text-stone-100 leading-relaxed font-normal drop-shadow-md max-w-xl">
                {t("cat.heroSub")}
              </p>

              {/* CTA Button: View All Categories -> Scrolls directly to Browse Our Categories */}
              <div className="pt-2">
                <a
                  href="#browse-categories"
                  className="inline-flex items-center gap-2.5 px-6 sm:px-7 py-3 sm:py-3.5 rounded-full bg-[#0284C7] hover:bg-[#0369A1] active:scale-95 text-white font-semibold text-xs sm:text-sm transition-[transform,background-color,box-shadow] duration-fast ease-standard shadow-lg hover:shadow-xl cursor-pointer group"
                >
                  <span>{t("cat.viewAll")}</span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </a>
              </div>

            </div>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════
          2. SHOP BY EVERYDAY NEEDS — 5 lifestyle cards (Explore All removed)
         ═══════════════════════════════════════════ */}
      <section className="py-10 sm:py-14 px-4 sm:px-6 lg:px-8 bg-white border-b border-[#ece7dc]">
        <div className="max-w-7xl mx-auto">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6 sm:mb-8">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Leaf className="w-4 h-4 text-[#0284C7]" />
                <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#0F2942] tracking-tight">
                  {everydayNeeds.sectionHeading}
                </h2>
              </div>
              <p className="text-sm sm:text-base text-stone-500 pl-6">
                {everydayNeeds.sectionSubtitle}
              </p>
            </div>
          </div>

          {/* Dynamic Everyday Needs / Curated Cards Row */}
          <div
            ref={lifestyleSection.ref}
            className="grid grid-cols-1 min-[360px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4"
          >
            {everydayNeeds.items.map((need, i) => {
              const Icon = ICON_MAP[need.iconName] || Leaf;
              return (
                <Link
                  key={need.id || need.title}
                  href={need.href || "/shop"}
                  className="group flex flex-col rounded-2xl overflow-hidden border border-[#e2e8de] hover:border-[#0284C7]/40 shadow-sm hover:shadow-[0_8px_24px_rgba(184,29,36,0.12)] [@media(hover:hover)]:hover:-translate-y-1 bg-white"
                  style={{
                    opacity: lifestyleSection.inView ? 1 : 0,
                    transform: lifestyleSection.inView ? undefined : "translateY(16px)",
                    transition: `opacity var(--dur-slow) var(--ease-entrance) ${Math.min(i, 6) * 40}ms, transform var(--dur-slow) var(--ease-entrance) ${Math.min(i, 6) * 40}ms, box-shadow var(--dur-fast) var(--ease-standard), border-color var(--dur-fast) var(--ease-standard)`,
                  }}
                >
                  {/* Image */}
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#E8F4FD]">
                    <CategoryVisual
                      src={need.image}
                      alt={need.title}
                      slug={need.href?.replace("/category/", "")}
                      sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
                    />
                  </div>

                  {/* Label */}
                  <div className="px-3 py-2.5 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-full bg-[#0284C7]/10 text-[#0284C7] flex items-center justify-center shrink-0 group-hover:bg-[#0284C7] group-hover:text-white transition-colors duration-fast">
                        <Icon className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-xs sm:text-xs font-bold text-[#0F2942] group-hover:text-[#0284C7] transition-colors leading-tight line-clamp-1 block">
                          {need.title}
                        </span>
                        {need.subtitle && (
                          <span className="text-xs text-[#736C66] font-normal line-clamp-1 block">
                            {need.subtitle}
                          </span>
                        )}
                      </div>
                    </div>
                    <ArrowRight className="w-3 h-3 text-stone-400 group-hover:text-[#0284C7] transition-[color,transform] duration-fast ease-standard [@media(hover:hover)]:group-hover:translate-x-0.5 shrink-0" />
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════
          3. BROWSE OUR CATEGORIES — 3 rows × 4
         ═══════════════════════════════════════════ */}
      <section id="browse-categories" className="scroll-mt-6 py-10 sm:py-14 px-4 sm:px-6 lg:px-8 bg-gradient-to-b from-[#F7F3EA] via-[#f7faf5] to-[#faf8f3]">
        <div className="max-w-7xl mx-auto">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6 sm:mb-8">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Leaf className="w-4 h-4 text-[#0284C7]" />
                <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#0F2942] tracking-tight">
                  {t("cat.browse")}
                </h2>
              </div>
              <p className="text-sm sm:text-base text-stone-500 pl-6">
                {t("cat.browseSub")}
              </p>
            </div>
            <a
              href="#browse-categories"
              className="self-start sm:self-end inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#0284C7] hover:text-[#0369A1] border-b border-[#0284C7]/30 hover:border-[#0284C7] pb-0.5 transition-colors duration-fast group whitespace-nowrap"
            >
              {t("cat.viewAllN", { n: displayCategories.length })}
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
            </a>
          </div>

          {/* 3-row grid (4 × 3 = 12 categories) */}
          <div
            ref={categoriesSection.ref}
            className="grid grid-cols-1 min-[380px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-5"
          >
            {displayCategories.map((cat, i) => (
              <CategoryCard
                key={cat.id}
                slug={cat.slug}
                name={localizedName(cat, locale)}
                image={cat.image}
                itemCount={productCounts?.[cat.slug] ?? cat.itemCount}
                delay={i * 50}
                inView={categoriesSection.inView}
              />
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════
          4. GOODNESS FOR EVERY GENERATION — Compact Family Banner
         ═══════════════════════════════════════════ */}
      <section className="py-6 sm:py-8 px-4 sm:px-6 lg:px-8 bg-white border-t border-[#ece7dc]">
        <div className="max-w-7xl mx-auto">
          <div
            ref={familySection.ref}
            className="grid grid-cols-1 lg:grid-cols-12 items-stretch rounded-2xl sm:rounded-3xl overflow-hidden bg-gradient-to-br from-[#faf7f0] via-[#f5efe5] to-[#edf4ea] border border-[#d2e2cf] shadow-[0_10px_30px_rgba(184,29,36,0.06)]"
            style={{
              opacity: familySection.inView ? 1 : 0,
              transform: familySection.inView ? undefined : "translateY(16px)",
              transition: "opacity var(--dur-slow) var(--ease-entrance), transform var(--dur-slow) var(--ease-entrance)",
            }}
          >
            {/* Left Text — Sleek & Compact (Appears 1st on mobile, left on desktop) */}
            <div className="order-1 lg:order-1 lg:col-span-6 p-5 sm:p-7 lg:p-8 xl:p-9 flex flex-col justify-center space-y-2.5 sm:space-y-3">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#0284C7]/10 text-[#0284C7] text-xs sm:text-xs font-bold uppercase tracking-[0.2em] border border-[#0284C7]/20 w-fit">
                <Leaf className="w-3 h-3" />
                {t("cat.why")}
              </span>
              
              <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#0F2942] tracking-tight leading-[1.15]">
                {t("cat.crafted")}
              </h2>
              
              <p className="text-sm sm:text-base text-stone-600 leading-relaxed max-w-md line-clamp-2">
                {t("cat.craftedText")}
              </p>

              {/* 4 Benefit Badges — Compact */}
              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-2 pt-1">
                {[
                  { icon: Leaf, label: t("cat.b1") },
                  { icon: FlaskConical, label: t("cat.b2") },
                  { icon: Zap, label: t("cat.b3") },
                  { icon: Sprout, label: t("home.trust3") },
                ].map(({ icon: Icon, label }) => (
                  <div
                    key={label}
                    className="flex items-center gap-2 p-1.5 sm:p-2 rounded-lg bg-white/85 backdrop-blur-sm border border-stone-200/70 shadow-2xs hover:border-[#0284C7]/40 hover:bg-white transition-colors duration-fast"
                  >
                    <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-md bg-[#0284C7]/10 text-[#0284C7] flex items-center justify-center shrink-0">
                      <Icon className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#0284C7]" />
                    </div>
                    <span className="text-xs sm:text-xs font-bold text-stone-800 leading-tight line-clamp-2 break-words">
                      {label}
                    </span>
                  </div>
                ))}
              </div>

              {/* CTA Button */}
              <div className="pt-1">
                <Link
                  href="/about"
                  className="inline-flex items-center justify-center min-h-[44px] gap-2 px-5 py-2.5 rounded-full bg-[#0284C7] hover:bg-[#0369A1] text-white font-semibold text-xs sm:text-sm transition-[transform,background-color,box-shadow] duration-fast ease-standard shadow-[0_4px_14px_rgba(184,29,36,0.22)] hover:shadow-[0_6px_18px_rgba(184,29,36,0.3)] group active:scale-95"
                >
                  <span>{t("cat.lifestyle")}</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                </Link>
              </div>
            </div>

            {/* Right Image */}
            <div className="order-2 lg:order-2 lg:col-span-6 relative w-full min-w-0 max-w-full h-[220px] sm:h-[260px] lg:h-full lg:min-h-[300px] overflow-hidden group">
              <Image
                src={headerBannerImg}
                alt={t("cat.bannerAlt")}
                fill
                className="object-cover object-center transition-transform duration-slow ease-standard [@media(hover:hover)]:group-hover:scale-105"
                sizes="(min-width: 1024px) 50vw, 100vw"
              />
              
              {/* Subtle edge blend on desktop */}
              <div className="absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-[#f5efe5]/30 to-transparent hidden lg:block pointer-events-none" />

              {/* Floating Glassmorphic Badge */}
              <div className="absolute bottom-3 right-3 sm:bottom-4 sm:right-4 max-w-[220px] sm:max-w-none bg-white/95 backdrop-blur-md rounded-xl sm:rounded-2xl px-3 py-2 sm:px-3.5 sm:py-3 shadow-[0_8px_24px_rgba(0,0,0,0.12)] border border-white/90 text-right shrink-0">
                <div className="flex items-center justify-end gap-1.5 text-[#0284C7] mb-0.5">
                  <Leaf className="w-2.5 h-2.5 sm:w-3 sm:h-3 fill-[#0284C7] shrink-0" />
                  <span className="text-[8px] sm:text-[9.5px] font-bold uppercase tracking-wider text-[#0284C7] whitespace-nowrap">{t("cat.authenticity")}</span>
                </div>
                <p className="text-[9.5px] sm:text-xs font-bold text-stone-900 leading-tight whitespace-nowrap">
                  {t("cat.natural")}
                </p>
                <p className="text-[9.5px] sm:text-xs font-bold text-stone-900 leading-tight whitespace-nowrap">
                  {t("cat.rituals")}
                </p>
                <p className="text-[8px] sm:text-xs text-[#86660F] font-semibold mt-0.5 leading-tight whitespace-nowrap">
                  {t("meta.site.tagline")}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
