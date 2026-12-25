"use client";

import React, { useState, useMemo, useEffect, useId } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  SlidersHorizontal,
  Gift,
  X,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  Star,
  ShoppingCart,
  Eye,
  Pause,
  Play,
} from "lucide-react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { Product, Category } from "@/types";
import { useCart } from "@/context/CartContext";
import { ComboItem } from "@/lib/combos-store";
import { Button } from "@/components/ui/Button";
import { WishlistHeart } from "@/components/ui/WishlistHeart";
import { EmptyState } from "@/components/ui/Feedback";
import { NoResultsIllustration } from "@/components/illustrations";
import { isProductOutOfStock, useAddToCartFeedback } from "@/components/shop/ProductCard";
import { usePageVisible } from "@/hooks/useMotionBudget";
import { DURATION, EASE } from "@/lib/motion";
import { countProductsByCategory, flattenCategoryTree } from "@/lib/category-tree";
import { useT, useLocale } from "@/lib/i18n/client";
import { localizedName } from "@/lib/i18n/content";
import type { TFunction } from "@/lib/i18n/core";
import { computePriceBands, priceInRange, type PriceBand } from "@/lib/price-bands";
import { GiftIdeaBadge } from "@/components/shop/GiftIdeaBadge";

/* ─────────────────────────────────────────
   Badge colour map
───────────────────────────────────────── */
const BADGE_COLORS: Record<string, string> = {
  Bestseller: "bg-[#0284C7] text-white",
  Organic: "bg-[#38BDF8] text-[#0F2942]",
  Traditional: "bg-amber-600 text-white",
  "Healthy Snack": "bg-orange-500 text-white",
  New: "bg-blue-600 text-white",
  Sale: "bg-red-600 text-white",
};

