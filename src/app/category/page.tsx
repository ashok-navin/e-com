import React from "react";
import { getCategoriesFromDb, getEverydayNeedsFromDb, getHideEmptyCategories, getProductsFromDb, getSiteImagesFromDb } from "@/lib/catalog-cache";
import type { Metadata } from "next";
import { AnnouncementBar } from "@/components/home/AnnouncementBar";
import { Header } from "@/components/home/Header";
import { Footer } from "@/components/home/Footer";
import { CategoriesClient } from "./CategoriesClient";
import { countProductsByCategory } from "@/lib/category-tree";
import { filterCategoriesWithProducts, filterTilesWithProducts } from "@/lib/category-visibility";
import { pageMetadata } from "@/lib/i18n/page-meta";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata({ title: "meta.cat.title", description: "meta.cat.desc", path: "/category", ogTitle: "meta.cat.ogTitle", ogDescription: "meta.cat.ogDesc" });
}

export default async function CategoriesPage() {
  const allPublishedCategories = await getCategoriesFromDb("published");
  const rawEverydayNeeds = await getEverydayNeedsFromDb();
  const siteImages = await getSiteImagesFromDb();
  const allProducts = await getProductsFromDb("published");
  const hideEmpty = await getHideEmptyCategories();
  const publishedCategories = filterCategoriesWithProducts(allPublishedCategories, allProducts, hideEmpty);
  const everydayNeeds = {
    ...rawEverydayNeeds,
    items: filterTilesWithProducts(rawEverydayNeeds.items, allPublishedCategories, allProducts, hideEmpty),
  };
  const productCounts = countProductsByCategory(publishedCategories, allProducts);

  return (
    <div className="min-h-screen flex flex-col bg-[#faf8f3]">
      <AnnouncementBar />
      <Header />
      <main className="flex-1">
        <CategoriesClient
          initialCategories={publishedCategories}
          initialEverydayNeeds={everydayNeeds}
          siteImages={siteImages}
          productCounts={productCounts}
        />
      </main>
      <Footer />
    </div>
  );
}
