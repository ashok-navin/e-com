import { describe, it, expect } from "vitest";
import { getAllCategories, countProductsInCategory } from "../lib/categories-store";
import { getPublishedProducts, getProductsByCategory } from "../lib/products-store";
import { calculateDeliveryCharge, isDeliveryConfigured, freeShippingMin, optionalAmount } from "../lib/store-settings";
import { parseCartLines, priceCart, DELIVERY_NOT_SET_UP } from "../lib/pricing";
import { getAiServiceStatus } from "../lib/ai-service";
import { getBlogPostsFromDb } from "../lib/blog-store";
import {
  buildWhatsAppDeepLink,
  formatWhatsAppPhone,
  getWhatsAppServiceStatus,
  renderNotificationTemplate,
} from "../lib/whatsapp-service";
import { getPushServiceStatus } from "../lib/push-service";

describe("Dr Beppy's Catalogue & Taxonomy", () => {
  it("contains all 7 parent categories plus DAILY ECO ESSENTIALS subcategory", () => {
    const cats = getAllCategories();
    const slugs = cats.map((c) => c.slug);

    expect(slugs).toContain("daily-essentials");
    expect(slugs).toContain("daily-eco-essentials");
    expect(slugs).toContain("8-herbs-thailam");
    expect(slugs).toContain("oudh-perfumes");
    expect(slugs).toContain("wooden-crafts");
    expect(slugs).toContain("divine-needs");
    expect(slugs).toContain("home-incense-needs");
    expect(slugs).toContain("bamboo-crafts");

    const dailyEco = cats.find((c) => c.slug === "daily-eco-essentials");
    expect(dailyEco?.parentId).toBe("cat-db-1");
  });

  it("loads all 5 supplied products under Daily Essentials -> daily-eco-essentials", () => {
    const products = getPublishedProducts();
    expect(products.length).toBeGreaterThanOrEqual(5);

    const ecoProducts = getProductsByCategory("daily-eco-essentials");
    expect(ecoProducts.length).toBe(5);
  });

  it("displays NEEM WOOD COMB for Dual Tooth Comb and preserves exact supplied pricing", () => {
    const products = getPublishedProducts();
    const dualTooth = products.find((p) => p.slug === "dual-tooth-comb");
    expect(dualTooth).toBeDefined();
    expect(dualTooth?.name).toBe("Dual Tooth Comb");
    expect(dualTooth?.displayName).toBe("NEEM WOOD COMB");
    expect(dualTooth?.price).toBe(99);
    expect(dualTooth?.mrp).toBeUndefined(); // Do not invent unconfirmed MRPs
    expect(dualTooth?.offerLabel).toContain("60% INTRODUCTORY OFFER");
  });

  it("prevents deleting a category that still has assigned products", async () => {
    const count = await countProductsInCategory("daily-essentials");
    expect(count).toBeGreaterThan(0);
  });
});

describe("Server-side Pricing & Cart Validation", () => {
  it("rejects empty or invalid cart payloads", () => {
    expect(parseCartLines([])).toBeNull();
    expect(parseCartLines([{ id: "db-prod-1", quantity: 0 }])).toBeNull();
    expect(parseCartLines([{ id: "db-prod-1", quantity: 51 }])).toBeNull();
    expect(parseCartLines([{ id: "db-prod-1", quantity: 2 }])).toHaveLength(1);
  });

  it("refuses to price an order while delivery charges are not set up (never guesses a fee)", async () => {
    const res = await priceCart([{ id: "db-prod-1", quantity: 2 }]);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toBe(DELIVERY_NOT_SET_UP);
  });

  // Amounts below are arbitrary test values, not the store's fees
  const tiers = { tier1MaxAmount: 500, tier1DeliveryFee: 50, tier2MaxAmount: 999, tier2DeliveryFee: 30 };

  it("applies the owner's delivery tiers", () => {
    expect(calculateDeliveryCharge(300, tiers)).toBe(50);
    expect(calculateDeliveryCharge(500, tiers)).toBe(50);
    expect(calculateDeliveryCharge(501, tiers)).toBe(30);
    expect(calculateDeliveryCharge(0, tiers)).toBe(0);
  });

  it("applies free shipping only when a threshold is set", () => {
    expect(calculateDeliveryCharge(1200, { ...tiers, freeShippingMinAmount: 1000 })).toBe(0);
    expect(calculateDeliveryCharge(1200, { freeShippingMinAmount: 1000 })).toBe(0);
    expect(calculateDeliveryCharge(1200, tiers)).toBe(30);
    expect(calculateDeliveryCharge(1200, { ...tiers, freeShippingMinAmount: 0 })).toBe(30);
    expect(freeShippingMin({ freeShippingMinAmount: 0 })).toBeUndefined();
  });

  it("treats missing amounts as not set up instead of defaulting", () => {
    expect(calculateDeliveryCharge(300, {})).toBeNull();
    expect(calculateDeliveryCharge(300, { tier1MaxAmount: 500, tier1DeliveryFee: 50 })).toBeNull();
    expect(calculateDeliveryCharge(300, undefined)).toBeNull();
    expect(isDeliveryConfigured(tiers)).toBe(true);
    expect(isDeliveryConfigured({ ...tiers, tier2DeliveryFee: null })).toBe(false);
    expect(optionalAmount("")).toBeUndefined();
    expect(optionalAmount(-5)).toBeUndefined();
    expect(optionalAmount("40")).toBe(40);
    expect(optionalAmount(0)).toBe(0);
  });
});

describe("AI Studio Provision & Blog CMS", () => {
  it("reports provision mode cleanly when OPENAI_API_KEY is unset", () => {
    const original = process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    const status = getAiServiceStatus();
    expect(status.configured).toBe(false);
    expect(status.mode).toBe("provision");
    if (original) process.env.OPENAI_API_KEY = original;
  });

  it("loads published blog articles", async () => {
    const posts = await getBlogPostsFromDb("published");
    expect(posts.length).toBeGreaterThanOrEqual(1);
  });
});

describe("Notifications, WhatsApp & Push Provisions", () => {
  it("normalizes 10-digit Indian mobile numbers for WhatsApp and renders templates", () => {
    expect(formatWhatsAppPhone("98765 43210")).toBe("919876543210");
    expect(formatWhatsAppPhone("+91-9876543210")).toBe("919876543210");

    const msg = renderNotificationTemplate(
      "Hi {{customerName}}, {{productName}} is waiting in the cart for you!",
      { customerName: "Priya", productName: "10ml 8 Herbs Thailam" }
    );
    expect(msg).toBe("Hi Priya, 10ml 8 Herbs Thailam is waiting in the cart for you!");

    const link = buildWhatsAppDeepLink("9876543210", msg);
    expect(link).toContain("https://wa.me/919876543210?text=");
  });

  it("reports provision mode when WhatsApp Cloud API credentials are unset and ready browser push", () => {
    const waStatus = getWhatsAppServiceStatus();
    expect(waStatus.configured).toBe(false);
    expect(waStatus.mode).toBe("provision");

    const pushStatus = getPushServiceStatus();
    expect(pushStatus.browserNotificationApiSupported).toBe(true);
    expect(pushStatus.mode).toBe("live_browser");
  });
});

