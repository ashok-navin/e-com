import fs from "fs";
import path from "path";
import pg from "pg";
import { expect, test, type Page } from "@playwright/test";
import { E2E } from "./global-setup";

/**
 * Gift orders, gift-idea tag, shop price bands and the packing slip. Desktop project only: it places
 * Cash on Delivery test orders (nothing is charged) and tags one product as a gift idea, which it removes again.
 */
test.describe.configure({ mode: "serial" });

const GIFT_PRODUCT = "db-prod-5"; // bamboo-hair-comb
const run = Date.now().toString(36);
const buyerEmail = `e2e-buyer-gift-${run}@example.test`;
const buyerPhone = `8${String(Date.now()).slice(-9)}`;
const GIFT_TEXT = `Happy birthday Amma! ${run}`;
let giftOrderId = "";
let plainOrderId = "";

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

async function axeViolations(page: Page): Promise<string[]> {
  await page.waitForTimeout(1200); // let filter/enter animations finish: axe reads the colours that are on screen
  await page.addScriptTag({ path: path.join(process.cwd(), "node_modules", "axe-core", "axe.min.js") });
  const result = await page.evaluate(async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const r = await (window as any).axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa"] } });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return r.violations.map((v: any) => `${v.id}: ${v.nodes.map((n: any) => n.target.join(" ")).join(" | ")}`);
  });
  return result;
}

/** Tags / untags the product through the admin API (the same path as the Edit Product checkbox, so the catalogue cache is refreshed). */
async function setGiftIdea(request: import("@playwright/test").APIRequestContext, value: boolean) {
  const login = await request.post("/api/admin/login", { data: { email: E2E.ownerEmail, password: process.env.E2E_ADMIN_PASSWORD } });
  expect(login.ok()).toBe(true);
  const res = await request.put("/api/products", { data: { id: GIFT_PRODUCT, isGiftIdea: value } });
  expect(res.ok()).toBe(true);
  expect((await res.json()).product.isGiftIdea).toBe(value);
}

test.beforeAll(async ({ playwright }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "creates orders; desktop only");
  const request = await playwright.request.newContext({ baseURL: testInfo.project.use.baseURL });
  await setGiftIdea(request, true);
  await request.dispose();
});

test.afterAll(async ({ playwright }, testInfo) => {
  if (testInfo.project.name !== "desktop") return;
  const request = await playwright.request.newContext({ baseURL: testInfo.project.use.baseURL });
  await setGiftIdea(request, false).catch(() => undefined);
  await request.dispose();
});

test("the shop offers a Gift ideas filter and price bands that work with search and the URL", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop");
  await page.goto("/shop");

  // Badge only on the tagged product
  await expect(page.getByTestId("gift-idea-badge")).toHaveCount(1);

  const chip = page.getByTestId("gift-filter-chip");
  await expect(chip).toHaveAttribute("aria-pressed", "false");
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/[?&]gift=1/);
  await expect(page.getByText(/Showing 1–1 of 1 products/)).toBeVisible();
  await expect(page.getByRole("heading", { level: 3, name: /bamboo/i })).toBeVisible();

  // The URL alone restores the filter
  await page.reload();
  await expect(page.getByTestId("gift-filter-chip")).toHaveAttribute("aria-pressed", "true");
  await chip.click();
  await expect(page).not.toHaveURL(/gift=1/);

  // Price bands come from the real prices (99, 99, 99, 180, 380 in the test data)
  await page.getByRole("button", { name: /price range/i }).first().click();
  const bands = page.getByRole("radiogroup", { name: /price range/i }).first().getByRole("radio");
  expect(await bands.count()).toBeGreaterThanOrEqual(2);
  const labelsWithCounts = await page.getByRole("radiogroup", { name: /price range/i }).first().locator("label").allInnerTexts();
  for (const l of labelsWithCounts) expect(l).not.toMatch(/\(0\)/); // never an empty band
  await bands.first().check();
  await expect(page).toHaveURL(/[?&]max=\d+/);
  const max = Number(new URL(page.url()).searchParams.get("max"));
  const [{ n }] = await db<{ n: string }>("SELECT COUNT(*) AS n FROM products WHERE status = 'Published' AND price < $1", [max]);
  await expect(page.getByText(new RegExp(`of ${n} products`))).toBeVisible();

  // Combines with search: ?q= stays and narrows further
  await page.goto(`/shop?q=comb&max=${max}`);
  await expect(page.getByText(/Showing/)).toBeVisible();
  const [{ n: nSearch }] = await db<{ n: string }>(
    "SELECT COUNT(*) AS n FROM products WHERE status = 'Published' AND price < $1 AND (LOWER(name) LIKE '%comb%' OR LOWER(description) LIKE '%comb%' OR LOWER(category_name) LIKE '%comb%')",
    [max]
  );
  await expect(page.getByText(new RegExp(`of ${nSearch} products`))).toBeVisible();

  // Combines with the gift chip: nothing tagged is under the first band, so the list is empty
  await page.goto(`/shop?gift=1&max=${max}`);
  await expect(page.getByText(/Showing 0–0 of 0 products/)).toBeVisible();
});

