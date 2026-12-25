import { expect, test, type Page } from "@playwright/test";
import { E2E } from "./global-setup";
import { ta } from "../src/lib/i18n/ta";

/**
 * Tamil product content: the store owner enters a Tamil name; shoppers who chose Tamil see it, English shoppers
 * do not. The sample text is borrowed from the existing interface dictionary (never typed in by this test) and
 * is removed again afterwards.
 */
const SAMPLE = Object.values(ta).filter((v): v is string => typeof v === "string" && !v.includes("{")).sort((a, b) => b.length - a.length)[2];
const SAMPLE_DESC = Object.values(ta).filter((v): v is string => typeof v === "string" && !v.includes("{")).sort((a, b) => b.length - a.length)[0];

async function adminLogin(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(E2E.ownerEmail);
  await page.getByLabel("Password").fill(process.env.E2E_ADMIN_PASSWORD!);
  await page.getByRole("button", { name: /sign in|log in/i }).click();
  await expect(page).toHaveURL(/\/admin\/(dashboard|orders|$)/);
}

test("a Tamil name set by the admin shows in Tamil on the shop card and product page, English is unchanged", async ({ page, browser, baseURL }) => {
  expect(SAMPLE.length).toBeGreaterThan(10);
  await adminLogin(page);

  // English name as it is now
  const en = await (await browser.newContext()).newPage();
  await en.goto("/product/dual-tooth-comb");
  const englishName = (await en.getByRole("heading", { level: 1 }).innerText()).trim();

  const res = await page.request.put("/api/products", { data: { id: E2E.productId, nameTa: SAMPLE, descriptionTa: SAMPLE_DESC } });
  expect(res.ok()).toBe(true);
  try {
    // Tamil shopper
    const ctx = await browser.newContext();
    await ctx.addCookies([{ name: "drbeepys_lang", value: "ta", url: baseURL! }]);
    const tamil = await ctx.newPage();
    await tamil.goto("/shop");
    await expect(tamil.locator("html")).toHaveAttribute("lang", "ta");
    const card = tamil.locator("h3", { hasText: SAMPLE }).first();
    await expect(card).toBeVisible();
    expect(await tamil.getByText(englishName, { exact: true }).count()).toBe(0);

    await tamil.goto("/product/dual-tooth-comb");
    await expect(tamil.getByRole("heading", { level: 1 })).toHaveText(SAMPLE);
    await expect(tamil.getByText(SAMPLE_DESC, { exact: true }).first()).toBeVisible();

    // English shopper still sees English
    await en.reload();
    await expect(en.getByRole("heading", { level: 1 })).toHaveText(englishName);
    await en.goto("/shop");
    await expect(en.locator("h3", { hasText: englishName }).first()).toBeVisible();
    expect(await en.getByText(SAMPLE, { exact: true }).count()).toBe(0);

    // Tamil search matches the Tamil name
    await tamil.goto(`/shop?q=${encodeURIComponent(SAMPLE.slice(0, 6))}`);
    await expect(tamil.locator("h3", { hasText: SAMPLE }).first()).toBeVisible();
    await ctx.close();
  } finally {
    await page.request.put("/api/products", { data: { id: E2E.productId, nameTa: "", descriptionTa: "" } });
  }

  // cleared again: Tamil shopper falls back to English
  const ctx2 = await browser.newContext();
  await ctx2.addCookies([{ name: "drbeepys_lang", value: "ta", url: baseURL! }]);
  const back = await ctx2.newPage();
  await back.goto("/product/dual-tooth-comb");
  await expect(back.getByRole("heading", { level: 1 })).toHaveText(englishName);
  await ctx2.close();
});
