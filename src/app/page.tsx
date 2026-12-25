import React from "react";
import type { Metadata } from "next";
import { SITE_CONFIG } from "@/lib/site-config";
import { getActiveHeroSlides, getActiveHighlights, getApprovedReviewsFromDb, getCategoriesFromDb, getHideEmptyCategories, getProductsFromDb, getSiteImagesFromDb, getSpotlightProductFromDb } from "@/lib/catalog-cache";
import { isLive } from "@/lib/hero-slide-rules";
import { HeroSlider } from "@/components/home/HeroSlider";
import { AnnouncementBar } from "@/components/home/AnnouncementBar";
import { Header } from "@/components/home/Header";
import { HeroBanner } from "@/components/home/HeroBanner";
import { countProductsByCategory } from "@/lib/category-tree";
import { filterCategoriesWithProducts } from "@/lib/category-visibility";
import { ShopByCategory } from "@/components/home/ShopByCategory";
import { BrandPromise } from "@/components/home/BrandPromise";
import { FeaturedProducts } from "@/components/home/FeaturedProducts";
import { OurHighlights } from "@/components/home/OurHighlights";
import { Footer } from "@/components/home/Footer";
import { CommunityBanner } from "@/components/home/CommunityBanner";
import { SignatureProductSection } from "@/components/home/SignatureProductSection";
import { ReviewsSection } from "@/components/home/ReviewsSection";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { alternates: { canonical: SITE_CONFIG.url } };

export default async function HomePage() {
  const [allCategories, spotlightData, initialReviews, siteImages, heroSlides, publishedProducts, hideEmpty, activeHighlights] = await Promise.all([
    getCategoriesFromDb(),
    getSpotlightProductFromDb(),
    getApprovedReviewsFromDb(),
    getSiteImagesFromDb(),
    getActiveHeroSlides().catch(() => []),
    getProductsFromDb("published"),
    getHideEmptyCategories(),
    getActiveHighlights().catch(() => []),
  ]);
  // Schedules are applied here (not in the cache), so a slide starts and ends on time
  const liveSlides = heroSlides.filter((s) => isLive(s));

  const publishedCategories = filterCategoriesWithProducts(
    allCategories.filter((c) => c.status !== "Unpublished" && c.status !== "Archived"),
    publishedProducts,
    hideEmpty,
  );

  const productCounts = countProductsByCategory(publishedCategories, publishedProducts);

  return (
    <div className="min-h-screen flex flex-col bg-[#F4FAFF]">
      <AnnouncementBar />
      <Header />
      <main className="flex-1 flex flex-col">
      {liveSlides.length > 0 ? (
        <HeroSlider slides={liveSlides} />
      ) : (
        <HeroBanner
          desktopImage={siteImages.home_hero_desktop}
          mobileImage1={siteImages.home_hero_mobile_1}
          mobileImage2={siteImages.home_hero_mobile_2}
          mobileImage3={siteImages.home_hero_mobile_3}
        />
      )}
      <ShopByCategory initialCategories={publishedCategories} productCounts={productCounts} />
      <FeaturedProducts />
      <SignatureProductSection initialData={spotlightData} />
      <BrandPromise imageSrc={siteImages.home_brand_promise} />
      <OurHighlights initialVideos={activeHighlights} />
      <ReviewsSection initialReviews={initialReviews} />
      <CommunityBanner bgImage={siteImages.home_community_bg} />
      </main>
      <Footer />
    </div>
  );
}
