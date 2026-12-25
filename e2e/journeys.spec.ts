import pg from "pg";
import { expect, test, type Page } from "@playwright/test";
import { E2E } from "./global-setup";

/**
 * Full journeys, desktop project only (see playwright.config.ts). Each run creates one Cash-on-Delivery test order; nothing is charged,
 * e-mail and messaging providers are switched off for the test server).
 */
test.describe.configure({ mode: "serial" });

let orderId = "";
const run = Date.now().toString(36);
const buyerEmail = `e2e-buyer-${run}@example.test`;
const buyerPhone = `9${String(Date.now()).slice(-9)}`;
let trackUrl = "";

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

test("a new customer places a Cash on Delivery order and can track it", async ({ page }) => {
  const [{ stock: before }] = await db<{ stock: number }>("SELECT stock FROM products WHERE id = $1", [E2E.productId]);

  await page.goto("/product/dual-tooth-comb");
  await page.getByRole("button", { name: /add to cart/i }).first().click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("drbeepys_cart") || "[]").length)).toBe(1);

  await page.goto("/checkout");
  await page.locator("#ck-name").fill("E2E Buyer");
  await page.locator("#ck-email").fill(buyerEmail);
  await page.locator("#ck-phone").fill(buyerPhone);
  await page.locator("#ck-line1").fill("12 Test Street, Testville");
  await page.locator("#ck-landmark").fill("Near Test Park");
  await page.locator("#ck-city").fill("Chennai");
  await page.locator("#ck-state").selectOption("Tamil Nadu");
  await page.locator("#ck-pincode").fill("600001");
  // Guest checkout: no account and no password are needed
  await expect(page.locator("#ck-password")).toHaveCount(0);
  await page.getByRole("radio", { name: /cash on delivery/i }).click();
  await page.getByRole("button", { name: /place order \((cod|cash on delivery)\)/i }).click();

  await expect(page.getByText("Order placed").first()).toBeVisible({ timeout: 30_000 });
  orderId = ((await page.locator("body").innerText()).match(/DB-\d{6}-[2-9A-HJ-NP-Z]{5}/) || [""])[0];
  expect(orderId).not.toBe("");

  const track = page.getByRole("link", { name: /track your order/i });
  trackUrl = (await track.getAttribute("href")) || "";
  expect(trackUrl).toContain(orderId);
  await track.click();
  await expect(page.getByRole("heading", { level: 1, name: "Order placed" })).toBeVisible();

  const [{ stock: after }] = await db<{ stock: number }>("SELECT stock FROM products WHERE id = $1", [E2E.productId]);
  expect(after).toBe(before - 1);
  const [order] = await db("SELECT payment_method, payment_status, order_status FROM orders WHERE id = $1", [orderId]);
  expect(order).toMatchObject({ payment_method: "Cash on Delivery", payment_status: "pending", order_status: "placed" });
  // The address is stored as structured parts and as the composed single line older readers use
  const [addr] = await db(
    "SELECT shipping_address, shipping_line1, shipping_landmark, shipping_city, shipping_state, shipping_pincode FROM orders WHERE id = $1",
    [orderId]
  );
  expect(addr).toEqual({
    shipping_address: "12 Test Street, Testville, Near Test Park, Chennai, Tamil Nadu - 600001",
    shipping_line1: "12 Test Street, Testville",
    shipping_landmark: "Near Test Park",
    shipping_city: "Chennai",
    shipping_state: "Tamil Nadu",
    shipping_pincode: "600001",
  });
});

test("checkout refuses an incomplete or malformed delivery address", async ({ page }) => {
  await page.goto("/product/dual-tooth-comb");
  await page.getByRole("button", { name: /add to cart/i }).first().click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("drbeepys_cart") || "[]").length)).toBe(1);
  await page.goto("/checkout");

  const pin = page.locator("#ck-pincode");
  await expect(pin).toHaveAttribute("inputmode", "numeric");
  await expect(pin).toHaveAttribute("autocomplete", "postal-code");
  await pin.fill("0123ab45678"); // letters are dropped and the value stops at six digits
  await expect(pin).toHaveValue("012345");
  await pin.blur();
  await expect(page.locator("#ck-pincode-err")).toHaveText("Please enter a valid 6-digit PIN code.");
  await pin.fill("600001");
  await expect(page.locator("#ck-pincode-err")).toHaveCount(0);

  // The server applies the same rules to a request that skips the form
  const item = { id: E2E.productId, quantity: 1 };
  const customer = { fullName: "E2E Buyer", email: "e2e-invalid@example.test", phone: "9000000002" };
  const good = { line1: "12 Test Street", city: "Chennai", state: "Tamil Nadu", pincode: "600001" };
  for (const shipping of [undefined, { ...good, pincode: "012345" }, { ...good, pincode: "60001" }, { ...good, state: "Atlantis" }, { ...good, city: "" }]) {
    const res = await page.request.post("/api/orders", {
      data: { paymentMethod: "Cash on Delivery", items: [item], customer: { ...customer, address: "free text only", shipping } },
    });
    expect(res.status()).toBe(400);
  }
  expect(await db("SELECT id FROM orders WHERE customer_email = 'e2e-invalid@example.test'")).toHaveLength(0);
});

