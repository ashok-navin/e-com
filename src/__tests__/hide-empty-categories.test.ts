import { describe, expect, it } from "vitest";
import { filterCategoriesWithProducts, filterTilesWithProducts } from "../lib/category-visibility";

const cats = [
  { id: "a", name: "Hair", slug: "hair", parentId: null },
  { id: "b", name: "Combs", slug: "combs", parentId: "a" },
  { id: "c", name: "Oudh", slug: "oudh", parentId: null },
  { id: "d", name: "Crafts", slug: "crafts", parentId: null },
];
const prods = [{ categorySlug: "combs", category: "Combs" }];

describe("hide categories with no products", () => {
  it("keeps a parent that only has products in a sub-category, drops empty ones", () => {
    expect(filterCategoriesWithProducts(cats, prods, true).map((c) => c.slug)).toEqual(["hair", "combs"]);
  });
  it("returns everything when the setting is off", () => {
    expect(filterCategoriesWithProducts(cats, prods, false)).toHaveLength(4);
  });
  it("drops only tiles pointing to an empty /category/<slug>", () => {
    const tiles = [{ href: "/category/hair" }, { href: "/category/oudh" }, { href: "/shop" }, { href: "/category/missing" }];
    expect(filterTilesWithProducts(tiles, cats, prods, true).map((t) => t.href)).toEqual(["/category/hair", "/shop"]);
    expect(filterTilesWithProducts(tiles, cats, prods, false)).toHaveLength(4);
  });
  it("handles no products at all", () => {
    expect(filterCategoriesWithProducts(cats, [], true)).toEqual([]);
  });
});
