import type { Metadata } from "next";
import { BRAND } from "@/lib/brand-tokens";
import { SITE_CONFIG } from "@/lib/site-config";
import { getLocale } from "./server";
import { makeT, type Locale, type MessageKey, type TFunction } from "./core";

/**
 * Page <title> / description / Open Graph text in the visitor's language, for pages whose text is fixed in code.
 * Canonical URLs and OG images are the same in both languages. Database-driven titles (products, blog posts,
 * editable static pages) are not routed through here: they stay as stored.
 */
export interface PageMetaOptions {
  title: MessageKey;
  description?: MessageKey;
  /** Path for the canonical URL (and og:url), e.g. "/shop". Omit for pages that have no canonical. */
  path?: string;
  /** Pages that already had their own openGraph block in English: its (different) text */
  ogTitle?: MessageKey;
  ogDescription?: MessageKey;
  /** true: English pages with no openGraph block keep inheriting the site default; Tamil still gets translated OG text */
  inheritOg?: boolean;
  noIndex?: boolean;
}

export const OG_LOCALE: Record<Locale, string> = { en: SITE_CONFIG.locale, ta: "ta_IN" };

export function buildPageMetadata(locale: Locale, t: TFunction, o: PageMetaOptions): Metadata {
  const url = o.path ? `${SITE_CONFIG.url}${o.path}` : undefined;
  const description = o.description ? t(o.description) : undefined;
  const meta: Metadata = { title: t(o.title) };
  if (description) meta.description = description;
  if (url) meta.alternates = { canonical: url };
  if (o.noIndex) meta.robots = { index: false, follow: false };

  const hasOwnOg = !o.inheritOg;
  if (hasOwnOg || locale !== "en") {
    meta.openGraph = {
      title: o.ogTitle ? t(o.ogTitle) : `${t(o.title)} | ${SITE_CONFIG.name}`,
      ...(o.ogDescription || description ? { description: o.ogDescription ? t(o.ogDescription) : description } : {}),
      ...(url ? { url } : {}),
      siteName: SITE_CONFIG.name,
      locale: OG_LOCALE[locale],
      type: "website",
      images: [{ url: BRAND.logoSupplied, width: 1080, height: 167, alt: SITE_CONFIG.name }],
    };
  }
  return meta;
}

/** Server-side: reads the language cookie. Use from `generateMetadata`. */
export async function pageMetadata(o: PageMetaOptions): Promise<Metadata> {
  const locale = await getLocale();
  return buildPageMetadata(locale, makeT(locale), o);
}
