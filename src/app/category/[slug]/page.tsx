import React from "react";
import { getCategoriesFromDb, getCategoryBySlugFromDb, getProductsFromDb } from "@/lib/catalog-cache";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { getLocale } from "@/lib/i18n/server";
import { localizedName, localizedDescription } from "@/lib/i18n/content";
import { Header } from "@/components/home/Header";
import { AnnouncementBar } from "@/components/home/AnnouncementBar";
import { Footer } from "@/components/home/Footer";
import { ProductCard } from "@/components/shop/ProductCard";
import { CategoryVisual } from "@/components/common/CategoryVisual";
import { isAtelierImage } from "@/lib/category-image";
import { SITE_CONFIG, pageTitle } from "@/lib/site-config";
import { getT } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

interface CategoryPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: CategoryPageProps): Promise<Metadata> {
  const { slug } = await params;
  const category = await getCategoryBySlugFromDb(slug);

  // notFound() here (metadata is resolved before streaming starts) gives a real 404 status
  if (!category || category.status === "Unpublished") notFound();

  return {
    title: pageTitle(category.seoTitle || category.name),
    description: category.seoDescription || category.description,
    alternates: {
      canonical: `${SITE_CONFIG.url}/category/${category.slug}`,
    },
      openGraph: {
      title: category.seoTitle || `${category.name} | ${SITE_CONFIG.name}`,
      description: category.seoDescription || category.description,
      images: !isAtelierImage(category.bannerImage || category.image)
        ? [category.bannerImage || category.image]
        : ["/images/buddy/hero-desktop.png"],
    },
  };
}

export default async function CategoryPage({ params }: CategoryPageProps) {
  const { slug } = await params;
  const locale = await getLocale();
  const t = await getT();
  const [category, allCategories, allProducts] = await Promise.all([
    getCategoryBySlugFromDb(slug),
    getCategoriesFromDb("published"),
    getProductsFromDb("published"),
  ]);

  if (!category || category.status === "Unpublished") {
    notFound();
  }

  const clean = decodeURIComponent(slug).toLowerCase().trim();
  const childCategories = allCategories.filter((c) => c.parentId === category.id);
  const childSlugs = childCategories.map((c) => c.slug.toLowerCase());

  const products = allProducts.filter((p) => {
    const slugMatch = p.categorySlug?.toLowerCase().trim() === clean;
    const childMatch = childSlugs.includes((p.categorySlug || "").toLowerCase().trim());
    const nameMatch =
      category.name &&
      p.category?.toLowerCase().trim() === category.name.toLowerCase().trim();
    const collectionMatch =
      Array.isArray(p.collectionTags) &&
      p.collectionTags.some((tag) => tag.toLowerCase().trim() === clean);
    return slugMatch || childMatch || nameMatch || collectionMatch;
  });

  const parentCategory = category.parentId
    ? allCategories.find((c) => c.id === category.parentId)
    : null;

  return (
    <div className="min-h-screen flex flex-col bg-[#F4FAFF]">
      <AnnouncementBar />
      <Header />

      <main className="flex-1 py-10 sm:py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <nav aria-label={t("cat.breadcrumb")} className="text-xs text-[#66584E] mb-6 flex items-center gap-2 flex-wrap">
            <Link href="/" className="hover:text-[#0284C7] transition-colors">{t("cat.home")}</Link>
            <span>/</span>
            <Link href="/category" className="hover:text-[#0284C7] transition-colors">{t("cat.categories")}</Link>
            {parentCategory && (
              <>
                <span>/</span>
                <Link href={`/category/${parentCategory.slug}`} className="hover:text-[#0284C7] transition-colors">
                  {localizedName(parentCategory, locale)}
                </Link>
              </>
            )}
            <span>/</span>
            <span className="text-[#0F2942] font-semibold">{localizedName(category, locale)}</span>
          </nav>

          {/* Category Banner */}
          <div className="bg-white rounded-3xl p-6 sm:p-10 border border-[#CFE7FA] shadow-card mb-10 flex flex-col md:flex-row items-center gap-8 justify-between">
            <div className="max-w-xl">
              <span className="text-xs font-bold uppercase tracking-wider text-[#86660F] bg-[#F0F9FF] border border-[#38BDF8]/35 px-3 py-1 rounded-full">
                {parentCategory ? t("cat.collectionOf", { name: localizedName(parentCategory, locale) }) : t("cat.category")}
              </span>
              <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#0F2942] tracking-tight mt-3 mb-2">
                {localizedName(category, locale)}
              </h1>
              <p className="text-sm sm:text-base text-[#66584E] leading-relaxed">
                {localizedDescription(category, locale)}
              </p>

            </div>

            <div className="relative w-44 aspect-[4/3] sm:w-52 rounded-2xl overflow-hidden shrink-0 shadow-md border border-[#CFE7FA]">
              <CategoryVisual
                src={category.bannerImage || category.image}
                alt={localizedName(category, locale)}
                slug={category.slug}
                priority
                sizes="208px"
              />
            </div>
          </div>

          {childCategories.length > 0 && (
            <section aria-label={t("cat.subAria", { name: localizedName(category, locale) })} className="mb-10">
              <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#0F2942] mb-4">{t("cat.subs")}</h2>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-5">
                {childCategories.map((sub) => (
                  <Link
                    key={sub.id}
                    href={`/category/${sub.slug}`}
                    className="group rounded-2xl overflow-hidden bg-white border border-[#CFE7FA] hover:border-[#38BDF8] shadow-sm hover:shadow-md block"
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#E8F4FD]">
                      <CategoryVisual src={sub.image} alt={localizedName(sub, locale)} slug={sub.slug} sizes="(max-width: 640px) 50vw, 25vw" />
                    </div>
                    <div className="px-3 py-2.5 sm:px-4 sm:py-3 bg-[#0F2942] group-hover:bg-[#0284C7] transition-colors">
                      <p className="text-white text-xs sm:text-xs font-bold leading-tight">{localizedName(sub, locale)}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <div className="mb-6 flex items-center justify-between">
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#0F2942]">
              {t("cat.productsN", { n: products.length })}
            </h2>
          </div>

          {products.length === 0 ? (
            <div className="bg-white rounded-2xl p-12 text-center text-[#66584E] border border-[#CFE7FA]">
              <p className="font-serif text-lg text-[#0F2942]">
                {t("cat.soon", { name: localizedName(category, locale) })}
              </p>
              <p className="text-xs text-[#66584E] mt-1">
                {t("cat.soonText")}
              </p>
              <Link
                href="/shop"
                className="inline-block mt-4 px-6 py-2.5 rounded-full bg-[#0284C7] text-white text-xs font-semibold"
              >
                {t("cat.explore")}
              </Link>
            </div>
          ) : (
            <div data-reveal-stagger className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
              {products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
