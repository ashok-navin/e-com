import { MetadataRoute } from "next";
import { getProductsFromDb } from "@/lib/products-store";
import { getCategoriesFromDb } from "@/lib/categories-store";
import { getStoreSettingsFromDb } from "@/lib/store-settings";
import { filterCategoriesWithProducts } from "@/lib/category-visibility";
import { SITE_CONFIG } from "@/lib/site-config";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = SITE_CONFIG.url.replace(/\/$/, "");

  const staticRoutes = [
    "",
    "/shop",
    "/category",
    "/about",
    "/faq",
    "/contact",
    "/terms",
    "/privacy",
    "/shipping",
  ].map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date(),
  }));

  let products: { slug: string }[] = [];
  let publishedProducts: Awaited<ReturnType<typeof getProductsFromDb>> = [];
  try {
    publishedProducts = await getProductsFromDb("published");
    products = publishedProducts.map((p) => ({ slug: p.slug }));
  } catch {}

  let categories: { slug: string }[] = [];
  try {
    const hideEmpty = (await getStoreSettingsFromDb()).hideEmptyCategories !== false;
    categories = filterCategoriesWithProducts(await getCategoriesFromDb("published"), publishedProducts, hideEmpty).map((c) => ({ slug: c.slug }));
  } catch {}

  return [
    ...staticRoutes,
    ...categories.map((cat) => ({ url: `${baseUrl}/category/${cat.slug}`, lastModified: new Date() })),
    ...products.map((prod) => ({ url: `${baseUrl}/product/${prod.slug}`, lastModified: new Date() })),
  ];
}
