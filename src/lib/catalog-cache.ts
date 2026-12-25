import { unstable_cache, revalidateTag } from "next/cache";
import * as products from "./products-store";
import * as categories from "./categories-store";
import * as combos from "./combos-store";
import * as spotlight from "./spotlight-store";
import * as reviews from "./reviews-store";
import * as siteImages from "./site-images-store";
import * as everydayNeeds from "./everyday-needs-store";
import * as blog from "./blog-store";
import * as pages from "./pages-store";
import * as aiStudio from "./ai-studio-store";
import * as heroSlides from "./hero-slides-store";
import * as highlights from "./highlights-store";
import { getStoreSettingsFromDb } from "./store-settings";

/**
 * Cached catalogue reads for public pages (Phase 6). Pages still render per request, but they no
 * longer hit the database for the same catalogue data on every visit.
 *
 * Freshness: every successful write to catalogue, content, inventory or order routes calls
 * invalidateCatalog(), so admin edits and stock changes show up on the next page view. The 5-minute
 * revalidate is only a backstop. Admin screens and APIs read the stores directly (never cached).
 */
export const CATALOG_TAG = "catalog";
const opts = { tags: [CATALOG_TAG], revalidate: 300 };

export const getProductsFromDb = unstable_cache((status?: string) => products.getProductsFromDb(status), ["products"], opts);
export const getProductBySlugFromDb = unstable_cache(
  (slug: string, o: { includeArchived?: boolean } = {}) => products.getProductBySlugFromDb(slug, o),
  ["product-by-slug"],
  opts
);
export const getCategoriesFromDb = unstable_cache((status?: string) => categories.getCategoriesFromDb(status), ["categories"], opts);
export const getCategoryBySlugFromDb = unstable_cache((slug: string) => categories.getCategoryBySlugFromDb(slug), ["category-by-slug"], opts);
export const getCombosFromDb = unstable_cache((onlyActive = false) => combos.getCombosFromDb(onlyActive), ["combos"], opts);
export const getSpotlightProductFromDb = unstable_cache(() => spotlight.getSpotlightProductFromDb(), ["spotlight"], opts);
export const getApprovedReviewsFromDb = unstable_cache(() => reviews.getApprovedReviewsFromDb(), ["approved-reviews"], opts);
export const getSiteImagesFromDb = unstable_cache(() => siteImages.getSiteImagesFromDb(), ["site-images"], opts);
export const getEverydayNeedsFromDb = unstable_cache(() => everydayNeeds.getEverydayNeedsFromDb(), ["everyday-needs"], opts);
export const getBlogPostsFromDb = unstable_cache((status?: string) => blog.getBlogPostsFromDb(status), ["blog-posts"], opts);
export const getBlogCategoriesFromDb = unstable_cache(() => blog.getBlogCategoriesFromDb(), ["blog-categories"], opts);
export const getBlogPostBySlugFromDb = unstable_cache((slug: string) => blog.getBlogPostBySlugFromDb(slug), ["blog-post-by-slug"], opts);
export const getStaticPageBySlugFromDb = unstable_cache((slug: string) => pages.getStaticPageBySlugFromDb(slug), ["static-page"], opts);
export const getApprovedAiImagesForProduct = unstable_cache(
  (productId: string) => aiStudio.getApprovedAiImagesForProduct(productId),
  ["approved-ai-images"],
  opts
);

export const getActiveHeroSlides = unstable_cache(() => heroSlides.getActiveHeroSlides(), ["hero-slides"], opts);
export const getActiveHighlights = unstable_cache(() => highlights.getActiveHighlights(), ["highlights"], opts);

/** "Hide categories with no products" store setting (default ON). */
export const getHideEmptyCategories = unstable_cache(
  async () => (await getStoreSettingsFromDb()).hideEmptyCategories !== false,
  ["hide-empty-categories"],
  opts
);

/** Drops all cached catalogue reads. Safe to call anywhere (outside a Next.js request it is a no-op). */
export function invalidateCatalog(): void {
  try {
    revalidateTag(CATALOG_TAG);
  } catch {
    // Not inside a Next.js request (tests, scripts): there is no cache to clear
  }
}
