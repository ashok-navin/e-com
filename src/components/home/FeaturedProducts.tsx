import React from "react";
import { getProductsFromDb } from "@/lib/products-store";
import { OurProductsGrid } from "@/components/home/OurProductsGrid";

export const FeaturedProducts = async () => {
  const published = await getProductsFromDb("published");
  const featured = published.filter((p) => p.isFeatured);
  const products = (featured.length > 0 ? featured : published).slice(0, 4);

  if (products.length === 0) return null;

  return <OurProductsGrid products={products} />;
};
