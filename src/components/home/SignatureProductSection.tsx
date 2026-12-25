"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Sparkles,
  ShoppingCart,
  ShieldCheck,
  Truck,
  Leaf,
  Droplet,
  FlaskConical,
  Flame,
  Heart,
  Award,
} from "lucide-react";
import type { SpotlightProductData } from "@/lib/spotlight-store";
import { useCart } from "@/context/CartContext";
import { m } from "motion/react";
import { DURATION, EASE, staggerDelay } from "@/lib/motion";
import { useT } from "@/lib/i18n/client";

interface SignatureProductSectionProps {
  initialData?: SpotlightProductData;
}

export const SignatureProductSection: React.FC<SignatureProductSectionProps> = ({
  initialData,
}) => {
  const t = useT();
  const data = initialData;
  const { addToCart, openCart } = useCart();

  const [selectedIndex, setSelectedIndex] = useState<number>(() => {
    if (!data?.variants || data.variants.length === 0) return 0;
    const popularIdx = data.variants.findIndex((v) => v.isPopular);
    return popularIdx > -1 ? popularIdx : 0;
  });

  const [quantity, setQuantity] = useState<number>(1);
  const [isAdding, setIsAdding] = useState<boolean>(false);

  if (!data || !data.enabled) return null;

  // The spotlight sells a real catalogue product: id, prices and stock come from that product (resolved on the
  // server). Without an available linked product there is no price and no Add to Cart, only "View in shop".
  const product = data.linkedProduct || null;
  const variants = product ? data.variants || [] : [];
  const selectedVariant = variants[selectedIndex] || variants[0] || null;
  const stock = typeof product?.stock === "number" ? product.stock : undefined;
  const outOfStock = Boolean(product) && (product?.inStock === false || (stock !== undefined && stock <= 0));
  const canPurchase = Boolean(product && selectedVariant && Number(selectedVariant.price) > 0 && !outOfStock);
  const maxQty = stock !== undefined ? Math.max(1, stock) : 50;
  const shopHref = product ? `/product/${encodeURIComponent(product.slug)}` : "/shop";

  const handleAddToCart = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!product || !selectedVariant) return;
    setIsAdding(true);
    // The real product (real id); the cart and checkout re-price it on the server
    addToCart(product, Math.min(quantity, maxQty), selectedVariant.size, e);

    setTimeout(() => {
      setIsAdding(false);
      openCart();
    }, 350);
  };

  const renderIcon = (iconName?: string) => {
    switch (iconName?.toLowerCase()) {
      case "drop":
      case "droplet":
        return <Droplet className="w-3.5 h-3.5" />;
      case "flask":
        return <FlaskConical className="w-3.5 h-3.5" />;
      case "flame":
        return <Flame className="w-3.5 h-3.5" />;
      case "heart":
        return <Heart className="w-3.5 h-3.5" />;
      case "award":
        return <Award className="w-3.5 h-3.5" />;
      case "sparkles":
        return <Sparkles className="w-3.5 h-3.5" />;
      case "leaf":
      default:
        return <Leaf className="w-3.5 h-3.5" />;
    }
  };

  return (
    <section className="w-full bg-[#F4FAFF] py-10 sm:py-14 border-b border-[#CFE7FA]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="relative bg-[#E8F4FD] border border-[#E2D5BE] rounded-2xl sm:rounded-3xl p-5 sm:p-8 lg:p-10 shadow-card overflow-hidden">
          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-center">
            {/* Left Copy */}
            <div className="lg:col-span-4 flex flex-col justify-center text-left">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E0F2FE] text-[#0284C7] text-xs font-bold tracking-widest uppercase mb-3 border border-[#0284C7]/20 self-start">
                <Sparkles className="w-3 h-3 text-[#0284C7]" />
                <span>{data.badge || "SIGNATURE PRODUCT"}</span>
              </div>

              <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#0F2942] tracking-tight leading-[1.15] mb-3">
                {data.title}
              </h2>

              <p className="text-[#66584E] text-sm sm:text-base leading-relaxed mb-5">
                {data.description}
              </p>

              <div className="flex flex-wrap items-center gap-2">
                {data.features?.map((feat, idx) => (
                  <div
                    key={idx}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-[#CFE7FA] text-[#0F2942] text-xs font-semibold shadow-2xs"
                  >
                    {/* One-shot "tick in" of the icon only; the label text is always visible. */}
                    <m.div
                      aria-hidden="true"
                      className="w-5 h-5 rounded-full bg-[#F0F9FF] text-[#86660F] flex items-center justify-center shrink-0"
                      initial={{ opacity: 0, scale: 0.6 }}
                      whileInView={{ opacity: 1, scale: 1 }}
                      viewport={{ once: true, amount: 0.8 }}
                      transition={{ duration: DURATION.base, ease: EASE.entrance, delay: 0.1 + staggerDelay(idx) * 2 }}
                    >
                      {renderIcon(feat.icon)}
                    </m.div>
                    <span>{feat.title}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Center Image: the crimson & gold border fades in once when the section scrolls into view */}
            <div className="lg:col-span-4 flex items-center justify-center py-2 px-1">
              <div className="relative w-full max-w-[380px] aspect-[4/3] rounded-3xl p-[3px] overflow-hidden shadow-card-hover group">
                <m.div
                  aria-hidden="true"
                  className="absolute inset-0 rounded-3xl bg-gradient-to-br from-[#0284C7] via-[#38BDF8] to-[#F4FAFF] pointer-events-none"
                  initial={{ opacity: 0 }}
                  whileInView={{ opacity: 1 }}
                  viewport={{ once: true, amount: 0.5 }}
                  transition={{ duration: DURATION.slow, ease: EASE.entrance }}
                />

                <div className="relative w-full h-full rounded-[21px] bg-[#F4FAFF] border border-[#CFE7FA] overflow-hidden">
                  <Image
                    src={data.image}
                    alt={data.title}
                    fill
                    className="object-cover object-center transition-transform duration-slow ease-standard [@media(hover:hover)]:group-hover:scale-105"
                    sizes="(min-width: 420px) 380px, 100vw"
                  />
                </div>
              </div>
            </div>

            {/* Right Purchase Card */}
            <div className="lg:col-span-4">
              <div className="bg-white rounded-2xl sm:rounded-3xl p-5 sm:p-7 shadow-card border border-[#CFE7FA]">
                {variants.length > 0 && (
                  <p className="block text-xs font-bold text-[#66584E] uppercase tracking-wider mb-3">
                    {variants.length > 1 ? t("c.chooseOption") : t("c.availableOption")}
                  </p>
                )}

                <div className="grid grid-cols-1 gap-2 mb-4">
                  {variants.map((v, i) => {
                    const isSelected = selectedIndex === i;
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setSelectedIndex(i)}
                        aria-pressed={isSelected}
                        className={`flex items-center justify-between py-3 px-4 rounded-xl border text-left transition-colors duration-fast cursor-pointer ${
                          isSelected
                            ? "border-2 border-[#0284C7] bg-[#E0F2FE] text-[#0F2942] font-semibold"
                            : "border-[#CFE7FA] bg-[#F4FAFF] text-[#66584E]"
                        }`}
                      >
                        <span className="text-xs font-bold">{v.size}</span>
                        <div className="flex items-baseline gap-2">
                          <span className="font-sans tabular-nums text-lg font-bold text-[#0284C7]">
                            ₹{v.price}
                          </span>
                          {v.mrp && v.mrp > v.price && (
                            <span className="text-xs text-[#66584E] line-through">₹{v.mrp}</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {outOfStock && (
                  <p role="status" className="mb-2 text-sm font-semibold text-[#0284C7]">
                    {t("c.outOfStockNow")}
                  </p>
                )}
                {!canPurchase ? (
                  <Link
                    href={shopHref}
                    className="mb-4 flex h-12 w-full items-center justify-center rounded-xl bg-[#0F2942] px-4 text-sm font-semibold text-white transition-colors duration-fast hover:bg-black"
                  >
                    {t("c.viewInShop")}
                  </Link>
                ) : (
                <div className="flex items-center gap-3 mb-4">
                  <div className="flex items-center justify-between border border-[#CFE7FA] rounded-xl bg-[#F4FAFF] px-0.5 h-12 w-[128px] shrink-0">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      className="w-11 h-11 flex items-center justify-center text-[#66584E] hover:text-[#0284C7] rounded-lg text-lg font-bold cursor-pointer transition-colors duration-fast"
                      aria-label={t("c.decQty")}
                    >
                      &minus;
                    </button>
                    <span aria-live="polite" className="font-bold text-[#0F2942] text-sm">{quantity}</span>
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                      disabled={quantity >= maxQty}
                      className="w-11 h-11 flex items-center justify-center text-[#66584E] hover:text-[#0284C7] rounded-lg text-lg font-bold cursor-pointer transition-colors duration-fast"
                      aria-label={t("c.incQty")}
                    >
                      +
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleAddToCart}
                    disabled={isAdding}
                    className="flex-1 h-12 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] active:scale-[0.98] text-white font-semibold text-sm flex items-center justify-center gap-2 px-4 shadow-md transition-[transform,background-color] duration-fast ease-standard cursor-pointer"
                  >
                    <ShoppingCart className="w-4 h-4 shrink-0" />
                    <span>{isAdding ? t("c.adding") : t("c.addToCart")}</span>
                  </button>
                </div>
                )}

                <div className="flex items-center justify-between pt-3.5 border-t border-[#E8F4FD] text-xs text-[#66584E]">
                  <div className="flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#0F766E]" />
                    <span>{data.trustBadges?.securePackagingText || "Careful Packaging"}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 text-[#86660F]" />
                    <span>{data.trustBadges?.freshDeliveryText || "Pan-India Dispatch"}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
