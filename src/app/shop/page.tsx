import { getCategoriesFromDb, getCombosFromDb, getHideEmptyCategories, getProductsFromDb, getSiteImagesFromDb } from "@/lib/catalog-cache";
import React from "react";
import type { Metadata } from "next";
import { AnnouncementBar } from "@/components/home/AnnouncementBar";
import { filterCategoriesWithProducts } from "@/lib/category-visibility";
import { Header } from "@/components/home/Header";
import { Footer } from "@/components/home/Footer";
import { ShopClient } from "./ShopClient";
import { parsePriceRange } from "@/lib/price-bands";
import { pageMetadata } from "@/lib/i18n/page-meta";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata({ title: "meta.shop.title", description: "meta.shop.desc", path: "/shop", ogTitle: "meta.shop.ogTitle", ogDescription: "meta.shop.ogDesc" });
}

export default async function ShopPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; min?: string | string[]; max?: string | string[]; gift?: string | string[] }>;
}) {
  const { q, min, max, gift } = await searchParams;
  const initialPriceRange = parsePriceRange(min, max);
  const initialGiftOnly = (Array.isArray(gift) ? gift[0] : gift) === "1";
  const searchQuery = (Array.isArray(q) ? q[0] : q ?? "").slice(0, 100);
  // Only published products, categories, and combos should appear in the frontend Shop
  const storeProducts = await getProductsFromDb("published");
  const publishedCategories = filterCategoriesWithProducts(
    await getCategoriesFromDb("published"),
    storeProducts,
    await getHideEmptyCategories(),
  );
  const activeCombos = await getCombosFromDb(true);
  const siteImages = await getSiteImagesFromDb();

  const liveProducts = storeProducts;

  return (
    <div className="min-h-screen flex flex-col bg-[#faf8f3]">
      <AnnouncementBar />
      <Header />
      <main className="flex-1">
        <ShopClient
          initialProducts={liveProducts}
          initialCategories={publishedCategories}
          initialCombos={activeCombos}
          siteImages={siteImages}
          searchQuery={searchQuery}
          initialPriceRange={initialPriceRange}
          initialGiftOnly={initialGiftOnly}
        />
      </main>
      <Footer />
    </div>
  );
}