test("a guest places a gift Cash on Delivery order with a message", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop");
  await page.goto("/product/bamboo-hair-comb");
  await expect(page.getByTestId("gift-idea-badge")).toBeVisible();
  await page.getByRole("button", { name: /add to cart/i }).first().click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("drbeepys_cart") || "[]").length)).toBe(1);

  await page.goto("/checkout");
  // The page order follows the stepper: delivery details come before the payment method
  const nameBox = await page.locator("#ck-name").boundingBox();
  const payBox = await page.getByRole("radio", { name: /cash on delivery/i }).boundingBox();
  expect(nameBox!.y).toBeLessThan(payBox!.y);

  await page.locator("#ck-name").fill("Gift Buyer");
  await page.locator("#ck-email").fill(buyerEmail);
  await page.locator("#ck-phone").fill(buyerPhone);
  await page.locator("#ck-line1").fill("7 Gift Street, Testville");
  await page.locator("#ck-city").fill("Chennai");
  await page.locator("#ck-state").selectOption("Tamil Nadu");
  await page.locator("#ck-pincode").fill("600001");

  await expect(page.locator("#ck-gift-message")).toHaveCount(0);
  await page.locator("#ck-gift").check();
  const box = page.locator("#ck-gift-message");
  await expect(box).toBeVisible();
  await expect(page.getByText(/price is not shown/i)).toBeVisible();
  await box.fill("x".repeat(250));
  await expect(page.locator("#ck-gift-count")).toHaveText("200/200");
  await box.fill(GIFT_TEXT);

  // axe on checkout WITH items in the cart and the gift box open, desktop and mobile widths
  for (const size of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(size);
    expect(await axeViolations(page), `axe at ${size.width}px`).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.getByRole("radio", { name: /cash on delivery/i }).click();
  await page.getByRole("button", { name: /place order \((cod|cash on delivery)\)/i }).click();
  await expect(page.getByText("Order placed").first()).toBeVisible({ timeout: 30_000 });
  giftOrderId = ((await page.locator("body").innerText()).match(/DB-\d{6}-[2-9A-HJ-NP-Z]{5}/) || [""])[0];
  expect(giftOrderId).not.toBe("");
  await expect(page.getByTestId("ck-placed-gift")).toContainText(GIFT_TEXT);

  const [row] = await db("SELECT is_gift, gift_message, customer_id IS NULL AS guest FROM orders WHERE id = $1", [giftOrderId]);
  expect(row).toMatchObject({ is_gift: true, gift_message: GIFT_TEXT });

  // The customer's order page shows it too
  const track = page.getByRole("link", { name: /track your order/i });
  await track.click();
  await expect(page.getByTestId("order-gift")).toContainText(GIFT_TEXT);
});

