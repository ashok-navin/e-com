import pg from "pg";
import { expect, test, type Page } from "@playwright/test";
import { E2E } from "./global-setup";

/**
 * Smoke test: the admin dashboard renders real figures from the database (orders to confirm, cash still to
 * collect on COD orders, low stock) and the sidebar shows the count of orders to confirm.
 * It adds one placed COD order and one low-stock product to the disposable database and removes them afterwards.
 */
const ORDER_ID = "E2E-DASH-1";
const PRODUCT_ID = "e2e-dash-low-1";

async function db(sql: string, params: unknown[] = []) {
  const c = new pg.Client({ connectionString: process.env.E2E_DATABASE_URL });
  await c.connect();
  try {
    return (await c.query(sql, params)).rows;
  } finally {
    await c.end();
  }
}

async function cleanup() {
  await db("DELETE FROM orders WHERE id = $1", [ORDER_ID]);
  await db("DELETE FROM products WHERE id = $1", [PRODUCT_ID]);
}

async function adminLogin(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(E2E.ownerEmail);
  await page.getByLabel("Password").fill(process.env.E2E_ADMIN_PASSWORD!);
  await page.getByRole("button", { name: /sign in|log in/i }).click();
  await expect(page).toHaveURL(/\/admin\/(dashboard|orders|$)/);
}

test.beforeEach(async () => {
  await cleanup();
  await db(
    `INSERT INTO orders (id, customer_name, shipping_address, subtotal, total_amount, payment_method, payment_status, order_status, created_at)
     VALUES ($1, 'E2E Dashboard', 'x', 123, 123, 'Cash on Delivery', 'pending', 'placed', NOW())`,
    [ORDER_ID]
  );
  await db(
    `INSERT INTO products (id, slug, name, price, stock, in_stock, status) VALUES ($1, $1, 'AAA E2E Low Stock Item', 100, 0, false, 'Published')`,
    [PRODUCT_ID]
  );
});
test.afterEach(cleanup);

test("the dashboard shows today, to-confirm, cash to collect and low stock from the database", async ({ page }) => {
  await adminLogin(page);
  await page.goto("/admin/dashboard");
  await expect(page.getByRole("heading", { name: /welcome back/i })).toBeVisible();

  const today = page.getByRole("region", { name: "Today and this week" });
  await expect(today.getByText("Orders today", { exact: true })).toBeVisible();
  await expect(today.getByText("Last 7 days", { exact: true })).toBeVisible();
  await expect(today.getByText("To confirm", { exact: true })).toBeVisible();
  await expect(today.getByText("Cash to collect (COD)", { exact: true })).toBeVisible();
  // The order added above is placed today, so it counts as at least 1 to confirm
  const confirmLink = today.getByRole("link", { name: "Open the orders to confirm" });
  await expect(confirmLink).toHaveAttribute("href", "/admin/orders?status=placed");
  await expect(today.getByText(/^₹[\d,]+$/).first()).toBeVisible();

  const low = page.getByRole("region", { name: "Running low" });
  await expect(low.getByText(/5 or fewer left/)).toBeVisible();
  // Lowest stock first (out of stock before "n left"), so this item is at the top of the list
  await expect(low.getByText("AAA E2E Low Stock Item")).toBeVisible();
  await expect(low.getByText("Out of stock").first()).toBeVisible();

  // The link opens the orders page already filtered to orders waiting to be confirmed
  await confirmLink.click();
  await expect(page).toHaveURL(/\/admin\/orders\?status=placed/);
  await expect(page.getByText(ORDER_ID).first()).toBeVisible();
});

test("the sidebar shows how many orders are waiting to be confirmed", async ({ page }) => {
  await adminLogin(page);
  await page.goto("/admin/dashboard");
  await expect(page.getByRole("heading", { name: /welcome back/i })).toBeVisible();
  const badge = page.getByRole("navigation", { name: "Admin" }).getByText(/orders? to confirm/).first();
  await expect(badge).toBeAttached();
});