/* ─────────────────────────────────────────
   Sidebar filter section accordion (Collapsible Dropdown)
───────────────────────────────────────── */
const FilterSection: React.FC<{
  title: string;
  isOpen: boolean;
  onToggle: () => void;
  activeCount?: number;
  /** Show every option without an inner scroll box (used for the category tree, so nothing is cut off). */
  fullHeight?: boolean;
  children: React.ReactNode;
}> = ({ title, isOpen, onToggle, activeCount = 0, fullHeight = false, children }) => {
  return (
    <div className="border-b border-stone-100 py-3">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className="flex items-center justify-between w-full min-h-[44px] text-left group cursor-pointer select-none"
      >
        <span className="text-xs font-bold uppercase tracking-wider text-[#0F2942] group-hover:text-[#0284C7] transition-colors flex items-center gap-2">
          {title}
          {activeCount > 0 && (
            <span className="w-4 h-4 rounded-full bg-[#0284C7] text-white text-xs flex items-center justify-center font-bold">
              {activeCount}
            </span>
          )}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-stone-400 group-hover:text-[#0284C7] transition-transform duration-200 ${
            isOpen ? "rotate-180 text-[#0284C7]" : ""
          }`}
        />
      </button>
      {isOpen && (
        <div className={`mt-3 space-y-2 pr-1 animate-enter ${fullHeight ? "" : "max-h-56 overflow-y-auto"}`}>
          {children}
        </div>
      )}
    </div>
  );
};

/* ─────────────────────────────────────────
   Shop Product Card (matching reference)
───────────────────────────────────────── */
const ShopProductCard: React.FC<{ product: Product; priority?: boolean; featured?: boolean }> = ({
  product,
  priority = false,
  featured = false,
}) => {
  const t = useT();
  const locale = useLocale();
  const { addToCart, openQuickView } = useCart();
  const reasonId = useId();
  const { state, lineQty, markAttempt } = useAddToCartFeedback(product.id);
  const isOutOfStock = isProductOutOfStock(product);
  const title = localizedName(product, locale);

  return (
    <div
      className={[
        "group relative h-full bg-white rounded-2xl border border-[#CFE7FA] shadow-[0_3px_14px_rgba(184,29,36,0.07)] flex flex-col overflow-hidden",
        "transition-[transform,box-shadow,border-color] duration-fast ease-standard",
        "[@media(hover:hover)]:hover:-translate-y-1 [@media(hover:hover)]:hover:shadow-card-hover [@media(hover:hover)]:hover:border-[#0284C7]",
        "[@media(hover:none)]:active:scale-[0.98] [@media(hover:none)]:active:duration-instant",
        "has-[a[data-card-link]:focus-visible]:ring-2 has-[a[data-card-link]:focus-visible]:ring-[#38BDF8] has-[a[data-card-link]:focus-visible]:ring-offset-2",
      ].join(" ")}
    >
      {/* Image */}
      <div className="relative aspect-[4/3] bg-[#f8faf5] overflow-hidden">
        {isOutOfStock && (
          <div className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider bg-stone-700/90 text-white shadow-sm">
            {t("c.outOfStock")}
          </div>
        )}

        <Image
          src={product.image}
          alt={title}
          fill
          priority={priority}
          className={`object-cover transition-transform duration-base ease-standard [@media(hover:hover)]:group-hover:scale-[1.04] ${
            isOutOfStock ? "opacity-60 grayscale-[30%]" : ""
          }`}
          sizes="(max-width: 420px) 100vw, (max-width: 768px) 50vw, (max-width: 1280px) 33vw, 25vw"
        />

        {/* Action Buttons (36 px visual, 44 px hit area) */}
        <div className="absolute top-2 right-2 flex flex-col gap-2 z-20">
          <WishlistHeart
            productId={product.id}
            productName={title}
            productImage={product.image}
            size="sm"
            className="before:absolute before:-inset-1 before:content-['']"
          />
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              openQuickView(product);
            }}
            className="relative w-9 h-9 rounded-full bg-white/95 border border-stone-200 text-stone-500 hover:text-[#0284C7] flex items-center justify-center shadow-sm transition-colors duration-fast active:scale-[0.94] cursor-pointer before:absolute before:-inset-1 before:content-['']"
            aria-label={t("card.quickView", { name: title })}
          >
            <Eye className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="p-3 sm:p-4 flex-1 flex flex-col">
        <p className="text-xs text-[#736C66] font-medium uppercase tracking-wider mb-0.5">
          {product.category}
        </p>
        {product.isGiftIdea && <GiftIdeaBadge className="self-start mb-1" />}
        {/* Stretched link: the whole card is one keyboard stop */}
        <Link
          href={`/product/${product.slug}`}
          data-card-link
          className="after:absolute after:inset-0 after:z-[1] after:content-['']"
        >
          <h3 className="font-sans font-bold text-sm text-[#0F2942] group-hover:text-[#0284C7] transition-colors duration-fast line-clamp-2 break-words leading-snug">
            {title}
          </h3>
        </Link>
        <p className="text-xs text-[#736C66] mt-0.5">{product.weight}</p>

        {/* Stars — only on featured cards, and only when real reviews exist */}
        {featured && product.reviewCount > 0 && (
          <div className="flex items-center gap-1 mt-1.5">
            <div className="flex" aria-hidden="true">
              {[1, 2, 3, 4, 5].map((s) => (
                <Star
                  key={s}
                  className={`w-3 h-3 ${
                    s <= Math.round(product.rating)
                      ? "fill-amber-400 text-amber-400"
                      : "text-stone-200"
                  }`}
                />
              ))}
            </div>
            <span className="text-xs text-[#736C66]">
              {product.rating} ({product.reviewCount})
            </span>
          </div>
        )}

        {/* Price */}
        <div className="flex items-baseline gap-1.5 mt-2 mb-3">
          <span className="font-bold text-base text-[#0284C7]">₹{product.price}</span>
          {product.originalPrice && product.originalPrice > product.price && (
            <span className="text-xs text-[#736C66] line-through">₹{product.originalPrice}</span>
          )}
        </div>

        {/* Add to Cart or Out of Stock */}
        <div className="mt-auto">
          {isOutOfStock ? (
            <>
              <Button
                variant="secondary"
                size="md"
                fullWidth
                aria-disabled="true"
                aria-describedby={reasonId}
                onClick={(e) => e.preventDefault()}
                className="relative z-10 !rounded-xl !text-xs opacity-60 cursor-not-allowed active:!scale-100"
                aria-label={t("card.addAria", { name: title })}
              >
                {t("c.addToCart")}
              </Button>
              <p id={reasonId} className="mt-1 text-xs font-semibold text-stone-500 text-center">
                {t("c.outOfStock")}
              </p>
            </>
          ) : (
            <Button
              variant="primary"
              size="md"
              fullWidth
              state={state}
              successLabel={t("card.added")}
              icon={<ShoppingCart className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                markAttempt();
                addToCart(product, 1, undefined, e);
              }}
              className="relative z-10 !rounded-xl !text-xs"
              aria-label={
                state === "success"
                  ? t("card.addedAria", { name: title })
                  : lineQty > 0
                  ? t("card.addAnotherAria", { name: title, n: lineQty })
                  : t("card.addAria", { name: title })
              }
            >
              {lineQty > 0 ? t("card.addMore", { n: lineQty }) : t("c.addToCart")}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};

/* ─────────────────────────────────────────
   LIST VIEW PRODUCT CARD
───────────────────────────────────────── */
const ShopProductListItem: React.FC<{ product: Product }> = ({ product }) => {
  const t = useT();
  const locale = useLocale();
  const { addToCart, openQuickView } = useCart();
  const reasonId = useId();
  const { state, markAttempt } = useAddToCartFeedback(product.id);
  const isOutOfStock = isProductOutOfStock(product);
  const title = localizedName(product, locale);

  return (
    <div className="group flex bg-white rounded-2xl border border-[#CFE7FA] shadow-[0_3px_14px_rgba(184,29,36,0.07)] transition-[box-shadow,border-color] duration-fast ease-standard [@media(hover:hover)]:hover:border-[#0284C7] [@media(hover:hover)]:hover:shadow-card-hover overflow-hidden">
      <div className="relative w-28 sm:w-36 shrink-0 bg-[#f8faf5]">
        {isOutOfStock && (
          <div className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider bg-stone-700/90 text-white shadow-sm">
            {t("c.outOfStock")}
          </div>
        )}

        <Link href={`/product/${product.slug}`} className="block w-full h-full" tabIndex={-1} aria-hidden="true">
          <Image src={product.image} alt="" fill className="object-cover" sizes="144px" />
        </Link>
        <WishlistHeart
          productId={product.id}
          productName={title}
          productImage={product.image}
          size="sm"
          className="!absolute top-2 right-2 before:absolute before:-inset-1 before:content-['']"
        />
      </div>
      <div className="p-4 flex-1 flex flex-col justify-between">
        <div>
          <p className="text-xs text-[#736C66] uppercase tracking-wider mb-0.5">{product.category}</p>
          {product.isGiftIdea && <GiftIdeaBadge className="mb-1" />}
          <Link href={`/product/${product.slug}`}>
            <h3 className="font-sans font-bold text-sm text-[#0F2942] hover:text-[#0284C7] transition-colors duration-fast">{title}</h3>
          </Link>
          <p className="text-xs text-[#736C66] mt-0.5">{product.weight}</p>
        </div>
        <div className="flex items-center justify-between gap-2 mt-3">
          <span className="font-bold text-base text-[#0284C7]">₹{product.price}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openQuickView(product)}
              className="w-11 h-11 flex items-center justify-center rounded-xl border border-stone-200 text-stone-500 hover:text-[#0284C7] hover:border-[#0284C7] transition-colors duration-fast cursor-pointer"
              aria-label={t("card.quickView", { name: title })}
            >
              <Eye className="w-4 h-4" aria-hidden="true" />
            </button>
            {isOutOfStock ? (
              <div className="text-right">
                <Button
                  variant="secondary"
                  size="md"
                  aria-disabled="true"
                  aria-describedby={reasonId}
                  onClick={(e) => e.preventDefault()}
                  className="!rounded-xl !text-xs opacity-60 cursor-not-allowed active:!scale-100"
                  aria-label={t("card.addAria", { name: title })}
                >
                  {t("card.add")}
                </Button>
                <p id={reasonId} className="mt-0.5 text-xs font-semibold text-stone-500">
                  {t("c.outOfStock")}
                </p>
              </div>
            ) : (
              <Button
                variant="primary"
                size="md"
                state={state}
                successLabel={t("card.added")}
                icon={<ShoppingCart className="w-3.5 h-3.5" aria-hidden="true" />}
                onClick={(e) => {
                  markAttempt();
                  addToCart(product, 1, undefined, e);
                }}
                className="!rounded-xl !text-xs min-w-[104px]"
                aria-label={t("card.addAria", { name: title })}
              >
                {t("card.add")}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/** Cap for Motion `layout` re-flow; larger pages just fade. */
const LAYOUT_ANIMATION_LIMIT = 24;

/* ─────────────────────────────────────────
   Hero Banner Slides
───────────────────────────────────────── */
const SHOP_HERO_SLIDES = [
  {
    image: "/images/buddy/hero-desktop.png",
    alt: "Buddy Craftwork handmade bouquets and gift hampers",
    tag: "Daily Eco Essentials",
  },
  {
    image: "/images/buddy/prod-chocolate-gift.png",
    alt: "Buddy Craftwork signature magic boxes and custom gifts",
    tag: "Magic Boxes & Gifts",
  },
  {
    image: "/images/buddy/prod-cards.png",
    alt: "Buddy Craftwork collection",
    tag: "Buddy Craftwork Collection",
  },
];

/* ─────────────────────────────────────────
   MAIN SHOP CLIENT
───────────────────────────────────────── */
/** Price range / pack size labels: filter values stay English (they are matched against product data), only the display is translated. */
function priceLabel(band: PriceBand, t: TFunction): string {
  const fmt = (n: number) => n.toLocaleString("en-IN");
  if (band.min <= 0 && band.max !== null) return t("shop.under", { amount: fmt(band.max) });
  if (band.max === null) return t("shop.andAbove", { amount: fmt(band.min) });
  return `₹${fmt(band.min)} – ₹${fmt(band.max - 1)}`;
}
function packLabel(size: string, t: TFunction): string {
  const ml = size.match(/^(\d+) ml \/ g$/);
  if (ml) return t("shop.pack.ml", { n: ml[1] });
  if (size === "1 Litre") return t("shop.pack.1l");
  if (size === "3 Litre") return t("shop.pack.3l");
  if (size === "5 Litre") return t("shop.pack.5l");
  if (size === "Box / Packet") return t("shop.pack.box");
  return size;
}

export const ShopClient: React.FC<{
  initialProducts?: Product[];
  initialCategories?: Category[];
  initialCombos?: ComboItem[];
  siteImages?: Record<string, string>;
  searchQuery?: string;
  /** From the URL: ?min= / ?max= (price band, max exclusive) and ?gift=1 */
  initialPriceRange?: { min: number; max: number | null } | null;
  initialGiftOnly?: boolean;
}> = ({ initialProducts = [], initialCategories, initialCombos = [], siteImages, searchQuery = "", initialPriceRange = null, initialGiftOnly = false }) => {
  const [searchTerm, setSearchTerm] = useState(searchQuery.trim());
  useEffect(() => setSearchTerm(searchQuery.trim()), [searchQuery]);
  const heroSlides = [
    {
      image: siteImages?.shop_hero_slide_1 || "/images/buddy/hero-desktop.png",
      alt: "Buddy Craftwork Daily Eco Essentials",
      tag: "Daily Eco Essentials",
    },
    {
      image: siteImages?.shop_hero_slide_2 || "/images/buddy/prod-cards.png",
      alt: "Buddy Craftwork Handmade Bouquets & Gift Hampers",
      tag: "Handmade Gifts",
    },
    {
      image: siteImages?.shop_hero_slide_3 || "/images/buddy/prod-chocolate-gift.png",
      alt: "Buddy Craftwork Handcrafted Living",
      tag: "Eco Crafts",
    },
  ];

  const [combosList, setCombosList] = useState<ComboItem[]>(initialCombos);
  const [showCombosOnly, setShowCombosOnly] = useState(false);
  const [currentHeroSlide, setCurrentHeroSlide] = useState(0);
  const [prevHeroSlide, setPrevHeroSlide] = useState<number | null>(null);
  const reduceMotion = useReducedMotion();
  const pageVisible = usePageVisible();
  const [heroUserPaused, setHeroUserPaused] = useState(false);
  const [heroHoverPaused, setHeroHoverPaused] = useState(false);
  // WCAG 2.2.2: never autoplays under reduced motion; pauses on hover/focus, hidden tab, or the pause button
  const heroPlaying = !reduceMotion && !heroUserPaused && !heroHoverPaused && pageVisible;

  // Auto-slide every 3.5 seconds (Right-to-Left slide)
  useEffect(() => {
    if (!heroPlaying || heroSlides.length < 2) return;
    const timer = setInterval(() => {
      setCurrentHeroSlide((curr) => {
        setPrevHeroSlide(curr);
        return (curr + 1) % heroSlides.length;
      });
    }, 3500);
    return () => clearInterval(timer);
  }, [heroSlides.length, heroPlaying]);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [priceRange, setPriceRange] = useState<{ min: number; max: number | null } | null>(initialPriceRange);
  const [giftOnly, setGiftOnly] = useState(initialGiftOnly);
  const [selectedPackSizes, setSelectedPackSizes] = useState<string[]>([]);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [outOfStockOnly, setOutOfStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState("popularity");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 8;
  const t = useT();
  const locale = useLocale();

  // Accordion open/close state for filter dropdowns (all closed by default)
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    combos: false,
    categories: false,
    price: initialPriceRange !== null,
    availability: false,
    packSize: false,
  });

  const toggleSection = (key: string) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Live published categories
  const [liveCategories, setLiveCategories] = useState<Category[]>(
    (initialCategories ?? []).filter((c) => c.status !== "Unpublished")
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
  }, []);

  // Fetch combos client-side if not pre-provided
  useEffect(() => {
    if (initialCombos.length === 0) {
      fetch("/api/combos?active=true")
        .then((res) => res.json())
        .then((data) => {
          if (data.success && Array.isArray(data.combos)) {
            setCombosList(data.combos.filter((c: ComboItem) => c.status === "active"));
          }
        })
        .catch((err) => console.error("Failed to load combos:", err));
    }
  }, [initialCombos.length]);

  // Map published combos into standard Product shape
  const comboProducts = useMemo<Product[]>(() => {
    return combosList
      .filter((c) => c.status !== "Unpublished" && c.status !== "draft")
      .map((c) => ({
        id: c.id,
        name: c.title,
        slug: c.slug,
        price: c.price,
        originalPrice: c.mrp,
        badge: c.badge || "Special Combo",
        image: c.image || "/images/buddy/prod-bouquet.png",
        images: c.images && c.images.length > 0 ? c.images : [c.image || "/images/buddy/prod-bouquet.png"],
        category: "Combos & Offers",
        categorySlug: "combos",
        rating: 0,
        reviewCount: 0,
        inStock: (c.stock !== undefined ? c.stock > 0 : c.inStock) && c.inStock !== false,
        stock: c.stock,
        hsnCode: c.hsnCode || "",
        weight: c.includedItems,
        description: `${c.description} Includes: ${c.includedItems}`,
        status: "Published",
        isCombo: true,
      } as any));
  }, [combosList]);

  // Display categories with Combos prepended
  const displayCategories = useMemo(() => {
    const list = [...liveCategories];
    if (combosList.length > 0 && !list.some((c) => c.slug === "combos")) {
      list.unshift({
        id: "cat-combos",
        name: "Combos & Value Packs",
        slug: "combos",
        image: "/images/buddy/prod-bouquet.png",
        description: "Special money-saving combos & value bundles",
        status: "Published",
      } as any);
    }
    return list;
  }, [liveCategories, combosList]);

  // Only show published products from database
  const liveList = useMemo(() => {
    return initialProducts.filter((p) => p.status !== "Unpublished");
  }, [initialProducts]);

  // Combined product catalog including combo packs
  const allProducts = useMemo(() => {
    return [...comboProducts, ...liveList];
  }, [comboProducts, liveList]);

  // Consistent out-of-stock check across the entire shop page
  const checkOutOfStock = (p: Product) =>
    (p.stock !== undefined && p.stock <= 0) || p.inStock === false;

  const inStockCount = useMemo(() => allProducts.filter((p) => !checkOutOfStock(p)).length, [allProducts]);
  const outOfStockCount = useMemo(() => allProducts.filter((p) => checkOutOfStock(p)).length, [allProducts]);

  const filteredProducts = useMemo(() => {
    let list = [...allProducts];

    const term = searchTerm.toLowerCase();
    if (term) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(term) ||
          (p.displayName ?? "").toLowerCase().includes(term) ||
          (locale === "ta" &&
            ((p.nameTa ?? "").toLowerCase().includes(term) || (p.descriptionTa ?? "").toLowerCase().includes(term))) ||
          (p.category ?? "").toLowerCase().includes(term) ||
          (p.description ?? "").toLowerCase().includes(term)
      );
    }

    // Combo filter toggle
    if (showCombosOnly) {
      list = list.filter((p) => (p as any).isCombo === true || p.categorySlug === "combos");
    }

    if (selectedCategories.length > 0) {
      // Picking a main category also shows its sub-categories' products
      const wanted = new Set(selectedCategories);
      for (const c of liveCategories) {
        const parent = c.parentId ? liveCategories.find((x) => x.id === c.parentId) : undefined;
        if (parent && wanted.has(parent.slug)) wanted.add(c.slug);
      }
      list = list.filter((p) => wanted.has(p.categorySlug));
    }
    if (priceRange) {
      list = list.filter((p) => priceInRange(p.price, priceRange));
    }
    if (giftOnly) {
      list = list.filter((p) => p.isGiftIdea === true);
    }
    if (inStockOnly && !outOfStockOnly) {
      list = list.filter((p) => !checkOutOfStock(p));
    } else if (outOfStockOnly && !inStockOnly) {
      list = list.filter((p) => checkOutOfStock(p));
    }
    if (selectedPackSizes.length > 0) {
      list = list.filter((p) =>
        selectedPackSizes.some((size) => {
          const s = size.toLowerCase();
          const pw = (p.weight || "").toLowerCase();
          if (s.includes("100") && pw.includes("100")) return true;
          if (s.includes("200") && pw.includes("200")) return true;
          if (s.includes("250") && pw.includes("250")) return true;
          if (s.includes("500") && pw.includes("500")) return true;
          if (s.includes("1 litre") && (pw.includes("1 l") || pw.includes("1l") || pw.includes("1 litre") || pw.includes("1 kg") || pw.includes("1kg"))) return true;
          if (s.includes("3 litre") && (pw.includes("3 l") || pw.includes("3l") || pw.includes("3 litre") || pw.includes("3 kg") || pw.includes("3kg"))) return true;
          if (s.includes("5 litre") && (pw.includes("5 l") || pw.includes("5l") || pw.includes("5 litre") || pw.includes("5 kg") || pw.includes("5kg"))) return true;
          if (s.includes("box") && (pw.includes("box") || pw.includes("packet") || pw.includes("pkt"))) return true;
          return false;
        })
      );
    }
    if (sortBy === "price-asc") list.sort((a, b) => a.price - b.price);
    else if (sortBy === "price-desc") list.sort((a, b) => b.price - a.price);
    return list;
  }, [selectedCategories, priceRange, giftOnly, selectedPackSizes, inStockOnly, outOfStockOnly, sortBy, allProducts, showCombosOnly, liveCategories, searchTerm, locale]);

  const toggleCategory = (slug: string) => {
    setSelectedCategories((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]
    );
    setCurrentPage(1);
  };

  const selectPriceBand = (band: PriceBand | null) => {
    setPriceRange(band ? { min: band.min, max: band.max } : null);
    setCurrentPage(1);
  };

  const togglePackSize = (size: string) => {
    setSelectedPackSizes((prev) =>
      prev.includes(size) ? prev.filter((x) => x !== size) : [...prev, size]
    );
    setCurrentPage(1);
  };

  const clearAll = () => {
    setShowCombosOnly(false);
    setSelectedCategories([]);
    setPriceRange(null);
    setGiftOnly(false);
    setSelectedPackSizes([]);
    setInStockOnly(false);
    setOutOfStockOnly(false);
    setSearchTerm("");
    if (typeof window !== "undefined" && window.location.search.includes("q=")) {
      window.history.replaceState(null, "", "/shop");
    }
    setCurrentPage(1);
  };

  const hasFilters =
    showCombosOnly ||
    selectedCategories.length > 0 ||
    priceRange !== null ||
    giftOnly ||
    selectedPackSizes.length > 0 ||
    inStockOnly ||
    outOfStockOnly;

  // Price bands come from the real prices on sale (see src/lib/price-bands.ts); hidden when there is nothing to compare
  const priceBands = useMemo(() => computePriceBands(allProducts.map((p) => p.price)), [allProducts]);
  const hasGiftIdeas = useMemo(() => allProducts.some((p) => p.isGiftIdea === true), [allProducts]);

  // Keep ?min= / ?max= / ?gift=1 in the address bar (shareable); other params such as ?q= are left alone
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    params.delete("min");
    params.delete("max");
    params.delete("gift");
    if (priceRange) {
      if (priceRange.min > 0) params.set("min", String(priceRange.min));
      if (priceRange.max !== null) params.set("max", String(priceRange.max));
    }
    if (giftOnly) params.set("gift", "1");
    const qs = params.toString();
    const next = `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`;
    if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
      window.history.replaceState(null, "", next);
    }
  }, [priceRange, giftOnly]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedProducts = useMemo(() => {
    const start = (safeCurrentPage - 1) * PAGE_SIZE;
    return filteredProducts.slice(start, start + PAGE_SIZE);
  }, [filteredProducts, safeCurrentPage, PAGE_SIZE]);

  // Smart compact pagination: Prev 1, 2, 3 ... Next
  const paginationPages = useMemo<(number | string)[]>(() => {
    if (totalPages <= 5) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const current = safeCurrentPage;
    const pages: (number | string)[] = [];

    if (current <= 2) {
      pages.push(1, 2, 3, "...", totalPages);
    } else if (current === 3) {
      pages.push(1, 2, 3, 4, "...", totalPages);
    } else if (current >= totalPages - 1) {
      pages.push(1, "...", totalPages - 2, totalPages - 1, totalPages);
    } else if (current === totalPages - 2) {
      pages.push(1, "...", totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
    } else {
      pages.push(1, "...", current - 1, current, current + 1, "...", totalPages);
    }
    return pages;
  }, [safeCurrentPage, totalPages]);

  const handlePageChange = (page: number) => {
    if (page < 1 || page > totalPages) return;
    setCurrentPage(page);
    const element = document.getElementById("all-products");
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const categoryCounts: Record<string, number> = useMemo(() => {
    const counts: Record<string, number> = {};
    allProducts.forEach((p) => {
      counts[p.categorySlug] = (counts[p.categorySlug] || 0) + 1;
    });
    // A main category counts its sub-categories' products too (same rule as the filter and category page)
    const tree = countProductsByCategory(liveCategories, allProducts);
    for (const c of liveCategories) if (!c.parentId) counts[c.slug] = tree[c.slug] ?? counts[c.slug] ?? 0;
    return counts;
  }, [allProducts, liveCategories]);

  /* ── Sidebar JSX (Controlled Accordions matching reference image) ── */
  const SidebarContent = () => (
    <aside className="w-full">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 mb-2 border-b border-stone-100">
        <span className="text-sm font-bold text-[#0F2942] flex items-center gap-1.5">
          <SlidersHorizontal className="w-4 h-4 text-[#0284C7]" />
          {t("shop.filterProducts")}
        </span>
        {hasFilters && (
          <button
            onClick={clearAll}
            className="text-xs font-semibold text-[#0284C7] hover:underline cursor-pointer"
          >
            {t("shop.clearAll")}
          </button>
        )}
      </div>

      {/* 0. COMBO OFFERS Dropdown */}
      <FilterSection
        title={t("shop.comboOffers")}
        isOpen={openSections.combos}
        onToggle={() => toggleSection("combos")}
        activeCount={showCombosOnly ? 1 : 0}
      >
        <label className="flex items-center gap-2.5 cursor-pointer group py-1 px-1.5 rounded-lg hover:bg-brand-primaryLight/60 transition-colors">
          <input
            type="checkbox"
            checked={showCombosOnly}
            onChange={(e) => {
              setShowCombosOnly(e.target.checked);
              setCurrentPage(1);
            }}
            className="w-3.5 h-3.5 rounded border-stone-300 accent-[#0284C7] cursor-pointer"
          />
          <span className="text-xs font-semibold text-[#0284C7] group-hover:underline transition-colors flex-1 flex items-center gap-1.5">
            {t("shop.comboDeals")}
          </span>
          <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-brand-primaryLight text-[#0284C7]">
            {combosList.length} Deals
          </span>
        </label>
      </FilterSection>

      {/* 1. CATEGORIES Dropdown */}
      <FilterSection
        title={t("shop.categories")}
        fullHeight
        isOpen={openSections.categories}
        onToggle={() => toggleSection("categories")}
        activeCount={selectedCategories.length}
      >
        {flattenCategoryTree(displayCategories).map((cat) => (
          <label
            key={cat.id}
            className={`flex items-center gap-2.5 cursor-pointer group py-0.5 ${cat.depth === 1 ? "ml-5 pl-3 border-l-2 border-[#CFE7FA]" : ""}`}
          >
            <input
              type="checkbox"
              checked={selectedCategories.includes(cat.slug)}
              onChange={() => toggleCategory(cat.slug)}
              className="w-3.5 h-3.5 rounded border-stone-300 accent-[#0284C7] cursor-pointer"
            />
            <span
              className={`text-xs group-hover:text-[#0284C7] transition-colors flex-1 ${cat.depth === 1 ? "text-stone-600" : "font-semibold text-stone-800"}`}
            >
              {localizedName(cat, locale)}
            </span>
            <span className="text-xs text-[#736C66]">({categoryCounts[cat.slug] ?? 0})</span>
          </label>
        ))}
      </FilterSection>

      {/* 2. PRICE RANGE Dropdown (bands computed from the real prices; hidden when there is nothing to compare) */}
      {priceBands.length >= 2 && (
        <FilterSection
          title={t("shop.priceRange")}
          isOpen={openSections.price}
          onToggle={() => toggleSection("price")}
          activeCount={priceRange ? 1 : 0}
        >
          <div role="radiogroup" aria-label={t("shop.priceRange")}>
            {priceBands.map((band) => {
              const active = priceRange !== null && priceRange.min === band.min && priceRange.max === band.max;
              return (
                <label key={`${band.min}-${band.max ?? "up"}`} className="flex items-center gap-2.5 cursor-pointer group py-0.5">
                  <input
                    type="radio"
                    name="price-band"
                    checked={active}
                    onChange={() => selectPriceBand(band)}
                    className="w-3.5 h-3.5 border-stone-300 accent-[#0284C7] cursor-pointer"
                  />
                  <span className="text-xs text-stone-700 group-hover:text-[#0284C7] transition-colors flex-1">
                    {priceLabel(band, t)}
                  </span>
                  <span className="text-xs text-[#736C66]">({band.count})</span>
                </label>
              );
            })}
          </div>
        </FilterSection>
      )}

      {/* 3. AVAILABILITY Dropdown */}
      <FilterSection
        title={t("shop.availability")}
        isOpen={openSections.availability}
        onToggle={() => toggleSection("availability")}
        activeCount={(inStockOnly ? 1 : 0) + (outOfStockOnly ? 1 : 0)}
      >
        <label className="flex items-center gap-2.5 cursor-pointer group py-0.5">
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={(e) => {
              setInStockOnly(e.target.checked);
              setCurrentPage(1);
            }}
            className="w-3.5 h-3.5 rounded border-stone-300 accent-[#0284C7] cursor-pointer"
          />
          <span className="text-xs text-stone-700 group-hover:text-[#0284C7] transition-colors">
            {t("shop.inStockN", { n: inStockCount })}
          </span>
        </label>
        <label className="flex items-center gap-2.5 cursor-pointer group py-0.5">
          <input
            type="checkbox"
            checked={outOfStockOnly}
            onChange={(e) => {
              setOutOfStockOnly(e.target.checked);
              setCurrentPage(1);
            }}
            className="w-3.5 h-3.5 rounded border-stone-300 accent-[#0284C7] cursor-pointer"
          />
          <span className="text-xs text-stone-700 group-hover:text-[#0284C7] transition-colors">
            {t("shop.outStockN", { n: outOfStockCount })}
          </span>
        </label>
      </FilterSection>

      {/* 5. PACK SIZE Dropdown */}
      <FilterSection
        title={t("shop.packSize")}
        isOpen={openSections.packSize}
        onToggle={() => toggleSection("packSize")}
        activeCount={selectedPackSizes.length}
      >
        {["100 ml / g", "200 ml / g", "250 ml / g", "500 ml / g", "1 Litre", "3 Litre", "5 Litre", "Box / Packet"].map(
          (size) => (
            <label key={size} className="flex items-center gap-2.5 cursor-pointer group py-0.5">
              <input
                type="checkbox"
                checked={selectedPackSizes.includes(size)}
                onChange={() => togglePackSize(size)}
                className="w-3.5 h-3.5 rounded border-stone-300 accent-[#0284C7] cursor-pointer"
              />
              <span className="text-xs text-stone-700 group-hover:text-[#0284C7] transition-colors">
                {packLabel(size, t)}
              </span>
            </label>
          )
        )}
      </FilterSection>

    </aside>
  );

  return (
    <div className="w-full bg-[#faf8f3]">
      {/* ════════════════════════════════════════
          HERO BANNER — Carousel with 3 Slides
         ════════════════════════════════════════ */}
      <section
        className="relative w-full overflow-hidden bg-black border-b border-[#e8e4d8]"
        aria-roledescription="carousel"
        aria-label={t("shop.highlights")}
        onMouseEnter={() => setHeroHoverPaused(true)}
        onMouseLeave={() => setHeroHoverPaused(false)}
        onFocus={() => setHeroHoverPaused(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHeroHoverPaused(false);
        }}
      >
        <div className="relative w-full min-h-[460px] sm:min-h-[520px] lg:h-[560px] flex items-center justify-center text-center py-12">
          
          {/* Background Image Carousel (Right-to-Left Sliding 3 Slides) */}
          <div className="absolute inset-0 z-0 overflow-hidden">
            {heroSlides.map((slide, idx) => {
              const isCurrent = idx === currentHeroSlide;
              const isPrev = idx === prevHeroSlide;

              let transformClass = "translate-x-full";
              let zClass = "z-0";
              let transitionClass = "transition-none";

              if (isCurrent) {
                transformClass = "translate-x-0";
                zClass = "z-[2]";
                transitionClass = prevHeroSlide === null ? "transition-none" : "transition-transform duration-slow ease-standard";
              } else if (isPrev) {
                transformClass = "-translate-x-full";
                zClass = "z-[1]";
                transitionClass = "transition-transform duration-slow ease-standard";
              }

              return (
                <div
                  key={slide.image}
                  className={`absolute inset-0 will-change-transform ${transformClass} ${zClass} ${transitionClass}`}
                  aria-hidden={!isCurrent}
                >
                  <Image
                    src={slide.image}
                    alt={slide.alt}
                    fill
                    priority={idx === 0}
                    className="object-cover object-center sm:object-top"
                    sizes="100vw"
                  />
                </div>
              );
            })}
          </div>

          {/* Full Black Shadow Overlay across the whole image */}
          <div className="absolute inset-0 bg-black/45 z-[5] pointer-events-none" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/40 z-[5] pointer-events-none" />

          {/* Centered Content Positioned Below the Wooden Board */}
          <div className="relative z-10 max-w-2xl mx-auto px-4 sm:px-6 flex flex-col items-center text-center space-y-2.5 sm:space-y-3">
            
            {/* Headline — Slightly tighter compact line spacing */}
            <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-bold text-white tracking-tight leading-[1.12] drop-shadow-xl">
              <span>{t("shop.heroTitle1")}</span>
              <span className="block mt-0.5 sm:mt-1 text-[#fcd34d] drop-shadow-[0_2px_12px_rgba(252,211,77,0.35)]">{t("shop.heroTitle2")}</span>
            </h1>

            {/* Subtitle */}
            <p className="text-base sm:text-lg lg:text-xl text-stone-100 leading-relaxed max-w-xl mx-auto font-normal drop-shadow-lg">
              {t("shop.heroText")}
            </p>

          </div>

          {/* Autoplay control (hidden when autoplay is off for reduced motion) */}
          {!reduceMotion && heroSlides.length > 1 && (
            <button
              type="button"
              onClick={() => setHeroUserPaused((p) => !p)}
              aria-pressed={heroUserPaused}
              aria-label={heroUserPaused ? t("home.slidePlay") : t("home.slidePause")}
              className="absolute bottom-4 right-4 z-10 w-11 h-11 rounded-full bg-black/45 border border-white/30 text-white flex items-center justify-center backdrop-blur-sm transition-colors duration-fast hover:bg-black/65 active:scale-[0.94]"
            >
              {heroUserPaused ? <Play className="w-4 h-4" aria-hidden="true" /> : <Pause className="w-4 h-4" aria-hidden="true" />}
            </button>
          )}
        </div>
      </section>

      {/* ════════════════════════════════════════
          MAIN CONTENT: SIDEBAR + PRODUCTS
         ════════════════════════════════════════ */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {/* Breadcrumb */}
        <nav className="text-xs text-[#736C66] flex items-center gap-1.5 mb-6">
          <Link href="/" className="hover:text-[#0284C7] transition-colors">{t("shop.home")}</Link>
          <span>›</span>
          <span className="text-[#0284C7] font-semibold">{t("shop.shop")}</span>
        </nav>

        {/* ── SLIDE-OVER FILTER DRAWER (Mobile & Desktop) ── */}
        <AnimatePresence>
        {sidebarOpen && (
          <div key="filter-drawer" className="fixed inset-0 z-50 overflow-hidden">
            <m.div
              className="fixed inset-0 bg-black/50 backdrop-blur-xs"
              onClick={() => setSidebarOpen(false)}
              aria-hidden="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: DURATION.base, ease: EASE.entrance } }}
              exit={{ opacity: 0, transition: { duration: DURATION.fast, ease: EASE.exit } }}
            />
            <m.div
              role="dialog"
              aria-modal="true"
              aria-label={t("shop.filterAria")}
              initial={{ x: "-100%" }}
              animate={{ x: 0, transition: { duration: DURATION.base, ease: EASE.entrance } }}
              exit={{ x: "-100%", transition: { duration: DURATION.fast, ease: EASE.exit } }}
              className="fixed inset-y-0 left-0 w-full max-w-xs sm:max-w-sm bg-white shadow-2xl z-50 flex flex-col h-full"
            >
              {/* Drawer Header */}
              <div className="flex items-center justify-between px-5 py-4 border-b border-stone-200 bg-[#faf8f3]">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-[#0284C7]" />
                  <span className="font-serif font-bold text-base text-[#0F2942]">{t("shop.filterProducts")}</span>
                  {hasFilters && (
                    <span className="w-5 h-5 rounded-full bg-[#0284C7] text-white text-xs font-bold flex items-center justify-center">
                      {selectedCategories.length + (priceRange ? 1 : 0) + (giftOnly ? 1 : 0) + selectedPackSizes.length + (inStockOnly ? 1 : 0) + (outOfStockOnly ? 1 : 0)}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  {hasFilters && (
                    <button
                      onClick={clearAll}
                      className="text-xs font-semibold text-[#0284C7] hover:underline cursor-pointer"
                    >
                      {t("shop.clearAll")}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSidebarOpen(false)}
                    className="w-11 h-11 flex items-center justify-center rounded-lg text-stone-500 hover:text-stone-800 hover:bg-stone-100 transition-colors duration-fast cursor-pointer"
                    aria-label={t("shop.closeFilters")}
                  >
                    <X className="w-5 h-5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Drawer Scrollable Content */}
              <div className="flex-1 overflow-y-auto p-5">
                <SidebarContent />
              </div>

              {/* Drawer Footer */}
              <div className="p-4 border-t border-stone-200 bg-[#faf8f3]">
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold transition-colors duration-fast shadow-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>{t("shop.viewResults", { n: filteredProducts.length })}</span>
                </button>
              </div>
            </m.div>
          </div>
        )}
        </AnimatePresence>

        {/* ── 2-COLUMN LAYOUT: DESKTOP SIDEBAR + PRODUCTS (Matching User Reference Image) ── */}
        <div className="flex flex-col lg:flex-row items-start gap-7">
          {/* Desktop Left Sidebar Card (Permanent on lg+ screens, matching reference screenshot) */}
          <div className="hidden lg:block w-64 xl:w-72 shrink-0 sticky top-24">
            <div className="bg-white rounded-3xl p-5 shadow-xs border border-stone-200/80">
              <SidebarContent />
            </div>
          </div>

          {/* Right Main Products Area */}
          <div className="flex-1 min-w-0 w-full">
            {/* ── ALL PRODUCTS HEADER ── */}
            <section id="all-products">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                <h2 className="font-serif text-xl sm:text-2xl font-bold text-[#0F2942]">
                  {t("shop.allProducts")}
                </h2>

                <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
                  {/* Filter toggle button - opens filter drawer on mobile (< lg) */}
                  <button
                    onClick={() => setSidebarOpen(true)}
                    className="lg:hidden inline-flex items-center gap-1.5 min-h-[44px] px-3 py-1.5 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-stone-700 hover:border-[#0284C7] hover:text-[#0284C7] shadow-2xs hover:shadow-xs transition-all cursor-pointer"
                  >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#0284C7]" />
                  <span>{t("shop.filterProducts")}</span>
                  {hasFilters && (
                    <span className="w-4 h-4 rounded-full bg-[#0284C7] text-white text-xs flex items-center justify-center font-bold">
                      {selectedCategories.length + (priceRange ? 1 : 0) + (giftOnly ? 1 : 0) + selectedPackSizes.length + (inStockOnly ? 1 : 0) + (outOfStockOnly ? 1 : 0)}
                    </span>
                  )}
                </button>

                {/* Sort */}
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  aria-label={t("shop.sortAria")}
                  className="min-h-[44px] text-xs border border-stone-200 rounded-xl px-3 py-1.5 bg-white text-stone-700 focus:outline-none focus:border-[#0284C7] cursor-pointer"
                >
                  <option value="popularity">{t("shop.sortPop")}</option>
                  <option value="price-asc">{t("shop.sortAsc")}</option>
                  <option value="price-desc">{t("shop.sortDesc")}</option>
                </select>

                {/* View toggle */}
                <div className="flex items-center border border-stone-200 rounded-xl overflow-hidden bg-white">
                  <button
                    onClick={() => setViewMode("grid")}
                    aria-pressed={viewMode === "grid"}
                    className={`w-11 h-11 flex items-center justify-center transition-colors duration-fast cursor-pointer ${viewMode === "grid" ? "bg-[#0284C7] text-white" : "text-stone-500 hover:text-[#0284C7]"}`}
                    aria-label={t("shop.gridView")}
                  >
                    <LayoutGrid className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setViewMode("list")}
                    aria-pressed={viewMode === "list"}
                    className={`w-11 h-11 flex items-center justify-center transition-colors duration-fast cursor-pointer ${viewMode === "list" ? "bg-[#0284C7] text-white" : "text-stone-500 hover:text-[#0284C7]"}`}
                    aria-label={t("shop.listView")}
                  >
                    <List className="w-4 h-4" />
                  </button>
                </div>

                {/* Count */}
                <span className="hidden sm:block text-xs text-stone-500 whitespace-nowrap" aria-live="polite">
                  {t("shop.showing", { from: filteredProducts.length > 0 ? (safeCurrentPage - 1) * PAGE_SIZE + 1 : 0, to: Math.min(safeCurrentPage * PAGE_SIZE, filteredProducts.length), total: filteredProducts.length })}
                </span>
              </div>
            </div>

            {/* Quick filter: gift ideas (only offered when the owner has tagged at least one product) */}
            {(hasGiftIdeas || giftOnly) && (
              <div className="flex flex-wrap items-center gap-2 mb-4">
                <button
                  type="button"
                  data-testid="gift-filter-chip"
                  aria-pressed={giftOnly}
                  onClick={() => {
                    setGiftOnly((v) => !v);
                    setCurrentPage(1);
                  }}
                  className={`inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full border text-xs font-semibold transition-colors cursor-pointer ${
                    giftOnly
                      ? "bg-[#0284C7] border-[#0284C7] text-white"
                      : "bg-white border-stone-300 text-stone-800 hover:border-[#0284C7] hover:text-[#0284C7]"
                  }`}
                >
                  <Gift className="w-3.5 h-3.5" aria-hidden="true" />
                  {t("shop.giftIdeas")}
                </button>
              </div>
            )}

            {/* Active filter chips */}
            {hasFilters && (
              <div className="flex flex-wrap items-center gap-2 mb-5 p-2.5 bg-white rounded-xl border border-stone-200/70">
                <span className="text-xs text-[#736C66] font-medium">{t("shop.activeFilters")}</span>
                {showCombosOnly && (
                  <button
                    onClick={() => setShowCombosOnly(false)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-brand-primaryLight text-[#0284C7] text-xs font-semibold hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                    title={t("shop.removeCombo")}
                  >
                    <span>{t("shop.combosOnly")}</span>
                    <X className="w-3 h-3" />
                  </button>
                )}
                {selectedCategories.map((slug) => {
                  const cat = displayCategories.find((c) => c.slug === slug) || liveCategories.find((c) => c.slug === slug);
                  return (
                    <button
                      key={slug}
                      onClick={() => toggleCategory(slug)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E0F2FE] text-[#0284C7] text-xs font-semibold hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                      title={t("shop.removeFilter")}
                    >
                      <span>{cat?.name ?? slug}</span>
                      <X className="w-3 h-3" />
                    </button>
                  );
                })}
                {priceRange && (
                  <button
                    onClick={() => selectPriceBand(null)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E0F2FE] text-[#0284C7] text-xs font-semibold hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                    title={t("shop.removeFilter")}
                  >
                    <span>
                      {priceLabel(
                        priceBands.find((b) => b.min === priceRange.min && b.max === priceRange.max) ?? { min: priceRange.min, max: priceRange.max, count: 0 },
                        t
                      )}
                    </span>
                    <X className="w-3 h-3" />
                  </button>
                )}
                {giftOnly && (
                  <button
                    onClick={() => setGiftOnly(false)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E0F2FE] text-[#0284C7] text-xs font-semibold hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                    title={t("shop.removeFilter")}
                  >
                    <span>{t("shop.giftIdeas")}</span>
                    <X className="w-3 h-3" />
                  </button>
                )}
                {selectedPackSizes.map((size) => (
                  <button
                    key={size}
                    onClick={() => togglePackSize(size)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E0F2FE] text-[#0284C7] text-xs font-semibold hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                    title={t("shop.removeFilter")}
                  >
                    <span>{packLabel(size, t)}</span>
                    <X className="w-3 h-3" />
                  </button>
                ))}
                {inStockOnly && (
                  <button
                    onClick={() => setInStockOnly(false)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E0F2FE] text-[#0284C7] text-xs font-semibold hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                    title={t("shop.removeFilter")}
                  >
                    <span>{t("shop.inStock")}</span>
                    <X className="w-3 h-3" />
                  </button>
                )}
                {outOfStockOnly && (
                  <button
                    onClick={() => setOutOfStockOnly(false)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#fee2e2] text-red-700 text-xs font-semibold hover:bg-red-100 transition-colors cursor-pointer"
                    title={t("shop.removeFilter")}
                  >
                    <span>{t("shop.outStock")}</span>
                    <X className="w-3 h-3" />
                  </button>
                )}
                <button
                  onClick={clearAll}
                  className="text-xs text-[#0284C7] font-semibold hover:underline ml-1 cursor-pointer"
                >
                  {t("shop.clearAllLower")}
                </button>
              </div>
            )}

            {/* Product grid (Paginated products) */}
            {/* Filter/sort changes re-flow the grid (Motion layout; page size keeps it to <= 24 animated items).
                initial={false}: server-rendered cards are fully visible, only later changes animate. */}
            <div
              className={
                viewMode === "grid"
                  ? "grid grid-cols-1 min-[420px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3.5 sm:gap-5"
                  : "flex flex-col gap-3"
              }
            >
              <AnimatePresence initial={false} mode="popLayout">
                {paginatedProducts.map((product, i) => (
                  <m.div
                    key={`${viewMode}-${product.id}`}
                    layout={paginatedProducts.length <= LAYOUT_ANIMATION_LIMIT ? "position" : false}
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1, transition: { duration: DURATION.base, ease: EASE.entrance } }}
                    exit={{ opacity: 0, scale: 0.98, transition: { duration: DURATION.fast, ease: EASE.exit } }}
                    transition={{ layout: { duration: DURATION.base, ease: EASE.standard } }}
                  >
                    {viewMode === "grid" ? (
                      <ShopProductCard product={product} priority={i < 2} />
                    ) : (
                      <ShopProductListItem product={product} />
                    )}
                  </m.div>
                ))}
              </AnimatePresence>
            </div>

              {searchTerm && (
                <div className="mb-5 flex flex-wrap items-center gap-3 text-sm text-stone-700" role="status">
                  <span>
                    {t(filteredProducts.length === 1 ? "shop.result" : "shop.results", { n: filteredProducts.length })}{" "}
                    <strong>&ldquo;{searchTerm}&rdquo;</strong>
                  </span>
                  <button type="button" onClick={clearAll} className="text-[#0284C7] font-semibold hover:underline cursor-pointer">
                    {t("shop.clearSearch")}
                  </button>
                </div>
              )}

              {/* No results */}
              {filteredProducts.length === 0 && (
                <EmptyState
                  className="py-12"
                  illustration={<NoResultsIllustration size="md" />}
                  title={searchTerm ? t("shop.noneFor", { q: searchTerm }) : t("shop.noneMatch")}
                  actions={
                    <Button variant="primary" size="md" onClick={clearAll}>
                      {t("shop.clearFilters")}
                    </Button>
                  }
                >
                  {t("shop.tryRemoving")}
                </EmptyState>
              )}

              {/* Pagination */}
              {totalPages > 1 ? (
                <div className="flex items-center justify-center gap-1.5 sm:gap-2 mt-10">
                  <button
                    onClick={() => handlePageChange(safeCurrentPage - 1)}
                    disabled={safeCurrentPage === 1}
                    className="px-2.5 sm:px-3 min-w-[44px] h-11 rounded-lg text-xs font-semibold bg-white border border-stone-200 text-stone-600 hover:border-[#0284C7] hover:text-[#0284C7] disabled:opacity-40 disabled:pointer-events-none transition-colors duration-fast flex items-center justify-center gap-1 cursor-pointer"
                    aria-label={t("shop.prevPage")}
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{t("shop.prev")}</span>
                  </button>

                  {paginationPages.map((pageItem, idx) => {
                    if (pageItem === "...") {
                      return (
                        <span
                          key={`ellipsis-${idx}`}
                          className="w-7 h-8 flex items-center justify-center text-xs font-bold text-stone-400 select-none"
                        >
                          ...
                        </span>
                      );
                    }
                    const pageNum = Number(pageItem);
                    return (
                      <button
                        key={pageNum}
                        onClick={() => handlePageChange(pageNum)}
                        aria-current={pageNum === safeCurrentPage ? "page" : undefined}
                        aria-label={t("shop.page", { n: pageNum })}
                        className={`w-11 h-11 rounded-lg text-xs font-semibold transition-colors duration-fast cursor-pointer ${
                          pageNum === safeCurrentPage
                            ? "bg-[#0284C7] text-white shadow-sm"
                            : "bg-white border border-stone-200 text-stone-600 hover:border-[#0284C7] hover:text-[#0284C7]"
                        }`}
                      >
                        {pageNum}
                      </button>
                    );
                  })}

                  <button
                    onClick={() => handlePageChange(safeCurrentPage + 1)}
                    disabled={safeCurrentPage === totalPages}
                    className="px-2.5 sm:px-3 min-w-[44px] h-11 rounded-lg text-xs font-semibold bg-white border border-stone-200 text-stone-600 hover:border-[#0284C7] hover:text-[#0284C7] disabled:opacity-40 disabled:pointer-events-none transition-colors duration-fast flex items-center justify-center gap-1 cursor-pointer"
                    aria-label={t("shop.nextPage")}
                  >
                    <span className="hidden sm:inline">{t("shop.next")}</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-center gap-1.5 mt-10">
                  <span className="w-8 h-8 rounded-lg text-xs font-semibold bg-[#0284C7] text-white flex items-center justify-center shadow-sm">
                    1
                  </span>
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};
