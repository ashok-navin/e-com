"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { getImageProps } from "next/image";
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { artworkAspect, isArtworkSlide, type HeroSlide } from "@/lib/hero-slide-rules";
import { useT } from "@/lib/i18n/client";

const SLIDE_MS = 6500;
const WIPE_MS = 1100;

/* ───────────── One slide (also used by the admin live preview) ───────────── */

function SlideImage({ slide, priority, forceMobile }: { slide: HeroSlide; priority: boolean; forceMobile?: boolean }) {
  // getImageProps does not preload, so the first slide asks the browser for it at high priority (main visual, loads first)
  const common = { alt: slide.altText, fill: true, priority, quality: 90, fetchPriority: priority ? "high" : undefined } as const;
  const objectPosition = `${slide.focalX}% ${slide.focalY}%`;
  // Art direction: phones download only the mobile image (when there is one), desktops only the desktop one.
  const desktop = getImageProps({ ...common, src: slide.desktopImage, sizes: "100vw" }).props;
  const mobileSrc = slide.mobileImage || slide.desktopImage;
  const mobile = getImageProps({ ...common, src: mobileSrc, sizes: "100vw" }).props;
  const img = forceMobile ? mobile : desktop;
  return (
    <picture>
      {!forceMobile && slide.mobileImage && <source media="(max-width: 767px)" srcSet={mobile.srcSet} sizes="100vw" />}
      {/* eslint-disable-next-line jsx-a11y/alt-text -- alt comes from getImageProps */}
      <img
        {...img}
        className={`hero-slide-img absolute inset-0 h-full w-full object-cover ${isArtworkSlide(slide) ? "is-artwork" : ""}`}
        style={{ ...img.style, objectPosition }}
      />
    </picture>
  );
}

const POSITION: Record<HeroSlide["textPosition"], string> = {
  left: "items-start text-left mr-auto",
  center: "items-center text-center mx-auto",
  right: "items-end text-right ml-auto",
};
const SCRIM: Record<HeroSlide["textPosition"], string> = {
  left: "bg-gradient-to-r",
  center: "bg-gradient-to-t",
  right: "bg-gradient-to-l",
};

