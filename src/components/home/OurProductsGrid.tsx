"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Heart, ShoppingBag, ShoppingCart } from "lucide-react";
import { Product } from "@/types";
import { useCart } from "@/context/CartContext";
import { useWishlist } from "@/hooks/useWishlist";
import { useLocale } from "@/lib/i18n/client";
import { localizedName } from "@/lib/i18n/content";
import { flyToCart } from "@/lib/fly-to-cart";

export const OurProductsGrid: React.FC<{ products: Product[] }> = ({ products }) => {
  const { addToCart } = useCart();
  const { toggle: toggleWishlist, has: isWishlisted } = useWishlist();
  const locale = useLocale();

  if (products.length === 0) return null;

  return (
    <section className="py-10 sm:py-14 bg-[#F4FAFF] relative overflow-hidden border-b border-[#CFE7FA]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        {/* Header Row */}
        <div className="flex items-center justify-between gap-4 mb-5 sm:mb-7">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-[#063954]/10 text-[#063954] flex items-center justify-center shrink-0">
              <ShoppingBag className="w-5 h-5" />
            </span>
            <h2 className="font-sans text-xl sm:text-2xl font-bold text-[#0F2942] tracking-tight">
              Our Products
            </h2>
          </div>

          <Link
            href="/shop"
            className="group inline-flex items-center gap-1.5 text-sm sm:text-base font-semibold text-[#0F2942] hover:text-[#0284C7] transition-colors shrink-0"
          >
            <span>View All</span>
            <ArrowRight className="w-4 h-4 transition-transform duration-fast ease-standard [@media(hover:hover)]:group-hover:translate-x-1" />
          </Link>
        </div>

        {/* Product Cards Grid (4 columns on desktop, 2 columns on mobile) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
          {products.slice(0, 4).map((product) => {
            const title = localizedName(product, locale);
            const saved = isWishlisted(product.id);
            const inStock = product.inStock !== false && (product.stock === undefined || product.stock > 0);
            const imgSrc = product.image || product.images?.[0] || "/images/buddy/prod-bouquet.png";

            return (
              <div
                key={product.id}
                className="group flex flex-col bg-white rounded-2xl border border-[#DCEBF7] shadow-[0_4px_18px_rgba(15,41,66,0.06)] hover:shadow-[0_12px_28px_rgba(2,132,199,0.14)] hover:border-[#38BDF8] transition-all duration-200 overflow-hidden"
              >
                {/* Image + Wishlist Heart */}
                <div className="relative aspect-[4/3] w-full bg-[#E8F4FD] overflow-hidden">
                  <Link href={`/product/${product.slug}`} className="block w-full h-full">
                    <Image
                      src={imgSrc}
                      alt={title}
                      fill
                      sizes="(min-width: 1024px) 380px, (min-width: 640px) 32vw, 48vw"
                      className="object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </Link>

                  <button
                    type="button"
                    onClick={() => toggleWishlist(product.id)}
                    aria-label={saved ? `Remove ${title} from wishlist` : `Save ${title} to wishlist`}
                    className={`absolute top-2.5 right-2.5 w-9 h-9 rounded-full flex items-center justify-center shadow-sm transition-colors cursor-pointer ${
                      saved
                        ? "bg-[#0284C7] text-white"
                        : "bg-white/95 text-[#0F2942] hover:text-[#0284C7]"
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${saved ? "fill-current" : ""}`} />
                  </button>
                </div>

                {/* Title & Price + Cart Button */}
                <div className="p-3 sm:p-4 flex flex-col justify-between flex-1 gap-2">
                  <Link
                    href={`/product/${product.slug}`}
                    className="font-sans text-sm sm:text-base font-semibold text-[#0F2942] hover:text-[#0284C7] transition-colors truncate"
                  >
                    {title}
                  </Link>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="font-sans text-lg sm:text-xl font-bold text-[#0F2942] tabular-nums">
                      ₹{Number(product.price).toLocaleString("en-IN")}
                    </span>

                    <button
                      type="button"
                      disabled={!inStock}
                      onClick={(e) => {
                        if (!inStock) return;
                        flyToCart(e.currentTarget, imgSrc);
                        addToCart(product, 1);
                      }}
                      aria-label={inStock ? `Add ${title} to cart` : `${title} is out of stock`}
                      className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#063954] hover:bg-[#0284C7] disabled:bg-slate-300 text-white flex items-center justify-center shadow-sm transition-colors cursor-pointer shrink-0"
                    >
                      <ShoppingCart className="w-4 h-4 sm:w-5 sm:h-5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
