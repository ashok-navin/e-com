import { expect, test } from "@playwright/test";
import { en } from "../src/lib/i18n/en";
import { ta } from "../src/lib/i18n/ta";

/** Language switch: the toggle changes visible text and <html lang>, and a guest Cash-on-Delivery order still works in Tamil. */
const run = Date.now().toString(36);

test("the language toggle switches header text and html lang, and the choice sticks", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  const nav = page.locator("header");
  await expect(nav.getByRole("button", { name: en["nav.search"], exact: true })).toBeVisible();

  const toggle = page.getByTestId("lang-ta").first();
  if (!(await toggle.isVisible())) await page.getByRole("button", { name: en["nav.menuOpen"] }).click();
  await page.getByTestId("lang-ta").and(page.locator(":visible")).first().click();

  await expect(page.locator("html")).toHaveAttribute("lang", "ta");
  await expect(nav.getByRole("button", { name: ta["nav.search"], exact: true })).toBeVisible();
  expect((await page.context().cookies()).find((c) => c.name === "drbeepys_lang")?.value).toBe("ta");

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "ta");

  // and back to English (on a phone the toggle lives in the menu)
  if (!(await page.getByTestId("lang-en").first().isVisible())) await page.getByRole("button", { name: ta["nav.menuOpen"] }).click();
  await page.getByTestId("lang-en").and(page.locator(":visible")).first().click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("a guest places a Cash on Delivery order with the interface in Tamil", async ({ browser, baseURL }) => {
  test.skip(test.info().project.name !== "desktop", "one order per run is enough");
  const ctx = await browser.newContext();
  await ctx.addCookies([{ name: "drbeepys_lang", value: "ta", url: baseURL! }]);
  const page = await ctx.newPage();

  await page.goto("/product/dual-tooth-comb");
  await expect(page.locator("html")).toHaveAttribute("lang", "ta");
  await page.getByRole("button", { name: new RegExp(ta["c.addToCart"]) }).first().click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("drbeepys_cart") || "[]").length)).toBe(1);

  await page.goto("/checkout");
  await page.locator("#ck-name").fill("E2E Tamil Guest");
  await page.locator("#ck-email").fill(`e2e-ta-${run}@example.test`);
  await page.locator("#ck-phone").fill(`6${String(Date.now()).slice(-9)}`);
  await page.locator("#ck-line1").fill("5 Guest Lane, Testville");
  await page.locator("#ck-city").fill("Chennai");
  await page.locator("#ck-state").selectOption("Tamil Nadu");
  await page.locator("#ck-pincode").fill("600001");
  await expect(page.locator("#ck-password")).toHaveCount(0);
  await page.getByRole("radio", { name: ta["pay.cod"] }).click();
  await page.getByRole("button", { name: ta["ck.btnCod"].split("{amount}")[0].trim().slice(0, 12), exact: false }).click();
  await expect(page.getByText(ta["ck.placed"]).first()).toBeVisible({ timeout: 30_000 });
  await ctx.close();
});

test("the page title and meta description are in Tamil when the language is Tamil", async ({ browser, baseURL }) => {
  const titleOf = async (lang: "en" | "ta", path: string) => {
    const ctx = await browser.newContext();
    if (lang === "ta") await ctx.addCookies([{ name: "drbeepys_lang", value: "ta", url: baseURL! }]);
    const page = await ctx.newPage();
    await page.goto(path);
    const out = {
      title: await page.evaluate(() => document.title),
      description: await page.locator('meta[name="description"]').getAttribute("content"),
      ogTitle: await page.locator('meta[property="og:title"]').getAttribute("content"),
      ogLocale: await page.locator('meta[property="og:locale"]').getAttribute("content"),
      canonical: await page.locator('link[rel="canonical"]').getAttribute("href"),
      ogImage: await page.locator('meta[property="og:image"]').first().getAttribute("content"),
    };
    await ctx.close();
    return out;
  };

  const homeEn = await titleOf("en", "/");
  const homeTa = await titleOf("ta", "/");
  expect(homeEn.title).toContain("Dr Beppy's");
  expect(homeTa.title).not.toBe(homeEn.title);
  expect(homeTa.title).toContain("Dr Beppy's");
  expect(homeTa.title).toContain(ta["meta.site.tagline"]);
  expect(homeTa.description).toBe(ta["meta.site.desc"]);
  expect(homeTa.ogLocale).toBe("ta_IN");
  expect(homeTa.ogImage).toBe(homeEn.ogImage);
  expect(homeTa.canonical).toBe(homeEn.canonical);

  const shopEn = await titleOf("en", "/shop");
  const shopTa = await titleOf("ta", "/shop");
  expect(shopEn.title).toBe(`${en["meta.shop.title"]} | Dr Beppy's`);
  expect(shopTa.title).toBe(`${ta["meta.shop.title"]} | Dr Beppy's`);
  expect(shopTa.ogTitle).toBe(ta["meta.shop.ogTitle"]);
  expect(shopTa.canonical).toBe(shopEn.canonical);
});

test("the wholesale enquiry takes the optional sample box and quantity note, in Tamil", async ({ browser, baseURL }) => {
  const ctx = await browser.newContext();
  await ctx.addCookies([{ name: "drbeepys_lang", value: "ta", url: baseURL! }]);
  const page = await ctx.newPage();
  let sent: Record<string, unknown> | null = null;
  page.on("request", (r) => {
    if (r.url().endsWith("/api/wholesale") && r.method() === "POST") sent = r.postDataJSON();
  });
  await page.goto("/wholesale");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ta["nav.wholesale"]);
  await page.locator("#ws-other").first().fill("Neem wood comb");
  await page.getByRole("radio", { name: ta["ws.q2"] }).click();
  await page.getByLabel(ta["ws.qtyNoteLabel"]).fill("about 250 pieces");
  await page.getByLabel(ta["ws.sample"]).check();
  await page.getByRole("button", { name: ta["ws.continue"] }).click();
  await page.locator("#ws-name").fill("E2E Wholesale Buyer");
  await page.locator("#ws-email").fill(`e2e-ws-${run}@example.test`);
  await page.getByRole("button", { name: ta["ws.continue"] }).click();
  await page.getByRole("button", { name: ta["ws.sendEnquiry"] }).click();
  await expect(page.getByText(ta["ws.thanks"])).toBeVisible({ timeout: 30_000 });
  expect(sent).toMatchObject({ quantityRange: "100 – 500 units", quantityNote: "about 250 pieces", sampleRequested: true });
  await ctx.close();
});
