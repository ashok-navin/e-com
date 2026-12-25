import React from "react";
import { getApprovedAiImagesForProduct, getProductBySlugFromDb, getProductsFromDb } from "@/lib/catalog-cache";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { CheckCircle, Sparkles, Tag } from "lucide-react";
import { Header } from "@/components/home/Header";
import { AnnouncementBar } from "@/components/home/AnnouncementBar";
import { Footer } from "@/components/home/Footer";
import { ProductDetailClient } from "@/components/shop/ProductDetailClient";
import { ProductImageGallery } from "@/components/shop/ProductImageGallery";
import { ProductCard } from "@/components/shop/ProductCard";
import { GiftIdeaBadge } from "@/components/shop/GiftIdeaBadge";
import { SITE_CONFIG, pageTitle as pageTitleFor } from "@/lib/site-config";
import { Product } from "@/types";
import { safeJsonLd } from "@/lib/safe-json-ld";
import { getT, getLocale } from "@/lib/i18n/server";
import { localizedName, localizedDescription } from "@/lib/i18n/content";

export const dynamic = "force-dynamic";

interface ProductPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlugFromDb(slug);

  // notFound() here (metadata is resolved before streaming starts) gives a real 404 status
  if (!product || product.status === "Unpublished") notFound();

  const displayedName = product.displayName || product.name;
  const pageTitle = product.metaTitle || `${displayedName} – ₹${product.price}`;
  const pageDesc = product.metaDescription || product.description;

  return {
    title: pageTitleFor(pageTitle),
    description: pageDesc,
    alternates: {
      canonical: `${SITE_CONFIG.url}/product/${product.slug}`,
    },
    openGraph: {
      title: product.metaTitle || `${displayedName} | ${SITE_CONFIG.name}`,
      description: pageDesc,
      images: [product.image],
    },
  };
}

