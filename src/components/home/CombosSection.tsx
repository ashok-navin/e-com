"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Sparkles, ShoppingBag, ArrowRight, Tag } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { ComboItem } from "@/lib/combos-store";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Feedback";
import { useAddToCartFeedback } from "@/components/shop/ProductCard";

/** Combo add-to-cart: the confirmation toast comes from addToCart; the button flashes "Added" only when the cart line grew. */
function ComboAddButton({ combo, onAdd }: { combo: ComboItem; onAdd: (combo: ComboItem, e: React.MouseEvent) => void }) {
  const { state, markAttempt } = useAddToCartFeedback(combo.id);
  const reasonId = React.useId();
  if (!combo.inStock) {
    return (
      <div>
        <Button
          variant="secondary"
          size="md"
          fullWidth
          aria-disabled="true"
          aria-describedby={reasonId}
          onClick={(e) => e.preventDefault()}
          className="!rounded-xl !text-xs opacity-60 cursor-not-allowed active:!scale-100"
        >
          Add Combo to Cart
        </Button>
        <p id={reasonId} className="mt-1 text-xs font-semibold text-stone-500 text-center">
          Out of stock
        </p>
      </div>
    );
  }
  return (
    <Button
      variant="primary"
      size="md"
      fullWidth
      state={state}
      successLabel="Added"
      icon={<ShoppingBag className="w-4 h-4" aria-hidden="true" />}
      onClick={(e) => {
        markAttempt();
        onAdd(combo, e);
      }}
      className="!rounded-xl !text-xs"
    >
      Add Combo to Cart
    </Button>
  );
}