export function HeroSlideFrame({
  slide,
  index,
  total,
  priority = false,
  active = true,
  preview,
}: {
  slide: HeroSlide;
  index: number;
  total: number;
  priority?: boolean;
  active?: boolean;
  /** Admin preview: render a fixed device frame without links */
  preview?: "desktop" | "mobile";
}) {
  const t = useT();
  const dark = slide.textTheme === "dark";
  const hasText = Boolean(slide.eyebrow || slide.heading || slide.subtitle || slide.ctaLabel);
  const words = (slide.heading || "").split(" ").filter(Boolean);
  const cta =
    slide.ctaLabel && slide.ctaHref ? (
      <span
        className={`hero-cta btn-shine inline-flex items-center gap-2.5 min-h-[48px] px-7 rounded-full text-sm font-semibold tracking-wide shadow-[0_10px_30px_-8px_rgba(184,29,36,0.55)] ${
          dark ? "bg-[#0F2942] text-white" : "bg-[#0284C7] text-white"
        }`}
      >
        {slide.ctaLabel}
        <ArrowRight className="w-4 h-4" aria-hidden="true" />
      </span>
    ) : null;

  return (
    <div
      role="group"
      aria-roledescription="slide"
      aria-label={t("home.slideOf", { n: index + 1, total })}
      aria-hidden={active ? undefined : true}
      className={`hero-slide absolute inset-0 overflow-hidden ${active ? "is-active" : ""}`}
    >
      <SlideImage slide={slide} priority={priority} forceMobile={preview === "mobile"} />
      {/* A link without button text: the whole banner opens it */}
      {!preview && slide.ctaHref && !slide.ctaLabel && (
        <Link
          href={slide.ctaHref}
          tabIndex={active ? undefined : -1}
          aria-label={slide.altText}
          className="absolute inset-0 z-[5] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-[#0284C7]/60"
        />
      )}
      {hasText && (
        <div
          aria-hidden="true"
          className={`absolute inset-0 ${SCRIM[slide.textPosition]} ${
            dark ? "from-white/85 via-white/45 to-transparent" : "from-[#0F2942]/80 via-[#0F2942]/40 to-transparent"
          } hero-scrim-${slide.textPosition}`}
        />
      )}
      {hasText && (
        <div className="hero-copy-wrap relative z-10 h-full max-w-7xl mx-auto flex">
          <div className={`hero-copy flex flex-col gap-4 max-w-xl ${POSITION[slide.textPosition]} ${dark ? "text-[#0F2942]" : "text-[#F4FAFF]"}`}>
            {slide.eyebrow && (
              <span
                className={`hero-eyebrow inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-accent uppercase backdrop-blur-sm border ${
                  dark ? "bg-white/60 border-[#0F2942]/15 text-[#7A5F14]" : "bg-white/10 border-[#E8D399]/40 text-[#E8D399]"
                }`}
              >
                {slide.eyebrow}
              </span>
            )}
            {words.length > 0 && (
              <p aria-hidden="true" className="hero-heading font-serif font-bold leading-[1.05] tracking-tight">
                {words.map((w, i) => (
                  <React.Fragment key={i}>
                    <span className="hero-word-mask">
                      <span className="hero-word" style={{ animationDelay: `${0.25 + i * 0.07}s` }}>
                        {w}
                      </span>
                    </span>
                    {i < words.length - 1 && " "}
                  </React.Fragment>
                ))}
              </p>
            )}
            {slide.heading && <span className="sr-only">{slide.heading}</span>}
            {slide.subtitle && (
              <p className={`hero-sub leading-relaxed max-w-md ${dark ? "text-[#3B312B]" : "text-[#E6DDCF]"}`}>{slide.subtitle}</p>
            )}
            {cta &&
              (preview ? (
                cta
              ) : (
                <Link href={slide.ctaHref!} tabIndex={active ? undefined : -1} className="rounded-full focus-visible:ring-4 focus-visible:ring-[#E8D399]/60">
                  {cta}
                </Link>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ───────────── The slider ───────────── */

/**
 * Cinematic, auto-advancing home hero. Each new slide wipes in left → right with a light edge, the
 * active photo drifts slowly and the heading rises word by word. Pauses on hover, keyboard focus and
 * hidden tabs; has a pause button (auto-advancing content must be stoppable); swipe and arrow keys.
 * Under reduced motion it does not auto-advance and slides change without animation.
 */
export function HeroSlider({ slides }: { slides: HeroSlide[] }) {
  const t = useT();
  const [current, setCurrent] = useState(0);
  const [previous, setPrevious] = useState<number | null>(null);
  const [playing, setPlaying] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [cycle, setCycle] = useState(0); // restarts the progress animation
  const touchX = useRef<number | null>(null);
  const total = slides.length;

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const set = () => {
      setReduced(mq.matches);
      if (mq.matches) setPlaying(false);
    };
    set();
    mq.addEventListener("change", set);
    return () => mq.removeEventListener("change", set);
  }, []);

  const go = useCallback(
    (next: number) => {
      const target = (next + total) % total;
      if (target === current) return;
      setPrevious(current);
      setCurrent(target);
      setCycle((c) => c + 1);
    },
    [current, total]
  );

  // Remove the outgoing slide once the wipe has covered it
  useEffect(() => {
    if (previous === null) return;
    const t = window.setTimeout(() => setPrevious(null), reduced ? 0 : WIPE_MS);
    return () => window.clearTimeout(t);
  }, [previous, reduced]);

  // The progress bar's own animation drives auto-advance, so pausing (hover, focus, button) and
  // resuming stay exactly in step with what the bar shows. No animation (reduced motion) = no autoplay.
  const paused = !playing || hovered || focused || total < 2;
  // Finished banners (text printed in the image) are shown whole, in their own shape
  const art = artworkAspect(slides);
  const frameStyle = art ? ({ "--hero-ar-d": art.desktop, "--hero-ar-m": art.mobile } as React.CSSProperties) : undefined;

  return (
    <section
      aria-roledescription="carousel"
      aria-label={t("home.slideFeatured")}
      className={`hero-slider relative w-full overflow-hidden ${
        art ? "is-artwork bg-[#F3EFE8]" : "bg-[#0F2942] h-[min(78svh,640px)] min-h-[460px] md:h-[clamp(500px,44vw,680px)]"
      }`}
      style={frameStyle}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setFocused(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") go(current + 1);
        if (e.key === "ArrowLeft") go(current - 1);
      }}
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current === null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        if (Math.abs(dx) > 45) go(current + (dx < 0 ? 1 : -1));
        touchX.current = null;
      }}
      data-cursor="drag"
    >
      <h1 className="sr-only">Buddy Craftwork handmade bouquets, magic boxes &amp; custom gifts</h1>

      {/* Announce slide changes only while the show is paused (i.e. the visitor is navigating) */}
      <div aria-live={paused ? "polite" : "off"} className="absolute inset-0">
        {slides.map((s, i) => {
          const isCurrent = i === current;
          const isPrev = i === previous;
          if (!isCurrent && !isPrev) return null;
          return (
            <div
              key={`${s.id}-${isCurrent ? cycle : "prev"}`}
              className={`absolute inset-0 ${isCurrent && previous !== null && !reduced ? "hero-wipe-in z-20" : isCurrent ? "z-20" : "z-10"}`}
            >
              <HeroSlideFrame slide={s} index={i} total={total} priority={i === 0} active={isCurrent} />
              {isCurrent && previous !== null && !reduced && <span aria-hidden="true" className="hero-wipe-edge" />}
            </div>
          );
        })}
      </div>

      {total > 1 && art && (
        <>
          <div className="absolute z-30 inset-x-0 bottom-2 sm:bottom-4 flex justify-center pointer-events-none">
            <div className="pointer-events-auto flex items-center gap-1 sm:gap-2 pl-2.5 pr-1 py-0.5 sm:py-1 rounded-full bg-[#0F2942]/45 backdrop-blur-md">
              <div className="flex items-center gap-1.5" role="tablist" aria-label={t("home.slideChoose")}>
                {slides.map((s, i) => (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    aria-selected={i === current}
                    aria-label={`${t("home.slideShow", { n: i + 1 })}: ${s.altText}`}
                    onClick={() => go(i)}
                    className="relative h-6 flex items-center"
                  >
                    <span className={`relative block h-[3px] rounded-full bg-white/35 overflow-hidden transition-[width] duration-500 ${i === current ? "w-8 sm:w-12" : "w-3 sm:w-4"}`}>
                      <span
                        key={i === current ? `p-${cycle}` : "idle"}
                        className={`absolute inset-0 rounded-full bg-white origin-left ${
                          i === current ? (paused ? "hero-progress is-paused" : "hero-progress") : "scale-x-0"
                        }`}
                        style={{ animationDuration: `${SLIDE_MS}ms` }}
                        onAnimationEnd={i === current ? () => go(current + 1) : undefined}
                      />
                    </span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                aria-label={playing ? t("home.slidePause") : t("home.slidePlay")}
                className="w-7 h-7 sm:w-8 sm:h-8 rounded-full text-white flex items-center justify-center hover:bg-white/15 transition-colors"
              >
                {playing ? <Pause className="w-3.5 h-3.5" aria-hidden="true" /> : <Play className="w-3.5 h-3.5" aria-hidden="true" />}
              </button>
            </div>
          </div>
          {[
            { dir: -1, label: t("home.slidePrev"), Icon: ChevronLeft, pos: "left-3 lg:left-5" },
            { dir: 1, label: t("home.slideNext"), Icon: ChevronRight, pos: "right-3 lg:right-5" },
          ].map(({ dir, label, Icon, pos }) => (
            <button
              key={label}
              type="button"
              onClick={() => go(current + dir)}
              aria-label={label}
              className={`hero-art-arrow hidden md:flex absolute z-30 top-1/2 -translate-y-1/2 ${pos} w-11 h-11 rounded-full bg-white/70 hover:bg-white backdrop-blur-md shadow-[0_6px_20px_-6px_rgba(30,25,22,0.35)] text-[#0F2942] items-center justify-center transition-all`}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
            </button>
          ))}
        </>
      )}

      {total > 1 && !art && (
        <div className="absolute z-30 inset-x-0 bottom-0 pb-5 sm:pb-7">
          <div className="max-w-7xl mx-auto px-5 sm:px-10 lg:px-14 flex items-center gap-4">
            <span className="font-accent text-xs text-[#E8D399] tabular-nums shrink-0" aria-hidden="true">
              {String(current + 1).padStart(2, "0")} <span className="text-white/40">/ {String(total).padStart(2, "0")}</span>
            </span>
            <div className="flex-1 flex items-center gap-2 max-w-md" role="tablist" aria-label={t("home.slideChoose")}>
              {slides.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={i === current}
                  aria-label={`${t("home.slideShow", { n: i + 1 })}${s.heading ? `: ${s.heading}` : ""}`}
                  onClick={() => go(i)}
                  className="group relative flex-1 h-8 flex items-center"
                >
                  <span className="relative block w-full h-[3px] rounded-full bg-white/25 overflow-hidden">
                    <span
                      key={i === current ? `p-${cycle}` : "idle"}
                      className={`absolute inset-0 rounded-full bg-[#E8D399] origin-left ${
                        i < current ? "scale-x-100" : i === current ? (paused ? "hero-progress is-paused" : "hero-progress") : "scale-x-0"
                      }`}
                      style={{ animationDuration: `${SLIDE_MS}ms` }}
                      onAnimationEnd={i === current ? () => go(current + 1) : undefined}
                    />
                  </span>
                </button>
              ))}
            </div>
            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                aria-label={playing ? t("home.slidePause") : t("home.slidePlay")}
                className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/20 text-white flex items-center justify-center transition-colors"
              >
                {playing ? <Pause className="w-4 h-4" aria-hidden="true" /> : <Play className="w-4 h-4" aria-hidden="true" />}
              </button>
              <button
                type="button"
                onClick={() => go(current - 1)}
                aria-label={t("home.slidePrev")}
                className="hidden sm:flex w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/20 text-white items-center justify-center transition-colors"
              >
                <ChevronLeft className="w-5 h-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => go(current + 1)}
                aria-label={t("home.slideNext")}
                className="hidden sm:flex w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/20 text-white items-center justify-center transition-colors"
              >
                <ChevronRight className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
