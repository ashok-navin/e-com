"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { ArrowRight, LayoutGrid } from "lucide-react";
import { Category } from "@/types";
import { CategoryVisual } from "@/components/common/CategoryVisual";
import { useLocale } from "@/lib/i18n/client";
import { localizedName } from "@/lib/i18n/content";

const CARD_SURFACE = "bg-gradient-to-b from-[#EBF5FF] to-[#DFEEFF] border-[#CFE3FC]";

function CategoryMarqueeCard({
  category,
  locale,
}: {
  category: Category;
  locale: "en" | "ta";
}) {
  return (
    <Link
      href={`/category/${category.slug}`}
      className={`group relative flex flex-col items-center w-32 sm:w-40 lg:w-44 shrink-0 rounded-2xl p-2.5 sm:p-3 border ${CARD_SURFACE} shadow-[0_2px_10px_rgba(15,41,66,0.04)] hover:shadow-[0_10px_24px_rgba(2,132,199,0.14)] hover:border-[#38BDF8] transition-all duration-200 [@media(hover:hover)]:hover:-translate-y-1 active:scale-[0.97]`}
    >
      <div className="relative w-full aspect-square rounded-xl overflow-hidden bg-white/40">
        <CategoryVisual
          src={category.image || "/images/buddy/prod-bouquet.png"}
          alt={localizedName(category, locale)}
          slug={category.slug}
          sizes="(min-width: 1024px) 176px, (min-width: 640px) 160px, 128px"
        />
      </div>

      <p className="mt-2.5 mb-0.5 font-sans text-xs sm:text-sm font-semibold text-[#0F2942] group-hover:text-[#0284C7] transition-colors text-center leading-snug line-clamp-2 min-h-[2.25rem] flex items-center justify-center">
        {localizedName(category, locale)}
      </p>
    </Link>
  );
}

/** Ensures each marquee half is wide enough to fill even ultrawide screens seamlessly. */
function buildMarqueeHalf(items: Category[]): Category[] {
  if (items.length === 0) return [];
  const minItems = 12;
  const out: Category[] = [];
  while (out.length < minItems) {
    out.push(...items);
  }
  return out;
}

export const ShopByCategory: React.FC<{ initialCategories?: Category[]; productCounts?: Record<string, number> }> = ({
  initialCategories,
}) => {
  const locale = useLocale();
  const [liveCategories, setLiveCategories] = useState<Category[]>(
    (initialCategories ?? []).filter((c) => c.status !== "Unpublished" && c.status !== "Archived")
  );

  useEffect(() => {
    fetch("/api/categories?published=true&storefront=true")
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.categories)) {
          setLiveCategories(
            data.categories.filter((c: Category) => c.status !== "Unpublished" && c.status !== "Archived")
          );
        }
      })
      .catch(() => {});
  }, []);

  const mainIds = new Set(liveCategories.filter((c) => !c.parentId).map((c) => c.id));
  const shownCategories = liveCategories.filter((c) => !c.parentId || !mainIds.has(c.parentId));

  if (shownCategories.length === 0) return null;

  const mid = Math.ceil(shownCategories.length / 2);
  const row1Base = shownCategories.slice(0, mid);
  const row2Base = shownCategories.length > 1 ? shownCategories.slice(mid) : shownCategories;

  const row1Half = buildMarqueeHalf(row1Base);
  const row2Half = buildMarqueeHalf(row2Base);

  return (
    <section
      id="categories"
      className="py-8 sm:py-12 relative overflow-hidden bg-[#F4FAFF] border-b border-[#CFE7FA]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 mb-5 sm:mb-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#0F3A5E]/10 text-[#0F3A5E] flex items-center justify-center shrink-0">
              <LayoutGrid className="w-4 h-4 sm:w-5 sm:h-5" />
            </span>
            <h2 className="font-sans text-xl sm:text-2xl font-bold text-[#0F2942] tracking-tight">
              Shop by Category
            </h2>
          </div>

          <Link
            href="/category"
            className="group inline-flex items-center gap-1.5 text-sm sm:text-base font-semibold text-[#0F2942] hover:text-[#0284C7] transition-colors shrink-0"
          >
            <span>View All</span>
            <ArrowRight className="w-4 h-4 transition-transform duration-fast ease-standard [@media(hover:hover)]:group-hover:translate-x-1" />
          </Link>
        </div>
      </div>

      {/* Full-bleed 2-Row Opposite-Scrolling Marquee (Right -> Left & Left -> Right on Mobile + Desktop) */}
      <div className="w-full space-y-3 sm:space-y-4 relative z-10">
        {/* Row 1: Right -> Left */}
        <div className="cat-marquee-wrap w-full overflow-hidden">
          <div className="animate-marquee-rtl flex-nowrap" style={{ width: "max-content" }}>
            <div className="flex shrink-0 gap-3 sm:gap-4 pr-3 sm:pr-4">
              {row1Half.map((category, idx) => (
                <CategoryMarqueeCard
                  key={`r1a-${category.id}-${idx}`}
                  category={category}
                  locale={locale}
                />
              ))}
            </div>
            <div className="flex shrink-0 gap-3 sm:gap-4 pr-3 sm:pr-4" aria-hidden="true">
              {row1Half.map((category, idx) => (
                <CategoryMarqueeCard
                  key={`r1b-${category.id}-${idx}`}
                  category={category}
                  locale={locale}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Row 2: Left -> Right */}
        <div className="cat-marquee-wrap w-full overflow-hidden">
          <div className="animate-marquee-ltr flex-nowrap" style={{ width: "max-content" }}>
            <div className="flex shrink-0 gap-3 sm:gap-4 pr-3 sm:pr-4">
              {row2Half.map((category, idx) => (
                <CategoryMarqueeCard
                  key={`r2a-${category.id}-${idx}`}
                  category={category}
                  locale={locale}
                />
              ))}
            </div>
            <div className="flex shrink-0 gap-3 sm:gap-4 pr-3 sm:pr-4" aria-hidden="true">
              {row2Half.map((category, idx) => (
                <CategoryMarqueeCard
                  key={`r2b-${category.id}-${idx}`}
                  category={category}
                  locale={locale}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