export function CombosSection() {
  const [combos, setCombos] = useState<ComboItem[]>([]);
  const [loading, setLoading] = useState(true);
  const { addToCart } = useCart();

  useEffect(() => {
    async function loadCombos() {
      try {
        const res = await fetch("/api/combos?active=true");
        const data = await res.json();
        if (data.success && Array.isArray(data.combos)) {
          // Show published combos on homepage
          const list = data.combos.filter(
            (c: ComboItem) => c.status === "Published" || c.status === "active"
          );
          setCombos(list.slice(0, 4));
        }
      } catch (err) {
        console.error("Failed to load home combos:", err);
      } finally {
        setLoading(false);
      }
    }
    loadCombos();
  }, []);

  const handleAddComboToCart = (combo: ComboItem, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    // Map combo to standard cart Product shape
    const cartProduct: any = {
      id: combo.id,
      slug: combo.slug,
      name: combo.title,
      weight: "Value Combo",
      price: combo.price,
      original_price: combo.mrp,
      mrp: combo.mrp,
      image: combo.image,
      category_name: "Combos",
      category_slug: "combos",
      rating: 0,
      review_count: 0,
      description: combo.description,
      in_stock: (combo.stock !== undefined ? combo.stock > 0 : combo.inStock) && combo.inStock !== false,
      stock: combo.stock,
      badge: combo.badge || "Special Combo",
      status: "Published",
      variants: [],
    };

    // addToCart shows the confirmation toast (qty, View cart, Undo) and runs fly-to-cart
    addToCart(cartProduct, 1, undefined, e);
  };

  if (!loading && combos.length === 0) return null;

  return (
    <section className="py-14 sm:py-20 px-4 sm:px-6 lg:px-8 bg-gradient-to-b from-white via-[#f7faf6] to-white border-y border-[#ecefe9] relative overflow-hidden">
      {/* Background ambient lighting */}
      <div className="absolute top-0 right-1/4 w-96 h-96 bg-brand-primaryLight/30 rounded-full blur-3xl pointer-events-none -z-0" />
      <div className="absolute bottom-0 left-1/4 w-96 h-96 bg-amber-100/25 rounded-full blur-3xl pointer-events-none -z-0" />

      <div className="max-w-7xl mx-auto relative z-10 space-y-10">
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-brand-primaryLight border border-brand-primary/20 text-[#0284C7] text-xs font-accent uppercase shadow-2xs">
              <Sparkles className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
              <span>Special Offers &amp; Value Bundles</span>
            </div>
            <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#0F2942] tracking-tight">
              Combos
            </h2>
            <p className="text-stone-600 text-xs sm:text-sm md:text-base leading-relaxed">
              Product bundles from Dr Beppy&apos;s.
            </p>
          </div>

          <Link
            href="/shop"
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-[#0284C7] hover:text-[#0f4e0f] group shrink-0"
          >
            <span>View All Products</span>
            <ArrowRight className="w-4 h-4 transition-transform duration-fast ease-standard [@media(hover:hover)]:group-hover:translate-x-1" aria-hidden="true" />
          </Link>
        </div>

        {/* Combos Cards Grid */}
        <div data-reveal-stagger className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {loading
            ? Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="bg-white rounded-3xl p-4 border border-stone-200/80 shadow-xs space-y-4"
                  aria-hidden="true"
                >
                  <Skeleton className="aspect-[4/3] rounded-2xl" />
                  <Skeleton className="h-4 rounded-md w-3/4" />
                  <Skeleton className="h-3 rounded-md w-1/2" />
                  <Skeleton className="h-11 rounded-xl" />
                </div>
              ))
            : combos.map((combo) => {
                const savings = combo.mrp > combo.price ? combo.mrp - combo.price : 0;

                return (
                  <div
                    key={combo.id}
                    className="group bg-white rounded-3xl border border-stone-200/80 shadow-xs flex flex-col justify-between overflow-hidden transition-[transform,box-shadow,border-color] duration-fast ease-standard [@media(hover:hover)]:hover:-translate-y-1 [@media(hover:hover)]:hover:shadow-card-hover [@media(hover:hover)]:hover:border-[#0284C7]/40"
                  >
                    {/* Image Header with Badges */}
                    <Link href={`/product/${combo.slug}`} className="block relative aspect-[4/3] bg-stone-100 overflow-hidden cursor-pointer" tabIndex={-1} aria-hidden="true">
                      <Image
                        src={combo.image || "/images/buddy/prod-bouquet.png"}
                        alt={combo.title}
                        fill
                        className="object-cover transition-transform duration-base ease-standard [@media(hover:hover)]:group-hover:scale-[1.04]"
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                      />

                      {/* Promo Badge */}
                      {combo.badge && (
                        <div className="absolute top-3 left-3 bg-[#0284C7] text-white text-xs font-bold px-2.5 py-1 rounded-full shadow-md flex items-center gap-1">
                          <Tag className="w-3 h-3" aria-hidden="true" />
                          <span>{combo.badge}</span>
                        </div>
                      )}

                      {/* Savings Pill */}
                      {savings > 0 && (
                        <div className="absolute bottom-3 right-3 bg-amber-500/95 backdrop-blur-xs text-white text-xs font-extrabold px-2.5 py-0.5 rounded-full shadow-xs">
                          Save ₹{savings}
                        </div>
                      )}
                    </Link>

                    {/* Card Body */}
                    <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                      <div className="space-y-3">
                        <Link href={`/product/${combo.slug}`} className="block group/title">
                          <h3 className="font-serif text-base sm:text-lg font-bold text-[#0F2942] group-hover/title:text-[#0284C7] transition-colors line-clamp-2 leading-snug">
                            {combo.title}
                          </h3>
                        </Link>

                        {/* Included Products Pill */}
                        {combo.includedItems && (
                          <div className="bg-[#faf8f3] p-2.5 rounded-2xl border border-stone-200/80">
                            <p className="text-xs font-accent uppercase text-[#0284C7] mb-1">
                              Included in Combo:
                            </p>
                            <p className="text-xs text-stone-700 leading-relaxed line-clamp-2 font-medium">
                              {combo.includedItems}
                            </p>
                          </div>
                        )}

                        <p className="text-xs text-stone-500 line-clamp-2 font-normal">
                          {combo.description}
                        </p>
                      </div>

                      {/* Price & Add to Cart Button */}
                      <div className="pt-3 border-t border-stone-100 space-y-3">
                        <div className="flex items-baseline justify-between">
                          <div className="flex items-baseline gap-2">
                            <span className="font-sans tabular-nums text-xl font-bold text-[#0284C7]">
                              ₹{combo.price}
                            </span>
                            {combo.mrp > combo.price && (
                              <span className="text-xs text-[#736C66] line-through">
                                ₹{combo.mrp}
                              </span>
                            )}
                          </div>
                          {savings > 0 && (
                            <span className="text-xs font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                              {Math.round(((combo.mrp - combo.price) / combo.mrp) * 100)}% OFF
                            </span>
                          )}
                        </div>

                        <ComboAddButton combo={combo} onAdd={handleAddComboToCart} />
                      </div>
                    </div>
                  </div>
                );
              })}
        </div>
      </div>
    </section>
  );
}
