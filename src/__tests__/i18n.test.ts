import { describe, expect, it } from "vitest";
import { en } from "@/lib/i18n/en";
import { ta } from "@/lib/i18n/ta";
import { makeT, normalizeLocale, translate, translateMessage, type MessageKey } from "@/lib/i18n/core";
import { buildPageMetadata, type PageMetaOptions } from "@/lib/i18n/page-meta";
import { SITE_CONFIG } from "@/lib/site-config";

const enKeys = Object.keys(en).sort();
const taKeys = Object.keys(ta).sort();

/** Keys whose Tamil value is allowed to equal the English one (brand names, payment brands). */
const SAME_AS_ENGLISH = new Set<string>(["pay.upi", "home.slideOf"]);

const TAMIL_LETTER = /[஀-௿]/;

/** {placeholders} used by a string, sorted. */
const vars = (s: string) => (s.match(/\{\w+\}/g) || []).sort().join(",");

describe("i18n catalogues", () => {
  it("has exactly the same keys in en.ts and ta.ts", () => {
    expect(taKeys.filter((k) => !enKeys.includes(k))).toEqual([]);
    expect(enKeys.filter((k) => !taKeys.includes(k))).toEqual([]);
  });

  it("has no empty values", () => {
    for (const k of enKeys) {
      expect(en[k as MessageKey].trim(), `en ${k}`).not.toBe("");
      expect(ta[k as MessageKey].trim(), `ta ${k}`).not.toBe("");
    }
  });

  it("translates every key (Tamil differs from English, contains Tamil letters) except the allowlist", () => {
    const offenders: string[] = [];
    for (const k of enKeys) {
      const e = en[k as MessageKey];
      const t = ta[k as MessageKey];
      if (SAME_AS_ENGLISH.has(k)) continue;
      if (t === e || !TAMIL_LETTER.test(t)) offenders.push(k);
    }
    expect(offenders).toEqual([]);
  });

  it("keeps the same {placeholders} in both languages", () => {
    for (const k of enKeys) expect(vars(ta[k as MessageKey]), k).toBe(vars(en[k as MessageKey]));
  });

  it("gives equal Tamil to equal English text (reverse lookup is unambiguous)", () => {
    const seen = new Map<string, string>();
    for (const k of enKeys) {
      const e = en[k as MessageKey];
      const prev = seen.get(e);
      if (prev !== undefined) expect(ta[k as MessageKey], `${k} vs duplicate English text`).toBe(prev);
      else seen.set(e, ta[k as MessageKey]);
    }
  });
});

describe("translate()", () => {
  it("returns English and Tamil text and fills {vars}", () => {
    expect(translate("en", "announce.freeShip", { amount: 499 })).toBe("Free Shipping on Orders Above ₹499");
    expect(translate("ta", "announce.freeShip", { amount: 499 })).toContain("₹499");
    expect(translate("ta", "nav.shop")).toBe(ta["nav.shop"]);
  });

  it("falls back to English when the Tamil value is missing or empty", () => {
    const original = ta["nav.shop"];
    const mutable = ta as unknown as Record<string, string>;
    try {
      mutable["nav.shop"] = "";
      expect(translate("ta", "nav.shop")).toBe(en["nav.shop"]);
      delete mutable["nav.shop"];
      expect(translate("ta", "nav.shop")).toBe(en["nav.shop"]);
    } finally {
      mutable["nav.shop"] = original;
    }
  });

  it("returns the key for an unknown key and leaves unknown {vars} alone", () => {
    expect(translate("en", "no.such.key" as MessageKey)).toBe("no.such.key");
    expect(translate("en", "announce.freeShip")).toBe("Free Shipping on Orders Above ₹{amount}");
  });

  it("normalizes the cookie value (anything but ta is English)", () => {
    expect(normalizeLocale("ta")).toBe("ta");
    expect(normalizeLocale("en")).toBe("en");
    expect(normalizeLocale("fr")).toBe("en");
    expect(normalizeLocale(undefined)).toBe("en");
    expect(makeT("ta")("nav.cart")).toBe(ta["nav.cart"]);
  });

  it("translates known fixed English messages and leaves unknown text alone", () => {
    expect(translateMessage("ta", "Please enter your 6-digit PIN code.")).toBe(ta["err.pin"]);
    expect(translateMessage("ta", "Something the server invented")).toBe("Something the server invented");
    expect(translateMessage("en", "Please enter your 6-digit PIN code.")).toBe("Please enter your 6-digit PIN code.");
  });
});

