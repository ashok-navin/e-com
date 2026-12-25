"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, Maximize2, X } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { DURATION, EASE } from "@/lib/motion";
import { useT } from "@/lib/i18n/client";

interface ProductImageGalleryProps {
  images?: string[];
  productName: string;
  isOutOfStock?: boolean;
  organicCert?: string;
  badge?: string;
}

export const ProductImageGallery: React.FC<ProductImageGalleryProps> = ({
  images: rawImages,
  productName,
  isOutOfStock,
  organicCert,
  badge,
}) => {
  const t = useT();
  // Filter valid image URLs and ensure at least one fallback image
  const images = (Array.isArray(rawImages) && rawImages.length > 0
    ? rawImages
    : ["/images/buddy/prod-bouquet.png"]
  ).filter((src) => typeof src === "string" && src.trim().length > 0);

  const [activeIndex, setActiveIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const currentIndex = activeIndex >= images.length ? 0 : activeIndex;
  const currentImage = images[currentIndex] || "/images/buddy/prod-bouquet.png";

  const prevImage = () => {
    setActiveIndex((prev) => (prev > 0 ? prev - 1 : images.length - 1));
  };

  const nextImage = () => {
    setActiveIndex((prev) => (prev < images.length - 1 ? prev + 1 : 0));
  };

  // Lightbox: Esc closes, arrow keys navigate, focus moves into the dialog and returns to the trigger
  const lightboxRef = useRef<HTMLDivElement>(null);
  const zoomBtnRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!lightboxOpen) return;
    const trigger = zoomBtnRef.current;
    lightboxRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxOpen(false);
      if (images.length > 1 && e.key === "ArrowLeft") setActiveIndex((p) => (p > 0 ? p - 1 : images.length - 1));
      if (images.length > 1 && e.key === "ArrowRight") setActiveIndex((p) => (p < images.length - 1 ? p + 1 : 0));
      if (e.key === "Tab" && lightboxRef.current) {
        const f = lightboxRef.current.querySelectorAll<HTMLElement>("button");
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      trigger?.focus();
    };
  }, [lightboxOpen, images.length]);

  const arrowCls =
    "absolute top-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full bg-white/90 hover:bg-white text-stone-700 hover:text-stone-950 shadow-md flex items-center justify-center transition-colors duration-fast active:scale-[0.94] cursor-pointer";

  return (
    <div className="flex flex-col items-center w-full">
      {/* ── Main Image Container ── */}
      <div className="relative w-full aspect-[4/3] max-w-xl bg-[#F4FAFF] rounded-2xl sm:rounded-3xl border border-[#CFE7FA] flex items-center justify-center overflow-hidden group shadow-sm">
        {/* Out of stock badge */}
        {isOutOfStock && (
          <div className="absolute top-4 left-4 z-10 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-red-600/90 text-white backdrop-blur-xs shadow-sm">
            {t("pd.outOfStockBadge")}
          </div>
        )}

        {/* Product Badge (e.g. Bestseller, Signature, Organic) */}
        {!isOutOfStock && badge && (
          <div className="absolute top-4 left-4 z-10 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-[#0284C7] text-white shadow-xs">
            {badge}
          </div>
        )}

        {/* Zoom / Lightbox Trigger Button */}
        {/* Always visible on touch and keyboard; on pointer devices it fades in on hover (and on focus) */}
        <button
          ref={zoomBtnRef}
          type="button"
          onClick={() => setLightboxOpen(true)}
          className="absolute top-3 right-3 z-10 w-11 h-11 rounded-full bg-white/90 hover:bg-white text-stone-700 hover:text-stone-900 shadow-sm flex items-center justify-center transition-[opacity,transform] duration-fast ease-standard active:scale-[0.94] cursor-pointer [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 focus-visible:!opacity-100"
          aria-label={t("pd.expand", { n: currentIndex + 1, name: productName })}
          aria-haspopup="dialog"
        >
          <Maximize2 className="w-4 h-4" aria-hidden="true" />
        </button>

        {/* Main Display Image */}
        {/* Slides cross-fade; the first image is server-rendered fully visible (initial={false}) */}
        <div className="relative w-full h-full cursor-zoom-in" onClick={() => setLightboxOpen(true)}>
          <AnimatePresence initial={false}>
            <m.div
              key={currentImage}
              className="absolute inset-0"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: DURATION.base, ease: EASE.standard } }}
              exit={{ opacity: 0, transition: { duration: DURATION.base, ease: EASE.standard } }}
            >
              <Image
                src={currentImage}
                alt={t("pd.photoAlt", { name: productName, n: currentIndex + 1 })}
                fill
                priority={currentIndex === 0}
                className="object-cover object-center select-none transition-transform duration-base ease-standard [@media(hover:hover)]:group-hover:scale-[1.03]"
                sizes="(max-width: 1024px) 100vw, 50vw"
              />
            </m.div>
          </AnimatePresence>
        </div>

        {/* Prev / Next navigation arrows on main image if multiple images */}
        {images.length > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                prevImage();
              }}
              className={`${arrowCls} left-2`}
              aria-label={t("pd.prevImage")}
            >
              <ChevronLeft className="w-5 h-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                nextImage();
              }}
              className={`${arrowCls} right-2`}
              aria-label={t("pd.nextImage")}
            >
              <ChevronRight className="w-5 h-5" aria-hidden="true" />
            </button>
          </>
        )}

        {/* Image count indicator if multiple */}
        {images.length > 1 && (
          <div
            className="absolute bottom-3 right-3 z-10 px-2 py-0.5 rounded-full text-xs font-semibold bg-stone-900/60 text-white backdrop-blur-xs tabular-nums"
            aria-live="polite"
            aria-atomic="true"
          >
            <span className="sr-only">{t("pd.photo")} </span>
            {currentIndex + 1} / {images.length}
          </div>
        )}
      </div>

      {/* ── Flipkart / Meesho Style Thumbnails Row Underneath ── */}
      {images.length > 1 && (
        <div className="w-full max-w-md mt-3.5">
          <div className="flex items-center gap-2.5 sm:gap-3 overflow-x-auto pb-2 pt-1 px-1 justify-start sm:justify-center">
            {images.map((img, idx) => {
              const isActive = idx === currentIndex;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  onMouseEnter={() => setActiveIndex(idx)}
                  aria-current={isActive ? "true" : undefined}
                  className={`relative w-16 h-16 sm:w-18 sm:h-18 shrink-0 rounded-xl overflow-hidden bg-white transition-[transform,opacity,border-color,box-shadow] duration-fast ease-standard cursor-pointer ${
                    isActive
                      ? "border-2 border-[#0284C7] ring-2 ring-[#0284C7]/25 shadow-md scale-105 -translate-y-0.5"
                      : "border border-stone-200 hover:border-stone-400 opacity-70 hover:opacity-100"
                  }`}
                  aria-label={t("pd.viewPhoto", { n: idx + 1 })}
                >
                  <Image
                    src={img}
                    alt={t("pd.thumbAlt", { name: productName, n: idx + 1 })}
                    fill
                    className="object-contain p-1"
                    sizes="72px"
                  />
                  {isActive && (
                    <span className="absolute bottom-0 inset-x-0 h-1 bg-[#0284C7]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Organic Cert Badge */}
      {organicCert && (
        <div className="mt-4 inline-flex items-center gap-1.5 bg-brand-primaryLight text-brand-primaryDark border border-brand-cream200/60 text-xs font-semibold px-3 py-1 rounded-full">
          <span>🌱 {organicCert}</span>
        </div>
      )}

      {/* ── Fullscreen Lightbox Modal ── */}
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 sm:p-8 animate-enter"
          onClick={() => setLightboxOpen(false)}
        >
          <div
            ref={lightboxRef}
            role="dialog"
            aria-modal="true"
            aria-label={t("pd.photos", { name: productName })}
            className="relative max-w-4xl w-full max-h-[90vh] bg-white rounded-2xl p-4 sm:p-6 flex flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Close button */}
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              className="absolute top-3 right-3 sm:top-4 sm:right-4 w-11 h-11 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-700 flex items-center justify-center transition-all z-10 cursor-pointer"
              aria-label={t("pd.closeViewer")}
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>

            {/* Modal Main Image */}
            <div className="relative w-full h-[55vh] sm:h-[65vh]">
              <Image
                src={currentImage}
                alt={productName}
                fill
                className="object-contain"
                sizes="(max-width: 1024px) 100vw, 80vw"
              />
            </div>

            {/* Modal Navigation */}
            {images.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={prevImage}
                  className="absolute left-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/90 hover:bg-white shadow-lg text-stone-800 flex items-center justify-center cursor-pointer"
                  aria-label={t("pd.prevImage")}
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
                <button
                  type="button"
                  onClick={nextImage}
                  className="absolute right-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/90 hover:bg-white shadow-lg text-stone-800 flex items-center justify-center cursor-pointer"
                  aria-label={t("pd.nextImage")}
                >
                  <ChevronRight className="w-6 h-6" />
                </button>

                {/* Modal Thumbnails */}
                <div className="flex items-center gap-2 mt-4 overflow-x-auto max-w-full pb-1">
                  {images.map((img, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      aria-label={t("pd.viewPhoto", { n: idx + 1 })}
                      aria-current={idx === currentIndex ? "true" : undefined}
                      className={`relative w-12 h-12 sm:w-14 sm:h-14 shrink-0 rounded-lg overflow-hidden border-2 transition-[opacity,border-color] duration-fast cursor-pointer ${
                        idx === currentIndex
                          ? "border-[#0284C7] ring-2 ring-[#0284C7]/30"
                          : "border-stone-200 opacity-60 hover:opacity-100"
                      }`}
                    >
                      <Image
                        src={img}
                        alt=""
                        fill
                        sizes="56px"
                        className="object-contain p-0.5"
                      />
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
