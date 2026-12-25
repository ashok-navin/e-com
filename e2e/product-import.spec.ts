import pg from "pg";
import { expect, test, type Page } from "@playwright/test";
import { E2E } from "./global-setup";

/** Admin CSV product import: upload, dry-run preview, confirm, drafts appear in the list. Desktop project only. */
test.describe.configure({ mode: "serial" });

const run = Date.now().toString(36);
const prefix = `E2E Import ${run}`;

async function db<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  const c = new pg.Client({ connectionString: process.env.E2E_DATABASE_URL });
  await c.connect();
  try {
    return (await c.query(sql, params)).rows as T[];
  } finally {
    await c.end();
  }
}

async function adminLogin(page: Page, email: string) {
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(process.env.E2E_ADMIN_PASSWORD!);
  await page.getByRole("button", { name: /sign in|log in/i }).click();
  await expect(page).toHaveURL(/\/admin\/(dashboard|orders|$)/);
}

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "creates products; desktop only");
});

test.afterAll(async () => {
  const rows = await db<{ id: string }>("SELECT id FROM products WHERE name LIKE $1", [`${prefix}%`]);
  for (const r of rows) {
    await db("DELETE FROM inventory_movements WHERE item_id = $1", [r.id]);
    await db("DELETE FROM products WHERE id = $1", [r.id]);
  }
});

test("owner imports a CSV: preview first, then drafts appear in the products list", async ({ page, browser }) => {
  const [{ name: category }] = await db<{ name: string }>("SELECT name FROM categories ORDER BY display_order, name LIMIT 1");
  await adminLogin(page, E2E.ownerEmail);

  await page.goto("/admin/products");
  await page.getByRole("link", { name: /import csv/i }).click();
  await expect(page).toHaveURL(/\/admin\/products\/import/);

  const csv = [
    "name,category,price,mrp,stock,weight_or_size,material,short_description,status,photo_url",
    `${prefix} Comb,"${category}",199,249,12,15 cm,Neem wood,"Handmade, with a ""wide"" tooth",,`,
    `${prefix} Box,"${category}",abc,,3,,,,,`,
    `${prefix} Tray,"${category}",120,,,,,,,`,
  ].join("\r\n");

  await page.setInputFiles("#csv-file", { name: "products.csv", mimeType: "text/csv", buffer: Buffer.from("﻿" + csv, "utf8") });

  const summary = page.getByTestId("import-summary");
  await expect(summary).toContainText("3 rows: 1 OK, 1 with warnings, 1 with errors");
  await expect(page.locator('tr[data-level="error"]')).toContainText("is not a number");
  expect(await db("SELECT 1 FROM products WHERE name LIKE $1", [`${prefix}%`])).toHaveLength(0); // dry run wrote nothing

  await page.getByRole("button", { name: "Add 2 products" }).click();
  await expect(page.getByText("2 products added, 1 skipped.")).toBeVisible();

  const saved = await db<{ name: string; status: string; stock: number; mrp: string; description: string }>(
    "SELECT name, status, stock, mrp, description FROM products WHERE name LIKE $1 ORDER BY name",
    [`${prefix}%`]
  );
  expect(saved.map((s) => s.name)).toEqual([`${prefix} Comb`, `${prefix} Tray`]);
  expect(saved.every((s) => s.status === "Unpublished")).toBe(true);
  expect(saved[0]).toMatchObject({ stock: 12, description: 'Material: Neem wood\n\nHandmade, with a "wide" tooth' });
  expect(saved[1].stock).toBe(0);

  // Draft products are in the admin list but not on the storefront
  await page.getByRole("link", { name: "View products" }).click();
  await page.getByPlaceholder(/search products/i).fill(prefix);
  await expect(page.getByText(`${prefix} Comb`).first()).toBeVisible();
  await expect(page.getByText(`${prefix} Tray`).first()).toBeVisible();
  const visitor = await browser.newContext();
  const api = await visitor.request.get("/api/products");
  expect(JSON.stringify(await api.json())).not.toContain(prefix);
  await visitor.close();

  // Audit log carries the row counts
  const audit = await db<{ details: { rows: number; created: number; skipped: number } }>(
    "SELECT details FROM admin_audit_log WHERE action = 'product.import' ORDER BY created_at DESC LIMIT 1"
  );
  expect(audit[0].details).toMatchObject({ rows: 3, created: 2, skipped: 1 });
});

test("staff without catalogue access cannot open or call the import", async ({ page }) => {
  await adminLogin(page, E2E.staffEmail);
  await page.goto("/admin/products/import");
  await expect(page).toHaveURL(/\/admin\/dashboard\?denied=1/);
  expect((await page.request.post("/api/admin/products-import", { data: { action: "preview", csv: "x" } })).status()).toBe(403);
  expect((await page.request.get("/api/admin/products-import")).status()).toBe(403);
});