describe("page title / description / Open Graph", () => {
  const pages: Record<string, PageMetaOptions> = {
    shop: { title: "meta.shop.title", description: "meta.shop.desc", path: "/shop", ogTitle: "meta.shop.ogTitle", ogDescription: "meta.shop.ogDesc" },
    category: { title: "meta.cat.title", description: "meta.cat.desc", path: "/category", ogTitle: "meta.cat.ogTitle", ogDescription: "meta.cat.ogDesc" },
    cart: { title: "meta.cart.title", description: "meta.cart.desc", inheritOg: true },
    checkout: { title: "meta.checkout.title", description: "meta.checkout.desc", inheritOg: true },
    login: { title: "meta.login.title", description: "meta.login.desc", path: "/login", ogDescription: "meta.login.ogDesc" },
    contact: { title: "footer.contactUs", description: "meta.contact.desc", path: "/contact", inheritOg: true },
    wishlist: { title: "meta.wishlist.title", description: "meta.wishlist.desc", inheritOg: true },
    about: { title: "footer.about_us", description: "meta.about.desc", path: "/about", inheritOg: true },
    faq: { title: "meta.faq.title", description: "meta.faq.desc", path: "/faq", inheritOg: true },
    wholesale: { title: "meta.wholesale.title", description: "meta.wholesale.desc", path: "/wholesale", inheritOg: true },
    blog: { title: "footer.blog", description: "meta.blog.desc", path: "/blog", inheritOg: true },
    account: { title: "meta.account.title", description: "meta.account.desc", inheritOg: true },
  };

  it.each(Object.entries(pages))("%s: Tamil title and description differ from English and contain Tamil letters", (_name, opts) => {
    const en = buildPageMetadata("en", makeT("en"), opts);
    const ta = buildPageMetadata("ta", makeT("ta"), opts);
    expect(ta.title).not.toBe(en.title);
    expect(String(ta.title)).toMatch(TAMIL_LETTER);
    if (opts.description) {
      expect(ta.description).not.toBe(en.description);
      expect(String(ta.description)).toMatch(TAMIL_LETTER);
      expect(ta.openGraph?.description).toMatch(TAMIL_LETTER);
    }
    expect(String(ta.openGraph?.title)).toMatch(TAMIL_LETTER);
  });

  it("keeps canonical URLs and OG images the same in both languages", () => {
    for (const opts of Object.values(pages)) {
      const en = buildPageMetadata("en", makeT("en"), opts);
      const ta = buildPageMetadata("ta", makeT("ta"), opts);
      expect(ta.alternates?.canonical).toEqual(en.alternates?.canonical);
      if (opts.path) expect(ta.alternates?.canonical).toBe(`${SITE_CONFIG.url}${opts.path}`);
      expect(ta.openGraph?.images).toBeDefined();
      if (en.openGraph) expect(ta.openGraph?.images).toEqual(en.openGraph.images);
    }
  });

  it("does not change the English output: pages that had no Open Graph block still inherit the site default", () => {
    expect(buildPageMetadata("en", makeT("en"), pages.cart).openGraph).toBeUndefined();
    expect(buildPageMetadata("en", makeT("en"), pages.shop).openGraph?.title).toBe("Shop | Dr Beppy's");
    expect(buildPageMetadata("en", makeT("en"), pages.login).openGraph?.title).toBe("Login to Your Account | Dr Beppy's");
    expect(buildPageMetadata("en", makeT("en"), pages.shop).openGraph).toMatchObject({ locale: "en_IN" });
    expect(buildPageMetadata("ta", makeT("ta"), pages.shop).openGraph).toMatchObject({ locale: "ta_IN" });
  });

  it("keeps the brand name exactly Dr Beppy's in Tamil text", () => {
    for (const k of enKeys.filter((x) => x.startsWith("meta.") || x.startsWith("acc.") || x.startsWith("ws."))) {
      const e = en[k as MessageKey];
      if (/Dr Beppy/.test(e)) expect(ta[k as MessageKey], k).toContain("Dr Beppy's");
    }
  });
});

describe("wholesale form text", () => {
  it("has both languages for the sample checkbox and the quantity note", () => {
    for (const k of ["ws.sample", "ws.sampleHint", "ws.sampleYes", "ws.qtyNoteLabel", "ws.qtyNoteHint", "ws.noteLabel"] as MessageKey[]) {
      expect(en[k]).toBeTruthy();
      expect(ta[k]).toMatch(TAMIL_LETTER);
    }
    expect(en["ws.sample"]).toBe("I would like a sample");
  });

  it("invents no minimum order quantity, price tier or promise in the new text", () => {
    const text = ["ws.sample", "ws.sampleHint", "ws.qtyNoteLabel", "ws.qtyNoteHint", "ws.qtyNotePh"].map((k) => en[k as MessageKey]).join(" ");
    expect(text).not.toMatch(/₹|\bMOQ\b|minimum|discount|free|guarantee|within \d+/i);
  });
});
