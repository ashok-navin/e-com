import { blobUploadPath } from "./stored-image-url";

/**
 * Home hero slides: validation and quality rules (pure, unit-tested).
 * Images are never enlarged on the storefront; these sizes decide what admin is warned about.
 */

export interface HeroSlide {
  id: number;
  desktopImage: string;
  desktopWidth: number;
  desktopHeight: number;
  mobileImage?: string;
  mobileWidth?: number;
  mobileHeight?: number;
  altText: string;
  eyebrow?: string;
  heading?: string;
  subtitle?: string;
  ctaLabel?: string;
  ctaHref?: string;
  focalX: number;
  focalY: number;
  textTheme: "light" | "dark";
  textPosition: "left" | "center" | "right";
  sortOrder: number;
  isActive: boolean;
  startsAt?: string;
  endsAt?: string;
  updatedAt?: string;
}

/** Sharp on large high-density screens; anything smaller is shown with a warning (never enlarged). */
export const RECOMMENDED = { desktop: { width: 2400, height: 1000 }, mobile: { width: 1080, height: 1350 } };
/** Below this the image would look visibly soft on most screens, so it is refused. */
export const MINIMUM = { desktop: { width: 1200, height: 500 }, mobile: { width: 640, height: 640 } };
export const MAX_SLIDES = 8;

export type Variant = "desktop" | "mobile";

export function imageQuality(variant: Variant, width: number, height: number): { ok: boolean; level: "good" | "soft" | "too_small"; message: string } {
  const min = MINIMUM[variant];
  const rec = RECOMMENDED[variant];
  if (width < min.width || height < min.height) {
    return { ok: false, level: "too_small", message: `Too small for a ${variant} banner (${width}×${height}). Use at least ${min.width}×${min.height}.` };
  }
  if (width < rec.width) {
    return {
      ok: true,
      level: "soft",
      message: `${width}×${height} works, but will look slightly soft on large screens. ${rec.width}×${rec.height} or larger is recommended.`,
    };
  }
  return { ok: true, level: "good", message: `${width}×${height}: sharp on all screens.` };
}

const text = (v: unknown, max: number): string | undefined => {
  if (typeof v !== "string") return undefined;
  const t = v.replace(/\s+/g, " ").trim().slice(0, max);
  return t || undefined;
};
const pct = (v: unknown, fallback = 50) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : fallback;
};
const isoOrUndefined = (v: unknown): string | undefined => {
  if (typeof v !== "string" || !v.trim()) return undefined;
  const t = Date.parse(v);
  return Number.isFinite(t) ? new Date(t).toISOString() : undefined;
};

/** Only links inside this site (a path), so a banner can never send shoppers somewhere unexpected. */
export function safeInternalHref(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const href = v.trim();
  return /^\/(?!\/)[A-Za-z0-9\-._~/?#=&%]*$/.test(href) && href.length <= 300 ? href : undefined;
}

/** Stored images must be our own uploads (local "/uploads/…", "/images/…", or our Vercel Blob uploads). */
export function isStoredImage(v: unknown): v is string {
  if (typeof v !== "string" || v.includes("..")) return false;
  const p = blobUploadPath(v) ?? v;
  return /^\/(uploads|images)\/[A-Za-z0-9_\-./]+\.(webp|jpe?g|png|avif)$/i.test(p);
}

export type SlideInput = Omit<HeroSlide, "id" | "sortOrder" | "updatedAt">;

export function sanitizeSlide(raw: unknown): { ok: true; slide: SlideInput } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") return { ok: false, error: "Invalid slide." };
  const r = raw as Record<string, unknown>;
  if (!isStoredImage(r.desktopImage)) return { ok: false, error: "Upload a desktop image." };
  const dw = Number(r.desktopWidth), dh = Number(r.desktopHeight);
  const dq = imageQuality("desktop", dw, dh);
  if (!dq.ok) return { ok: false, error: dq.message };

  let mobile: Pick<SlideInput, "mobileImage" | "mobileWidth" | "mobileHeight"> = {};
  if (r.mobileImage) {
    if (!isStoredImage(r.mobileImage)) return { ok: false, error: "The mobile image is not valid." };
    const mw = Number(r.mobileWidth), mh = Number(r.mobileHeight);
    const mq = imageQuality("mobile", mw, mh);
    if (!mq.ok) return { ok: false, error: mq.message };
    mobile = { mobileImage: r.mobileImage, mobileWidth: mw, mobileHeight: mh };
  }

  const altText = text(r.altText, 200);
  if (!altText) return { ok: false, error: "Describe the image (alt text) for people using screen readers." };

  const ctaLabel = text(r.ctaLabel, 40);
  const ctaHref = safeInternalHref(r.ctaHref);
  if (ctaLabel && !ctaHref) return { ok: false, error: "The button needs a link inside the site, e.g. /category/neem-combs." };

  const startsAt = isoOrUndefined(r.startsAt);
  const endsAt = isoOrUndefined(r.endsAt);
  if (startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt)) return { ok: false, error: "The end date must be after the start date." };

  return {
    ok: true,
    slide: {
      desktopImage: r.desktopImage,
      desktopWidth: dw,
      desktopHeight: dh,
      ...mobile,
      altText,
      eyebrow: text(r.eyebrow, 60),
      heading: text(r.heading, 90),
      subtitle: text(r.subtitle, 180),
      ctaLabel: ctaHref ? ctaLabel : undefined,
      // A link without button text makes the whole banner clickable (for banners with their text in the image)
      ctaHref,
      focalX: pct(r.focalX),
      focalY: pct(r.focalY),
      textTheme: r.textTheme === "dark" ? "dark" : "light",
      textPosition: r.textPosition === "center" ? "center" : r.textPosition === "right" ? "right" : "left",
      isActive: r.isActive !== false,
      startsAt,
      endsAt,
    },
  };
}

/** The banner carries its own text and design (nothing is drawn over it). */
export function isArtworkSlide(s: Pick<HeroSlide, "eyebrow" | "heading" | "subtitle" | "ctaLabel">): boolean {
  return !(s.eyebrow || s.heading || s.subtitle || s.ctaLabel);
}

/**
 * When every slide is finished artwork, the slider takes the banner's own shape (width ÷ height) so
 * nothing printed on it is cut off. Returns null when any slide has overlay text (cinematic full-bleed frame).
 */
export function artworkAspect(slides: HeroSlide[]): { desktop: number; mobile: number } | null {
  if (slides.length === 0 || !slides.every(isArtworkSlide)) return null;
  const first = slides[0];
  const desktop = first.desktopWidth / first.desktopHeight;
  const mobile = first.mobileImage && first.mobileWidth && first.mobileHeight ? first.mobileWidth / first.mobileHeight : desktop;
  if (!Number.isFinite(desktop) || desktop <= 0 || !Number.isFinite(mobile) || mobile <= 0) return null;
  return { desktop: Math.round(desktop * 10000) / 10000, mobile: Math.round(mobile * 10000) / 10000 };
}

/** Is the slide showing right now (switched on and inside its optional schedule)? */
export function isLive(s: Pick<HeroSlide, "isActive" | "startsAt" | "endsAt">, now = Date.now()): boolean {
  if (!s.isActive) return false;
  if (s.startsAt && Date.parse(s.startsAt) > now) return false;
  if (s.endsAt && Date.parse(s.endsAt) <= now) return false;
  return true;
}
