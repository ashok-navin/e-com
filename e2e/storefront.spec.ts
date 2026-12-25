import { expect, test, type Page } from "@playwright/test";

/** Console errors that are expected for a signed-out visitor (session checks answer 401). */
const EXPECTED_ERRORS = [/401 \(Unauthorized\)/, /Failed to load resource.*\/api\/customers\/me/];

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !EXPECTED_ERRORS.some((r) => r.test(m.text()))) errors.push(m.text());
  });
  return errors;
}

async function noHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, "page scrolls sideways").toBeLessThanOrEqual(1);
}

test.describe("Storefront", () => {
  test("a category with no published products is not linked from the home page, but its URL still opens", async ({ page, request }) => {
    // Seeded e2e data: oudh-perfumes has no products, daily-essentials has the test product
    await page.goto("/");
    await expect(page.locator('a[href="/category/daily-essentials"]').first()).toBeAttached();
    await expect(page.locator('a[href="/category/oudh-perfumes"]')).toHaveCount(0);
    expect((await request.get("/category/oudh-perfumes")).status()).toBe(200);
  });

  test("home, shop and product pages render without errors", async ({ page }) => {
    const errors = watchErrors(page);
    for (const path of ["/", "/shop", "/category", "/about", "/faq"]) {
      const res = await page.goto(path);
      expect(res?.status(), path).toBeLessThan(400);
      // exactly one main landmark per page
      await expect(page.getByRole("main")).toHaveCount(1);
      await noHorizontalOverflow(page);
    }
    expect(errors).toEqual([]);
  });

  test("a shopper can find a product, add it to the cart and reach checkout", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/product/dual-tooth-comb");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await noHorizontalOverflow(page);

    const addToCart = page.getByRole("button", { name: /add to cart/i }).first();
    await expect(addToCart).toBeEnabled();
    await addToCart.click();
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("drbeepys_cart") || "[]").length)).toBe(1);

    await page.goto("/cart");
    await expect(page.getByText(/dual tooth comb|neem wood comb/i).filter({ visible: true }).first()).toBeVisible();
    await noHorizontalOverflow(page);

    await page.goto("/checkout");
    await expect(page.getByLabel(/full name/i).first()).toBeVisible();
    await noHorizontalOverflow(page);
    expect(errors).toEqual([]);
  });

  test("unknown products and categories return a real 404", async ({ page, request }) => {
    const bot = await request.get("/product/this-product-does-not-exist", {
      headers: { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" },
    });
    expect(bot.status()).toBe(404);
    expect((await request.get("/category/this-category-does-not-exist")).status()).toBe(404);
    expect((await request.get("/this-page-does-not-exist")).status()).toBe(404);
    const res = await page.goto("/product/this-product-does-not-exist");
    expect(res?.status()).toBe(404);
    await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(1);
  });
});

test.describe("Security", () => {
  test("pages carry the security headers", async ({ request }) => {
    const res = await request.get("/");
    const h = res.headers();
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["strict-transport-security"]).toContain("max-age=");
  });

  test("admin APIs and pages need a session", async ({ request, page }) => {
    for (const url of ["/api/admin/notifications", "/api/admin/users", "/api/admin/audit"]) {
      expect((await request.get(url)).status(), url).toBe(401);
    }
    expect((await request.delete("/api/orders?id=x")).status()).toBe(401);
    await page.goto("/admin/orders");
    await expect(page).toHaveURL(/\/admin\/login/);
  });
});
