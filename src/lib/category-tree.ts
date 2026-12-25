// Pure helper (safe for server and client): orders categories as main -> its sub-categories, so admin
// dropdowns and lists can tell main categories from sub-categories at a glance.

export interface CategoryNode {
  id: string;
  name: string;
  parentId?: string | null;
  displayOrder?: number;
}

export type CategoryRow<T extends CategoryNode> = T & {
  depth: 0 | 1;
  /** "Main" for a main category, "Main › Sub" for a sub-category. */
  label: string;
};

export function flattenCategoryTree<T extends CategoryNode>(list: T[]): CategoryRow<T>[] {
  const byOrder = (a: T, b: T) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0);
  const ids = new Set(list.map((c) => c.id));
  const mains = list.filter((c) => !c.parentId || !ids.has(c.parentId)).sort(byOrder);
  const out: CategoryRow<T>[] = [];
  for (const main of mains) {
    out.push({ ...main, depth: 0, label: main.name });
    list
      .filter((c) => c.parentId === main.id)
      .sort(byOrder)
      .forEach((sub) => out.push({ ...sub, depth: 1, label: `${main.name} › ${sub.name}` }));
  }
  return out;
}

interface CountableCategory extends CategoryNode {
  slug: string;
}
interface CountableProduct {
  category?: string;
  categorySlug?: string;
  collectionTags?: string[];
}

/**
 * Product count per category slug, using the same matching rule as the category page: a category's own
 * products, its sub-categories' products, and products tagged with it - each product counted once.
 */
export function countProductsByCategory(
  categories: CountableCategory[],
  products: CountableProduct[],
): Record<string, number> {
  const norm = (v?: string) => (v || "").toLowerCase().trim();
  const counts: Record<string, number> = {};
  for (const cat of categories) {
    const slugs = new Set(
      [cat.slug, ...categories.filter((c) => c.parentId === cat.id).map((c) => c.slug)].map(norm),
    );
    counts[cat.slug] = products.filter(
      (p) =>
        slugs.has(norm(p.categorySlug)) ||
        norm(p.category) === norm(cat.name) ||
        (Array.isArray(p.collectionTags) && p.collectionTags.some((t) => slugs.has(norm(t)))),
    ).length;
  }
  return counts;
}