test("a normal order is not a gift and an overlong message is refused by the server", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop");
  const shipping = { line1: "9 Plain Street", city: "Chennai", state: "Tamil Nadu", pincode: "600001" };
  const customer = { fullName: "Plain Buyer", email: `e2e-buyer-plain-${run}@example.test`, phone: "9000000003", address: "x", shipping };
  const body = { paymentMethod: "Cash on Delivery", items: [{ id: E2E.productId, quantity: 1 }], customer };
  const tooLong = await page.request.post("/api/orders", { data: { ...body, isGift: true, giftMessage: "y".repeat(201) } });
  expect(tooLong.status()).toBe(400);
  const ok = await page.request.post("/api/orders", { data: { ...body, giftMessage: "ignored without isGift", idempotencyKey: `plain-${run}` } });
  expect(ok.status()).toBe(201);
  plainOrderId = (await ok.json()).order.id;
  const [row] = await db("SELECT is_gift, gift_message FROM orders WHERE id = $1", [plainOrderId]);
  expect(row).toEqual({ is_gift: false, gift_message: null });
});

test("admin sees the gift message and prints a slip without prices; a normal slip has prices", async ({ page, browser }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop");
  test.skip(!giftOrderId || !plainOrderId, "needs the orders from the previous tests");

  await adminLogin(page, E2E.ownerEmail);
  await page.goto(`/admin/orders?id=${giftOrderId}`);
  await expect(page.getByTestId("admin-order-gift")).toContainText(GIFT_TEXT);
  await expect(page.getByTestId("print-packing-slip")).toBeVisible();

  await page.goto(`/admin/orders/${giftOrderId}/packing-slip`);
  await expect(page.getByTestId("slip-order-id")).toHaveText(giftOrderId);
  await expect(page.getByRole("heading", { level: 1, name: "Dr Beppy's" })).toBeVisible();
  await expect(page.getByTestId("slip-name")).toHaveText("Gift Buyer");
  await expect(page.getByTestId("slip-pincode")).toHaveText("600001");
  await expect(page.getByTestId("slip-phone")).toContainText(buyerPhone);
  await expect(page.getByTestId("slip-gift-message")).toContainText(GIFT_TEXT);
  await expect(page.getByTestId("slip-payment-method")).toHaveText("Cash on Delivery");
  await expect(page.getByTestId("slip-cod")).toContainText("Collect on delivery");
  await expect(page.getByRole("columnheader", { name: /price|amount/i })).toHaveCount(0);
  await expect(page.getByText("Subtotal")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Print" })).toBeVisible();

  // Print view: A5 page, no print button, no chrome
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("button", { name: "Print" })).toBeHidden();
  await page.emulateMedia({ media: "screen" });

  for (const size of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(size);
    expect(await axeViolations(page), `axe slip at ${size.width}px`).toEqual([]);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: "test-results/packing-slip-gift.png", fullPage: true });

  await page.goto(`/admin/orders/${plainOrderId}/packing-slip`);
  await expect(page.getByRole("columnheader", { name: "Price" })).toBeVisible();
  await expect(page.getByText("Subtotal")).toBeVisible();
  await expect(page.getByTestId("slip-gift")).toHaveCount(0);

  // Order staff may print slips (orders.manage)
  const staff = await browser.newContext();
  const staffPage = await staff.newPage();
  await adminLogin(staffPage, E2E.staffEmail);
  await staffPage.goto(`/admin/orders/${giftOrderId}/packing-slip`);
  await expect(staffPage.getByTestId("slip-order-id")).toHaveText(giftOrderId);
  await staff.close();

  // No admin session: sent to the login page, nothing about the order is shown
  const anon = await browser.newContext();
  const anonPage = await anon.newPage();
  await anonPage.goto(`/admin/orders/${giftOrderId}/packing-slip`);
  await expect(anonPage).toHaveURL(/\/admin\/login/);
  await expect(anonPage.getByText(giftOrderId)).toHaveCount(0);
  await anon.close();
});

test("axe: the shop with the gift filter and a price band, at phone and desktop width", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop");
  await page.goto("/shop?gift=1");
  await page.getByRole("button", { name: /price range/i }).first().click();
  await page.getByRole("radiogroup", { name: /price range/i }).first().getByRole("radio").first().check();
  for (const size of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(size);
    expect(await axeViolations(page), `axe shop at ${size.width}px`).toEqual([]);
  }
  expect(fs.existsSync("node_modules/axe-core/axe.min.js")).toBe(true);
});
