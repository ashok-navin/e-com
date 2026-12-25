// Pure helpers (server and client safe): which categories / category tiles the storefront should link.
import { countProductsByCategory } from "./category-tree";

type Cat = Parameters<typeof countProductsByCategory>[0][number];
type Prod = Parameters<typeof countProductsByCategory>[1][number];

/**
 * Keeps categories that have at least one published product (a main category counts its sub-categories'
 * products). One pass over the published categories and products; nothing is queried per category.
 * With `hide` false the list is returned unchanged.
 */
export function filterCategoriesWithProducts<T extends Cat>(categories: T[], publishedProducts: Prod[], hide: boolean): T[] {
  if (!hide) return categories;
  const counts = countProductsByCategory(categories, publishedProducts);
  return categories.filter((c) => (counts[c.slug] ?? 0) > 0);
}

/** Drops tiles whose href is /category/<slug> for a slug with no published products. Other links stay. */
export function filterTilesWithProducts<T extends { href?: string }>(
  items: T[],
  categories: Cat[],
  publishedProducts: Prod[],
  hide: boolean,
): T[] {
  if (!hide) return items;
  const counts = countProductsByCategory(categories, publishedProducts);
  return items.filter((it) => {
    const m = /^\/category\/([^/?#]+)/.exec(it.href || "");
    if (!m) return true;
    return (counts[decodeURIComponent(m[1])] ?? 0) > 0;
  });
}
