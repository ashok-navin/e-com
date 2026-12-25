"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo, useId } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, X, ArrowRight, ShoppingCart } from "lucide-react";
import { AnimatePresence, m } from "motion/react";
import { useCart } from "@/context/CartContext";
import { Product } from "@/types";
import { Skeleton, StatusRow } from "@/components/ui/Feedback";
import { NoResultsIllustration } from "@/components/illustrations";
import { DURATION, EASE, staggerDelay } from "@/lib/motion";
import { useT, useLocale } from "@/lib/i18n/client";
import { localizedName } from "@/lib/i18n/content";

type LoadState = "idle" | "loading" | "ready" | "error";

const FOCUSABLE = 'a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])';

export const SearchModal: React.FC = () => {
  const { isSearchOpen, closeSearch } = useCart();
  return <AnimatePresence>{isSearchOpen && <SearchDialog key="search" onClose={closeSearch} />}</AnimatePresence>;
};

// Products are cached for the session so reopening search is instant
let productCache: Product[] | null = null;

function SearchDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const locale = useLocale();
  const { addToCart } = useCart();
  const router = useRouter();
  const titleId = useId();
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [products, setProducts] = useState<Product[]>(productCache ?? []);
  const [load, setLoad] = useState<LoadState>(productCache ? "ready" : "idle");
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);

  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  const fetchProducts = useCallback(() => {
    setLoad("loading");
    fetch("/api/products")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (!data?.success || !Array.isArray(data.products)) throw new Error("Unexpected response");
        const list = (data.products as Product[]).filter((p) => p.status !== "Unpublished");
        productCache = list;
        setProducts(list);
        setLoad("ready");
      })
      .catch(() => setLoad("error"));
  }, []);

  useEffect(() => {
    if (!productCache) fetchProducts();
  }, [fetchProducts]);

  // 150 ms debounce before filtering
  useEffect(() => {
    const t = setTimeout(() => setDebounced(query), 150);
    return () => clearTimeout(t);
  }, [query]);

  // Focus in, Esc closes, Tab is trapped, focus returns to the opener
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const t = setTimeout(() => inputRef.current?.focus(), 50);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeRef.current();
        return;
      }
      const panel = panelRef.current;
      if (e.key !== "Tab" || !panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener("keydown", onKey);
      if (opener && document.contains(opener)) opener.focus();
    };
  }, []);

  const q = debounced.trim().toLowerCase();
  const filteredProducts = useMemo(
    () =>
      q
        ? products.filter(
            (p) =>
              p.name.toLowerCase().includes(q) ||
              (p.displayName && p.displayName.toLowerCase().includes(q)) ||
              p.category.toLowerCase().includes(q) ||
              (p.description && p.description.toLowerCase().includes(q)) ||
              (locale === "ta" &&
                ((p.nameTa && p.nameTa.toLowerCase().includes(q)) ||
                  (p.descriptionTa && p.descriptionTa.toLowerCase().includes(q))))
          )
        : products.slice(0, 4),
    [products, q, locale]
  );

  // Up to 4 real categories (from the loaded catalogue) to suggest when nothing matches
  const categoryChips = useMemo(() => {
    const seen = new Map<string, string>();
    for (const p of products) {
      if (p.categorySlug && p.category && !seen.has(p.categorySlug)) seen.set(p.categorySlug, p.category);
      if (seen.size >= 4) break;
    }
    return Array.from(seen, ([slug, name]) => ({ slug, name }));
  }, [products]);

  const loading = load === "loading" || load === "idle";
  const announcement =
    load === "ready" && q
      ? filteredProducts.length === 0
        ? t("search.noneFor", { q: debounced.trim() })
        : t(filteredProducts.length === 1 ? "search.found1" : "search.foundN", { n: filteredProducts.length })
      : "";

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      {/* Backdrop */}
      <m.div
        className="fixed inset-0 bg-forest-950/50 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: { duration: DURATION.base, ease: EASE.entrance } }}
        exit={{ opacity: 0, transition: { duration: DURATION.fast, ease: EASE.exit } }}
      />

      <div className="relative min-h-full px-3 sm:px-4 flex items-start justify-center pt-8 sm:pt-24 pb-12 pointer-events-none">
        <m.div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0, transition: { duration: DURATION.base, ease: EASE.entrance } }}
          exit={{ opacity: 0, y: 8, transition: { duration: DURATION.fast, ease: EASE.exit } }}
          className="pointer-events-auto w-full max-w-2xl bg-white rounded-3xl text-left overflow-hidden shadow-2xl border border-brand-primaryLight"
        >
          <h2 id={titleId} className="sr-only">
            {t("search.title")}
          </h2>
          {/* Search Input Bar */}
          <div className="relative p-4 sm:p-6 border-b border-stone-100 bg-cream-50/60 flex items-center">
            <Search className="w-5 h-5 text-forest-700 mr-2 sm:mr-3 shrink-0" aria-hidden="true" />
            <form
              role="search"
              className="flex-1 min-w-0"
              onSubmit={(e) => {
                e.preventDefault();
                const term = query.trim();
                if (!term) return;
                onClose();
                router.push(`/shop?q=${encodeURIComponent(term)}`);
              }}
            >
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("search.ph")}
              aria-label={t("search.title")}
              enterKeyHint="search"
              className="w-full bg-transparent text-base sm:text-lg text-stone-900 placeholder-stone-400 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
            />
            </form>
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  inputRef.current?.focus();
                }}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-stone-400 hover:text-stone-700 hover:bg-stone-200/60 transition-colors duration-fast"
                aria-label={t("search.clear")}
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              className="ml-1 sm:ml-2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-stone-400 hover:text-stone-700 hover:bg-stone-200/60 transition-colors duration-fast"
              aria-label={t("search.close")}
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          {/* Results */}
          <div className="p-6" aria-busy={loading || undefined}>
            <p className="sr-only" role="status" aria-live="polite">
              {announcement}
            </p>
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#736C66]">
                {q && load === "ready" ? t("search.results", { n: filteredProducts.length }) : t("home.ecoBadge")}
              </span>
              <span className="text-xs text-brand-primary font-medium">{t("search.catalogue")}</span>
            </div>

            {load === "error" ? (
              <StatusRow
                tone="error"
                title={t("search.loadFail")}
                action={
                  <button
                    type="button"
                    onClick={fetchProducts}
                    className="min-h-[44px] px-4 rounded-full bg-white border border-stone-300 text-xs font-semibold text-[#0F2942] hover:border-[#0F2942] transition-colors duration-fast"
                  >
                    {t("ck.retry")}
                  </button>
                }
              >
                {t("ord.checkConn")}
              </StatusRow>
            ) : loading ? (
              <div className="divide-y divide-stone-100" aria-hidden="true">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="py-3 px-2 flex items-center gap-3.5">
                    <Skeleton className="w-14 h-14 shrink-0" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-4 w-3/5 rounded-md" />
                      <Skeleton className="h-3 w-2/5 rounded-md" />
                    </div>
                    <Skeleton className="w-11 h-11 shrink-0" />
                  </div>
                ))}
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="py-8 flex flex-col items-center text-center animate-enter">
                <NoResultsIllustration size="sm" />
                <p className="font-serif text-lg text-stone-800 mt-3">
                  {q ? t("search.noneForQ", { q: debounced.trim() }) : t("search.noneYet")}
                </p>
                {categoryChips.length > 0 && (
                  <>
                    <p className="text-xs text-stone-500 mt-1">Try browsing a category instead</p>
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      {categoryChips.map((c) => (
                        <Link
                          key={c.slug}
                          href={`/category/${c.slug}`}
                          onClick={onClose}
                          className="min-h-[44px] inline-flex items-center px-4 rounded-full border border-stone-200 bg-white text-xs font-semibold text-stone-700 hover:border-[#0284C7] hover:text-[#0284C7] transition-colors duration-fast"
                        >
                          {c.name}
                        </Link>
                      ))}
                    </div>
                  </>
                )}
              </div>
            ) : (
              <ul className="divide-y divide-stone-100 max-h-96 overflow-y-auto pr-1">
                {filteredProducts.map((product, i) => (
                  <m.li
                    key={product.id}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{
                      opacity: 1,
                      y: 0,
                      transition: { duration: DURATION.fast, ease: EASE.entrance, delay: staggerDelay(i) },
                    }}
                    className="py-3 flex items-center justify-between gap-4 group hover:bg-sage-50/50 px-2 rounded-xl transition-colors duration-fast"
                  >
                    <Link
                      href={`/product/${product.slug}`}
                      onClick={onClose}
                      className="flex items-center gap-3.5 flex-1 min-w-0"
                    >
                      <div className="relative w-14 h-14 rounded-xl overflow-hidden bg-cream-100 shrink-0 border border-stone-100">
                        <Image
                          src={product.image}
                          alt=""
                          fill
                          className="object-cover transition-transform duration-base ease-standard [@media(hover:hover)]:group-hover:scale-[1.04]"
                          sizes="56px"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="font-serif font-semibold text-stone-900 group-hover:text-forest-800 transition-colors duration-fast truncate">
                          {localizedName(product, locale)}
                        </h3>
                        <div className="flex items-center gap-2 text-xs text-stone-500 mt-0.5">
                          <span>{product.category}</span>
                          {product.weight && (
                            <>
                              <span aria-hidden="true">•</span>
                              <span>{product.weight}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </Link>

                    <div className="flex items-center gap-3">
                      <span className="font-bold text-forest-900 text-sm">₹{product.price}</span>
                      <button
                        type="button"
                        onClick={(e) => addToCart(product, 1, undefined, e)}
                        className="w-11 h-11 flex items-center justify-center rounded-xl bg-forest-800 hover:bg-forest-900 text-white transition-colors duration-fast active:scale-[0.94]"
                        aria-label={t("card.addAria", { name: localizedName(product, locale) })}
                      >
                        <ShoppingCart className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </m.li>
                ))}
              </ul>
            )}
          </div>

          {/* Footer note */}
          <div className="px-6 py-4 bg-cream-50 border-t border-stone-100 flex items-center justify-between gap-3 text-xs text-stone-500">
            <span className="hidden sm:inline">Press Esc or click outside to close</span>
            <Link
              href="/shop"
              onClick={onClose}
              className="min-h-[44px] text-forest-800 font-semibold hover:underline flex items-center gap-1 ml-auto"
            >
              Browse entire collection <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        </m.div>
      </div>
    </div>
  );
}