export default async function ProductPage({ params }: ProductPageProps) {
  const t = await getT();
  const locale = await getLocale();
  const { slug } = await params;
  const product = await getProductBySlugFromDb(slug);

  if (!product || product.status === "Unpublished") {
    notFound();
  }

  const englishName = product.displayName || product.name; // used for structured data and order lines
  const displayedName = localizedName(product, locale);
  const displayedDescription = localizedDescription(product, locale);
  const [published, approvedAiVisuals] = await Promise.all([
    getProductsFromDb("published"),
    getApprovedAiImagesForProduct(product.id),
  ]);

  const sameCat = published.filter(
    (p) => p.id !== product.id && p.categorySlug === product.categorySlug
  );
  const otherCats = published.filter(
    (p) => p.id !== product.id && p.categorySlug !== product.categorySlug
  );
  const relatedProducts: Product[] = [...sameCat, ...otherCats].slice(0, 4);

  const isOutOfStock =
    (product.stock !== undefined && product.stock <= 0) || product.inStock === false;
  const hasConfirmedMrp =
    product.mrp !== undefined && product.mrp > product.price;

  // Build gallery images preserving original photography first, plus approved AI images if not already included
  const baseImages =
    product.images && product.images.length > 0 ? product.images : [product.image];
  const approvedAiUrls = approvedAiVisuals
    .map((j) => j.generatedImageUrl)
    .filter((u): u is string => Boolean(u));
  const combinedImages = Array.from(new Set([...baseImages, ...approvedAiUrls]));

  const productJsonLd: Record<string, unknown> = {
    "@context": "https://schema.org/",
    "@type": "Product",
    name: englishName,
    image: [`${SITE_CONFIG.url}${product.image}`],
    description: product.description,
    sku: product.sku || product.id,
    brand: {
      "@type": "Brand",
      name: SITE_CONFIG.name,
    },
    offers: {
      "@type": "Offer",
      url: `${SITE_CONFIG.url}/product/${product.slug}`,
      priceCurrency: "INR",
      price: product.price,
      availability: isOutOfStock
        ? "https://schema.org/OutOfStock"
        : "https://schema.org/InStock",
      seller: {
        "@type": "Organization",
        name: SITE_CONFIG.name,
      },
    },
  };

  if (product.reviewCount > 0 && product.rating > 0) {
    productJsonLd.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: product.rating,
      reviewCount: product.reviewCount,
    };
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F4FAFF]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(productJsonLd) }}
      />
      <AnnouncementBar />
      <Header />

      <main className="flex-1 py-10 sm:py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Breadcrumbs */}
          <nav aria-label={t("pd.breadcrumb")} className="text-xs text-[#66584E] mb-6 flex items-center gap-2 flex-wrap">
            <Link href="/" className="hover:text-[#0284C7] transition-colors">{t("pd.home")}</Link>
            <span>/</span>
            <Link href={`/category/${product.categorySlug}`} className="hover:text-[#0284C7] transition-colors">
              {product.category}
            </Link>
            {product.collectionTags?.includes("daily-eco-essentials") && (
              <>
                <span>/</span>
                <Link href="/category/daily-eco-essentials" className="hover:text-[#0284C7] transition-colors">
                  {t("pd.dailyEco")}
                </Link>
              </>
            )}
            <span>/</span>
            <span className="text-[#0F2942] font-semibold">{displayedName}</span>
          </nav>

          {/* Main Product Split Card */}
          <div className="bg-white rounded-2xl sm:rounded-3xl p-5 sm:p-10 border border-[#CFE7FA] shadow-card mb-14 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
            <div className="lg:col-span-6 flex flex-col items-center justify-start">
              <ProductImageGallery
                images={combinedImages}
                productName={displayedName}
                isOutOfStock={isOutOfStock}
                organicCert={product.organicCert}
                badge={product.offerBadge || product.badge}
              />
            </div>

            <div className="lg:col-span-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 mb-3 flex-wrap">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#86660F] bg-[#F0F9FF] border border-[#38BDF8]/30 px-2.5 py-1 rounded-md">
                    {product.category}
                  </span>
                  {product.isGiftIdea && <GiftIdeaBadge />}
                  {product.collectionTags?.includes("daily-eco-essentials") && (
                    <span className="text-xs font-bold uppercase tracking-wider text-[#0F766E] bg-[#EFF6ED] border border-[#0F766E]/25 px-2.5 py-1 rounded-md">
                      {t("pd.dailyEco")}
                    </span>
                  )}
                </div>

                <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#0F2942] tracking-tight mb-2">
                  {displayedName}
                </h1>

                {englishName !== product.name && displayedName === englishName && (
                  <p className="text-xs text-[#66584E] mb-3">
                    {t("pd.edition")} <span className="font-semibold text-[#0F2942]">{product.name}</span>
                  </p>
                )}

                {product.offerLabel && (
                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E0F2FE] border border-[#0284C7]/25 text-[#0284C7] text-xs font-bold mb-4">
                    <Tag className="w-3.5 h-3.5" />
                    <span>{product.offerLabel}</span>
                  </div>
                )}

                <div className="flex items-baseline gap-3 mb-6 pb-6 border-b border-[#E8F4FD]">
                  <span className="font-serif text-3xl sm:text-4xl font-bold text-[#0F2942]">
                    ₹{product.price}
                  </span>
                  {hasConfirmedMrp && (
                    <span className="text-base text-[#66584E] line-through">
                      ₹{product.mrp}
                    </span>
                  )}
                  <span className="text-xs text-[#0F766E] bg-[#EFF6ED] font-semibold px-2.5 py-1 rounded-md">
                    {t("pd.taxes")}
                  </span>
                </div>

                <p className="text-sm sm:text-base text-[#66584E] leading-relaxed mb-6">
                  {displayedDescription}
                </p>

                {product.benefits && product.benefits.length > 0 && (
                  <div className="space-y-2 mb-6 bg-[#F4FAFF] p-4 rounded-2xl border border-[#CFE7FA]">
                    <h3 className="text-xs font-bold text-[#0F2942] uppercase tracking-wider">
                      {t("pd.highlights")}
                    </h3>
                    {product.benefits.map((b, i) => (
                      <div key={i} className="flex items-start gap-2 text-xs text-[#66584E]">
                        <CheckCircle className="w-3.5 h-3.5 text-[#0F766E] mt-0.5 shrink-0" />
                        <span>{b}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <ProductDetailClient product={{ ...product, name: englishName }} />
            </div>
          </div>

          {/* Integrated AI Studio Visuals Section (Shown only when admin has approved visuals) */}
          {approvedAiVisuals.length > 0 && (
            <section className="bg-white rounded-3xl p-6 sm:p-8 border border-[#CFE7FA] shadow-subtle mb-14">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
                <div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F0F9FF] border border-[#38BDF8]/35 text-[#86660F] text-xs font-bold uppercase tracking-wider mb-2">
                    <Sparkles className="w-3 h-3" />
                    <span>{t("pd.aiBadge")}</span>
                  </div>
                  <h2 className="font-serif text-2xl font-bold text-[#0F2942]">
                    {t("pd.aiTitle")}
                  </h2>
                  <p className="text-xs text-[#66584E] mt-1">
                    {t("pd.aiText")}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {approvedAiVisuals.map((visual) => (
                  <div
                    key={visual.id}
                    className="rounded-2xl border border-[#CFE7FA] overflow-hidden bg-[#F4FAFF]"
                  >
                    <div className="relative aspect-[4/3] w-full">
                      <Image
                        src={visual.generatedImageUrl!}
                        alt={t("pd.aiAlt", { name: displayedName })}
                        fill
                        className="object-cover"
                        sizes="(max-width: 768px) 100vw, 33vw"
                      />
                    </div>
                    <div className="px-4 py-2.5 border-t border-[#CFE7FA] flex items-center justify-between text-xs text-[#66584E]">
                      <span className="font-semibold text-[#0F2942]">
                        {visual.stylePreset || t("pd.aiDefaultStyle")}
                      </span>
                      <span>{t("pd.approved")}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Related Products */}
          {relatedProducts.length > 0 && (
            <div>
              <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-2">
                <div>
                  <h2 className="font-serif text-2xl font-bold text-[#0F2942]">
                    {t("pd.relatedTitle")}
                  </h2>
                  <p className="text-xs text-[#66584E] mt-1">
                    {t("pd.relatedText")}
                  </p>
                </div>
                <Link href="/shop" className="text-xs font-semibold text-[#0284C7] hover:underline shrink-0">
                  {t("pd.viewAll")}
                </Link>
              </div>
              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
                {relatedProducts.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
