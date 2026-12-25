/**
 * Database tests for the CSV product import (all-or-nothing write through the product store).
 * Runs only when TEST_DATABASE_URL points at a disposable, migrated PostgreSQL database.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const URL = process.env.TEST_DATABASE_URL;
const d = URL ? describe : describe.skip;

const H = "name,category,price,mrp,stock,weight_or_size,material,short_description,status,photo_url";

d("CSV product import on PostgreSQL", () => {
  let svc: typeof import("../lib/product-import-service");
  let pool: NonNullable<ReturnType<typeof import("../lib/db").getDbPool>>;

  beforeAll(async () => {
    process.env.DATABASE_URL = URL;
    svc = await import("../lib/product-import-service");
    pool = (await import("../lib/db")).getDbPool()!;
    await pool.query(
      `INSERT INTO categories (id, slug, name, status) VALUES ('imp-cat', 'imp-combs', 'Import Combs', 'Published') ON CONFLICT (id) DO NOTHING`
    );
  });

  beforeEach(async () => {
    await pool.query("DELETE FROM inventory_movements WHERE item_id LIKE 'prod-%' AND actor = 'import-test'");
    await pool.query("DELETE FROM products WHERE slug LIKE 'imp-%'");
  });

  afterAll(async () => {
    await pool.query("DELETE FROM products WHERE slug LIKE 'imp-%'");
    await pool.query("DELETE FROM categories WHERE id = 'imp-cat'");
  });

  const rowsFor = async () => (await pool.query("SELECT * FROM products WHERE slug LIKE 'imp-%' ORDER BY slug")).rows;

  it("previews without writing anything", async () => {
    const p = await svc.previewProductImport(`${H}\nImp One,imp-combs,100,,5,,,,,`);
    expect(p.counts.importable).toBe(1);
    expect(await rowsFor()).toHaveLength(0);
  });

  it("writes all valid rows as drafts with only the given values", async () => {
    const csv = [
      H,
      "Imp One,Import Combs,100,150,5,15 cm,Neem wood,A comb,,https://example.com/a.jpg",
      "Imp Two,imp-combs,80,,,,,,,",
    ].join("\r\n");
    const res = await svc.commitProductImport(csv, "import-test");
    expect(res.created).toHaveLength(2);
    expect(res.skipped).toHaveLength(0);

    const rows = await rowsFor();
    const one = rows.find((r) => r.slug === "imp-one")!;
    const two = rows.find((r) => r.slug === "imp-two")!;
    expect(one).toMatchObject({ status: "Unpublished", category_slug: "imp-combs", category_name: "Import Combs", stock: 5, in_stock: true, weight: "15 cm", image: "https://example.com/a.jpg" });
    expect(Number(one.price)).toBe(100);
    expect(Number(one.mrp)).toBe(150);
    expect(one.description).toBe("Material: Neem wood\n\nA comb");
    expect(two).toMatchObject({ status: "Unpublished", stock: 0, in_stock: false, description: "" });
    // same side tables as a hand-added product
    expect((await pool.query("SELECT 1 FROM inventory WHERE item_id = $1", [one.id])).rowCount).toBe(1);
    expect((await pool.query("SELECT 1 FROM product_variants WHERE product_id = $1", [one.id])).rowCount).toBe(1);
    const mv = await pool.query("SELECT change, reason, actor FROM inventory_movements WHERE item_id = $1", [one.id]);
    expect(mv.rows).toEqual([{ change: 5, reason: "initial", actor: "import-test" }]);
    expect((await pool.query("SELECT 1 FROM inventory_movements WHERE item_id = $1", [two.id])).rowCount).toBe(0);
  });

  it("skips rows with errors and reports them; valid rows are still written", async () => {
    const csv = [H, "Imp Good,imp-combs,10,,1,,,,,", "Imp Bad,imp-combs,abc,,1,,,,,", "Imp Worse,Nowhere,10,,1,,,,,"].join("\n");
    const res = await svc.commitProductImport(csv, "import-test");
    expect(res.created.map((c) => c.slug)).toEqual(["imp-good"]);
    expect(res.skipped.map((s) => s.line)).toEqual([3, 4]);
    expect(res.skipped[0].errors[0]).toMatch(/not a number/);
    expect((await rowsFor()).map((r) => r.slug)).toEqual(["imp-good"]);
  });

  it("rejects names or slugs that already exist in the store or earlier in the file", async () => {
    await svc.commitProductImport(`${H}\nImp Taken,imp-combs,10,,1,,,,,`, "import-test");
    const res = await svc.commitProductImport(`${H}\nimp taken,imp-combs,10,,1,,,,,\nImp New,imp-combs,10,,1,,,,,\nImp New,imp-combs,10,,1,,,,,`, "import-test");
    expect(res.created.map((c) => c.slug)).toEqual(["imp-new"]);
    expect(res.skipped).toHaveLength(2);
    expect((await rowsFor()).map((r) => r.slug)).toEqual(["imp-new", "imp-taken"]);
  });

  it("writes nothing when the database fails midway (single transaction)", async () => {
    // A trigger that makes the third insert fail
    await pool.query(`CREATE OR REPLACE FUNCTION imp_fail() RETURNS trigger AS $$ BEGIN IF NEW.slug = 'imp-boom' THEN RAISE EXCEPTION 'boom'; END IF; RETURN NEW; END $$ LANGUAGE plpgsql`);
    await pool.query("DROP TRIGGER IF EXISTS imp_fail_trg ON products");
    await pool.query("CREATE TRIGGER imp_fail_trg BEFORE INSERT ON products FOR EACH ROW EXECUTE FUNCTION imp_fail()");
    try {
      const csv = [H, "Imp A,imp-combs,10,,3,,,,,", "Imp B,imp-combs,10,,3,,,,,", "Imp Boom,imp-combs,10,,3,,,,,"].join("\n");
      await expect(svc.commitProductImport(csv, "import-test")).rejects.toThrow(/boom/);
      expect(await rowsFor()).toHaveLength(0);
      expect((await pool.query("SELECT 1 FROM inventory_movements WHERE actor = 'import-test'")).rowCount).toBe(0);
      expect((await pool.query("SELECT 1 FROM inventory WHERE item_id IN (SELECT id FROM products WHERE slug LIKE 'imp-%')")).rowCount).toBe(0);
    } finally {
      await pool.query("DROP TRIGGER IF EXISTS imp_fail_trg ON products");
      await pool.query("DROP FUNCTION IF EXISTS imp_fail()");
    }
  });

  it("rolls everything back when a side-table write fails inside the transaction", async () => {
    await pool.query(`CREATE OR REPLACE FUNCTION imp_fail_v() RETURNS trigger AS $$ BEGIN IF NEW.label = '99 kg' THEN RAISE EXCEPTION 'variant boom'; END IF; RETURN NEW; END $$ LANGUAGE plpgsql`);
    await pool.query("CREATE TRIGGER imp_fail_v_trg BEFORE INSERT ON product_variants FOR EACH ROW EXECUTE FUNCTION imp_fail_v()");
    try {
      const csv = [H, "Imp A,imp-combs,10,,3,,,,,", "Imp B,imp-combs,10,,3,99 kg,,,,"].join("\n");
      await expect(svc.commitProductImport(csv, "import-test")).rejects.toThrow(/variant boom/);
      expect(await rowsFor()).toHaveLength(0);
    } finally {
      await pool.query("DROP TRIGGER IF EXISTS imp_fail_v_trg ON product_variants");
      await pool.query("DROP FUNCTION IF EXISTS imp_fail_v()");
    }
  });

  it("enforces the 1 MB and empty-file limits before touching the database", async () => {
    await expect(svc.previewProductImport("")).rejects.toThrow(/Choose a CSV/);
    await expect(svc.previewProductImport("x".repeat(1024 * 1024 + 1))).rejects.toMatchObject({ status: 413 });
  });
});

d("CSV import API route", () => {
  it("previews, commits, invalidates the catalogue cache and audits with row counts", async () => {
    process.env.DATABASE_URL = URL;
    process.env.SESSION_SECRET = "x".repeat(40);
    vi.resetModules();
    const invalidate = vi.fn();
    vi.doMock("../lib/catalog-cache", () => ({ invalidateCatalog: invalidate }));
    const audit = vi.fn();
    vi.doMock("../lib/audit-log", () => ({ recordAdminAction: audit }));
    const { NextRequest } = await import("next/server");
    const { createToken, ADMIN_COOKIE } = await import("../lib/session");
    const { POST, GET } = await import("../app/api/admin/products-import/route");
    const pool = (await import("../lib/db")).getDbPool()!;
    await pool.query(`INSERT INTO categories (id, slug, name, status) VALUES ('imp-cat2', 'imp-api', 'Import Api', 'Published') ON CONFLICT (id) DO NOTHING`);
    await pool.query("DELETE FROM products WHERE slug LIKE 'imp-api-%'");
    const cookie = `${ADMIN_COOKIE}=${createToken("admin", "o@example.test", "o@example.test", "owner")}`;
    const req = (body: unknown) =>
      new NextRequest("http://localhost/api/admin/products-import", { method: "POST", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify(body) });
    try {
      const csv = `${H}\nImp Api One,imp-api,10,,1,,,,,\nImp Api Bad,imp-api,,,1,,,,,`;
      const pv = await (await POST(req({ action: "preview", csv }))).json();
      expect(pv.preview.counts).toMatchObject({ total: 2, importable: 1, error: 1 });
      expect(invalidate).not.toHaveBeenCalled();

      const res = await POST(req({ action: "commit", csv }));
      const body = await res.json();
      expect(body).toMatchObject({ success: true });
      expect(body.created).toHaveLength(1);
      expect(invalidate).toHaveBeenCalledTimes(1);
      expect(audit).toHaveBeenCalledWith(expect.objectContaining({ action: "product.import", details: { rows: 2, created: 1, skipped: 1 } }));

      expect((await POST(req({ action: "wat" }))).status).toBe(400);
      const tpl = await GET();
      expect(tpl.headers.get("content-type")).toMatch(/text\/csv/);
    } finally {
      await pool.query("DELETE FROM products WHERE slug LIKE 'imp-api-%'");
      await pool.query("DELETE FROM categories WHERE id = 'imp-cat2'");
    }
  });
});
