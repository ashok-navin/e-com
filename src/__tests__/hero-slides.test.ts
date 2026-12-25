import { describe, expect, it } from "vitest";
import { artworkAspect, imageQuality, isArtworkSlide, isLive, isStoredImage, safeInternalHref, sanitizeSlide } from "@/lib/hero-slide-rules";
import { hasPermission, requiredApiPermission, requiredPagePermission } from "@/lib/permissions";

const base = {
  desktopImage: "/uploads/hero/a.webp",
  desktopWidth: 2400,
  desktopHeight: 1000,
  altText: "Thailam bottles on a wooden table",
};

describe("hero slide image quality", () => {
  it("refuses images below the minimum, warns between minimum and recommended", () => {
    expect(imageQuality("desktop", 1000, 400).level).toBe("too_small");
    expect(imageQuality("desktop", 1600, 900).level).toBe("soft");
    expect(imageQuality("desktop", 2400, 1000).level).toBe("good");
    expect(imageQuality("mobile", 600, 900).ok).toBe(false);
    expect(imageQuality("mobile", 1080, 1350).level).toBe("good");
  });
});

describe("hero slide links and images", () => {
  it("allows only internal paths", () => {
    expect(safeInternalHref("/category/neem-combs")).toBe("/category/neem-combs");
    expect(safeInternalHref("/shop?cat=oil#top")).toBe("/shop?cat=oil#top");
    expect(safeInternalHref("https://evil.example")).toBeUndefined();
    expect(safeInternalHref("//evil.example")).toBeUndefined();
    expect(safeInternalHref("javascript:alert(1)")).toBeUndefined();
    expect(safeInternalHref("/a b")).toBeUndefined();
  });
  it("accepts only stored uploads", () => {
    expect(isStoredImage("/uploads/hero/x.webp")).toBe(true);
    expect(isStoredImage("/uploads/../secret.png")).toBe(false);
    expect(isStoredImage("https://cdn.example/x.webp")).toBe(false);
    expect(isStoredImage("/uploads/hero/x.svg")).toBe(false);
  });
});

describe("sanitizeSlide", () => {
  it("accepts a valid slide and normalises fields", () => {
    const r = sanitizeSlide({ ...base, heading: "  Pure   Thailam ", focalX: 140, focalY: "30", textPosition: "weird", ctaLabel: "Shop", ctaHref: "/shop" });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.slide.heading).toBe("Pure Thailam");
    expect(r.slide.focalX).toBe(100);
    expect(r.slide.focalY).toBe(30);
    expect(r.slide.textPosition).toBe("left");
    expect(r.slide.textTheme).toBe("light");
    expect(r.slide.isActive).toBe(true);
    expect(r.slide.ctaHref).toBe("/shop");
  });
  it("rejects missing image, missing alt text, tiny images and external links", () => {
    expect(sanitizeSlide({ ...base, desktopImage: "x" }).ok).toBe(false);
    expect(sanitizeSlide({ ...base, altText: "   " }).ok).toBe(false);
    expect(sanitizeSlide({ ...base, desktopWidth: 800, desktopHeight: 300 }).ok).toBe(false);
    expect(sanitizeSlide({ ...base, ctaLabel: "Go", ctaHref: "https://evil.example" }).ok).toBe(false);
    expect(sanitizeSlide({ ...base, mobileImage: "/uploads/hero/m.webp", mobileWidth: 300, mobileHeight: 300 }).ok).toBe(false);
    expect(sanitizeSlide(null).ok).toBe(false);
  });
  it("keeps a link without a label (whole banner clickable) and rejects an end before the start", () => {
    const r = sanitizeSlide({ ...base, ctaHref: "/shop" });
    expect(r.ok && r.slide.ctaHref).toBe("/shop");
    expect(r.ok && r.slide.ctaLabel).toBeUndefined();
    const bad = sanitizeSlide({ ...base, ctaHref: "https://evil.example" });
    expect(bad.ok && bad.slide.ctaHref).toBeUndefined();
    expect(sanitizeSlide({ ...base, startsAt: "2026-12-10T00:00:00Z", endsAt: "2026-12-01T00:00:00Z" }).ok).toBe(false);
  });
});

describe("isLive", () => {
  const now = Date.parse("2026-12-03T12:00:00Z");
  it("respects the switch and the schedule", () => {
    expect(isLive({ isActive: true }, now)).toBe(true);
    expect(isLive({ isActive: false }, now)).toBe(false);
    expect(isLive({ isActive: true, startsAt: "2026-12-04T00:00:00Z" }, now)).toBe(false);
    expect(isLive({ isActive: true, endsAt: "2026-12-03T11:00:00Z" }, now)).toBe(false);
    expect(isLive({ isActive: true, startsAt: "2026-12-01T00:00:00Z", endsAt: "2026-12-31T00:00:00Z" }, now)).toBe(true);
  });
});

describe("hero slides permissions", () => {
  it("needs content.manage for the API and the admin page", () => {
    for (const m of ["GET", "POST", "PUT", "PATCH", "DELETE"]) expect(requiredApiPermission("/api/admin/hero-slides", m)).toBe("content.manage");
    expect(requiredApiPermission("/api/admin/hero-slides/upload", "POST")).toBe("content.manage");
    expect(requiredPagePermission("/admin/hero-slides")).toBe("content.manage");
    expect(hasPermission("content_editor", "content.manage")).toBe(true);
    expect(hasPermission("order_staff", "content.manage")).toBe(false);
  });
});

describe("finished-artwork banners", () => {
  const slide = (o: Record<string, unknown> = {}) =>
    ({ id: 1, desktopImage: "/uploads/hero/a.webp", desktopWidth: 1600, desktopHeight: 900, altText: "a", focalX: 50, focalY: 50, textTheme: "light", textPosition: "left", sortOrder: 0, isActive: true, ...o }) as Parameters<typeof artworkAspect>[0][number];
  it("treats a slide with no overlay text as artwork", () => {
    expect(isArtworkSlide(slide())).toBe(true);
    expect(isArtworkSlide(slide({ ctaHref: "/shop" }))).toBe(true);
    expect(isArtworkSlide(slide({ heading: "Hi" }))).toBe(false);
    expect(isArtworkSlide(slide({ ctaLabel: "Shop" }))).toBe(false);
  });
  it("uses the first banner's shape, and the mobile image's shape on phones", () => {
    expect(artworkAspect([slide(), slide({ id: 2 })])).toEqual({ desktop: 1.7778, mobile: 1.7778 });
    expect(artworkAspect([slide({ mobileImage: "/uploads/hero/m.webp", mobileWidth: 1080, mobileHeight: 1350 })])).toEqual({ desktop: 1.7778, mobile: 0.8 });
  });
  it("falls back to the full-bleed frame when any slide has overlay text", () => {
    expect(artworkAspect([slide(), slide({ id: 2, subtitle: "x" })])).toBeNull();
    expect(artworkAspect([])).toBeNull();
  });
});
