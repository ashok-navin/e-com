/**
 * Optional Tamil name/description on products and categories (migration 016), saved and read through the stores.
 *   TEST_DATABASE_URL=postgres://user:pass@127.0.0.1:5432/db npx vitest run src/__tests__/tamil-content.db.test.ts
 * Sample strings are fake on purpose.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const URL = process.env.TEST_DATABASE_URL;
const d = URL ? describe : describe.skip;

d("Tamil content fields on PostgreSQL", () => {
  let pool: NonNullable<ReturnType<typeof import("../lib/db").getDbPool>>;
  const created: { products: string[]; categories: string[] } = { products: [], categories: [] };

  beforeAll(async () => {
    process.env.DATABASE_URL = URL;
    pool = (await import("../lib/db")).getDbPool()!;
  });
  afterAll(async () => {
    for (const id of created.products) await pool.query("DELETE FROM products WHERE id = $1", [id]);
    for (const id of created.categories) await pool.query("DELETE FROM categories WHERE id = $1", [id]);
  });

  it("migration 016 added nullable columns", async () => {
    const res = await pool.query(
      `SELECT table_name, column_name, is_nullable FROM information_schema.columns
       WHERE column_name IN ('name_ta','description_ta') AND table_name IN ('products','categories')`
    );
    expect(res.rows).toHaveLength(4);
    expect(res.rows.every((r: any) => r.is_nullable === "YES")).toBe(true);
  });

  it("a product without Tamil fields reads back with them undefined", async () => {
    const s = await import("../lib/products-store");
    const p = await s.addProductToDb({ id: "ta-test-plain", name: "TA Test Plain", price: 10, category: "Daily Essentials" });
    created.products.push(p.id);
    expect(p.nameTa).toBeUndefined();
    expect(p.descriptionTa).toBeUndefined();
  });

  it("saves and reads Tamil fields on create, update, and clears them with blanks", async () => {
    const s = await import("../lib/products-store");
    const p = await s.addProductToDb({
      id: "ta-test-1", name: "TA Test One", price: 10, category: "Daily Essentials",
      nameTa: "  TA-SAMPLE-NAME  ", descriptionTa: "TA-SAMPLE-DESC",
    });
    created.products.push(p.id);
    expect(p.nameTa).toBe("TA-SAMPLE-NAME");
    expect(p.descriptionTa).toBe("TA-SAMPLE-DESC");
    expect((await pool.query("SELECT name_ta, description_ta, name FROM products WHERE id=$1", [p.id])).rows[0]).toEqual({
      name_ta: "TA-SAMPLE-NAME", description_ta: "TA-SAMPLE-DESC", name: "TA Test One",
    });

    // an update that does not mention Tamil leaves it alone
    const untouched = await s.updateProductInDb(p.id, { description: "English only change" });
    expect(untouched?.nameTa).toBe("TA-SAMPLE-NAME");
    expect(untouched?.description).toBe("English only change");

    const changed = await s.updateProductInDb(p.id, { nameTa: "TA-SAMPLE-NAME-2" });
    expect(changed?.nameTa).toBe("TA-SAMPLE-NAME-2");
    expect(changed?.descriptionTa).toBe("TA-SAMPLE-DESC");
    expect((await s.getProductByIdFromDb(p.id))?.nameTa).toBe("TA-SAMPLE-NAME-2");

    const cleared = await s.updateProductInDb(p.id, { nameTa: "   ", descriptionTa: "" });
    expect(cleared?.nameTa).toBeUndefined();
    expect(cleared?.descriptionTa).toBeUndefined();
    expect((await pool.query("SELECT name_ta, description_ta FROM products WHERE id=$1", [p.id])).rows[0]).toEqual({ name_ta: null, description_ta: null });
  });

  it("a duplicated product keeps the Tamil text", async () => {
    const s = await import("../lib/products-store");
    const p = await s.addProductToDb({ id: "ta-test-dup", name: "TA Test Dup", price: 10, category: "Daily Essentials", nameTa: "TA-SAMPLE", descriptionTa: "TA-DESC" });
    created.products.push(p.id);
    const copy = await s.duplicateProduct(p.id);
    if (copy) created.products.push(copy.id);
    expect(copy?.descriptionTa).toBe("TA-DESC");
    expect(copy?.nameTa).toContain("TA-SAMPLE");
  });

  it("saves and reads Tamil fields on categories", async () => {
    const c = await import("../lib/categories-store");
    const cat = await c.addCategoryToDb({ id: "ta-test-cat", slug: "ta-test-cat", name: "TA Test Cat", nameTa: "TA-CAT", descriptionTa: "TA-CAT-DESC" });
    created.categories.push(cat.id);
    expect(cat.nameTa).toBe("TA-CAT");
    expect((await c.getCategoryByIdFromDb(cat.id))?.descriptionTa).toBe("TA-CAT-DESC");

    const keep = await c.updateCategoryInDb(cat.id, { description: "English only" });
    expect(keep?.nameTa).toBe("TA-CAT");
    const upd = await c.updateCategoryInDb(cat.id, { nameTa: "TA-CAT-2" });
    expect(upd?.nameTa).toBe("TA-CAT-2");
    expect(upd?.descriptionTa).toBe("TA-CAT-DESC");
    const cleared = await c.updateCategoryInDb(cat.id, { nameTa: "", descriptionTa: " " });
    expect(cleared?.nameTa).toBeUndefined();
    expect(cleared?.descriptionTa).toBeUndefined();
    const listed = (await c.getCategoriesFromDb()).find((x) => x.id === cat.id);
    expect(listed?.name).toBe("TA Test Cat");
  });
});