test("the owner confirms the order and the customer sees it", async ({ page, browser }) => {
  test.skip(!orderId, "needs the order from the previous test");
  await adminLogin(page, E2E.ownerEmail);
  await page.goto(`/admin/orders?id=${orderId}`);
  // The courier needs the PIN code: it is shown on its own in the order detail
  await expect(page.getByTestId("order-pincode")).toHaveText("600001");
  await expect(page.getByTestId("order-shipping")).toContainText("Chennai, Tamil Nadu");
  await page.getByRole("button", { name: "Confirm order" }).click();
  await expect.poll(async () => (await db<{ order_status: string }>("SELECT order_status FROM orders WHERE id = $1", [orderId]))[0].order_status).toBe("confirmed");

  // The customer's tracking link (signed token, no login) shows the new status
  const guest = await browser.newContext();
  const customerPage = await guest.newPage();
  await customerPage.goto(trackUrl);
  await expect(customerPage.getByRole("heading", { level: 1, name: "Confirmed" })).toBeVisible();
  await guest.close();
});

async function guestCheckout(page: Page, opts: { email: string; phone: string; password?: string }) {
  await page.goto("/product/dual-tooth-comb");
  await page.getByRole("button", { name: /add to cart/i }).first().click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("drbeepys_cart") || "[]").length)).toBe(1);
  await page.goto("/checkout");
  await page.locator("#ck-name").fill("E2E Guest");
  await page.locator("#ck-email").fill(opts.email);
  await page.locator("#ck-phone").fill(opts.phone);
  await page.locator("#ck-line1").fill("5 Guest Lane, Testville");
  await page.locator("#ck-city").fill("Chennai");
  await page.locator("#ck-state").selectOption("Tamil Nadu");
  await page.locator("#ck-pincode").fill("600001");
  if (opts.password) {
    await page.getByTestId("ck-create-account").check();
    await page.locator("#ck-password").fill(opts.password);
  }
  await page.getByRole("radio", { name: /cash on delivery/i }).click();
  await page.getByRole("button", { name: /place order \((cod|cash on delivery)\)|create account & place order/i }).click();
  await expect(page.getByText("Order placed").first()).toBeVisible({ timeout: 30_000 });
}

test("guest checkout needs no account, and a returning guest is not asked to log in", async ({ browser }) => {
  const email = `e2e-guest-${run}@example.test`;
  const phone = `8${String(Date.now()).slice(-9)}`;

  const first = await browser.newContext();
  await guestCheckout(await first.newPage(), { email, phone });
  await first.close();
  // A password-less record is kept for the order, but it is not an account
  const [rec] = await db<{ password: string }>("SELECT password FROM customers WHERE LOWER(email) = $1", [email]);
  expect(rec?.password || "").toBe("");

  // Same email and phone again, still no account: no login prompt, the order goes through
  const second = await browser.newContext();
  const page = await second.newPage();
  await guestCheckout(page, { email, phone });
  await second.close();
  const count = await db<{ id: string }>("SELECT id FROM orders WHERE LOWER(customer_email) = $1", [email]);
  expect(count.length).toBe(2);
});

test("a shopper who opts in gets an account with a password", async ({ browser }) => {
  const email = `e2e-member-${run}@example.test`;
  const ctx = await browser.newContext();
  await guestCheckout(await ctx.newPage(), { email, phone: `7${String(Date.now()).slice(-9)}`, password: "e2e-Member-pass-1" });
  await ctx.close();
  const [rec] = await db<{ password: string }>("SELECT password FROM customers WHERE LOWER(email) = $1", [email]);
  expect((rec?.password || "").length).toBeGreaterThan(20);
});

test("order staff cannot open store settings", async ({ page }) => {
  await adminLogin(page, E2E.staffEmail);
  await page.goto("/admin/settings");
  await expect(page).toHaveURL(/\/admin\/dashboard\?denied=1/);
  expect((await page.request.put("/api/settings", { data: { storeName: "x" } })).status()).toBe(403);
});

test("an admin product edit shows on the storefront immediately", async ({ page, browser }) => {
  await adminLogin(page, E2E.ownerEmail);
  const shopper = await (await browser.newContext()).newPage();
  await shopper.goto("/product/dual-tooth-comb"); // warms the catalogue cache
  const original = (await shopper.getByRole("heading", { level: 1 }).innerText()).trim();

  const marker = `E2E Comb ${Date.now().toString(36)}`;
  const res = await page.request.put("/api/products", { data: { id: E2E.productId, displayName: marker } });
  expect(res.ok()).toBe(true);
  try {
    await shopper.reload();
    await expect(shopper.getByRole("heading", { level: 1 })).toHaveText(marker);
  } finally {
    await page.request.put("/api/products", { data: { id: E2E.productId, displayName: original } });
  }
});
