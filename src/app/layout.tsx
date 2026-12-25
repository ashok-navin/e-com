import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Caveat, Michroma, Noto_Sans_Tamil } from "next/font/google";
import "./globals.css";
import { CartProvider } from "@/context/CartContext";
import { CartDrawer } from "@/components/shop/CartDrawer";
import { SearchModal } from "@/components/shop/SearchModal";
import { QuickViewModal } from "@/components/shop/QuickViewModal";
import { ToastContainer } from "@/components/common/Toast";
import { MotionProvider } from "@/components/providers/MotionProvider";
import { MobileBottomBar } from "@/components/common/MobileBottomBar";
import { StorefrontEngagementWidgets } from "@/components/common/StorefrontEngagementWidgets";
import { BrandCursor } from "@/components/motion/BrandCursor";
import { ShopAssistant } from "@/components/assistant/ShopAssistant";
import { isAssistantEnabled } from "@/lib/assistant/config";
import { BRAND } from "@/lib/brand-tokens";
import { SITE_CONFIG } from "@/lib/site-config";
import { safeJsonLd } from "@/lib/safe-json-ld";
import { getLocale } from "@/lib/i18n/server";
import { makeT } from "@/lib/i18n/core";
import { OG_LOCALE } from "@/lib/i18n/page-meta";
import { LocaleProvider } from "@/lib/i18n/client";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

// Heading + body fonts. The CSS variable names (--font-playfair / --font-inter) are kept so Tailwind's
// font-serif / font-sans and every existing class keep working; only the typefaces behind them changed.
const playfair = Plus_Jakarta_Sans({
  weight: ["500", "600", "700", "800"],
  subsets: ["latin"],
  variable: "--font-playfair",
  display: "swap",
});

const inter = Plus_Jakarta_Sans({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const caveat = Caveat({
  subsets: ["latin"],
  variable: "--font-caveat",
  display: "swap",
});

// Accent face for small labels and badges only (echoes the wide geometric logo). Never for body text.
// Tamil text (assistant replies, Tamil product copy). The browser downloads it only when Tamil characters appear.
const notoTamil = Noto_Sans_Tamil({
  weight: ["400", "500", "600"],
  subsets: ["tamil"],
  variable: "--font-tamil",
  display: "swap",
  preload: false,
});

const michroma = Michroma({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-michroma",
  display: "swap",
});

// Tagline is pending client confirmation; it is only shown once set in brand tokens.
export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = makeT(locale);
  const SITE_TITLE = SITE_CONFIG.tagline
    ? `${SITE_CONFIG.name} – ${SITE_CONFIG.tagline}`
    : `${SITE_CONFIG.name} – ${t("meta.site.tagline")}`;
  // English keeps the description from site config; Tamil has its own translated text
  const SITE_DESCRIPTION = locale === "ta" ? t("meta.site.desc") : SITE_CONFIG.description;

  return {
    metadataBase: new URL(SITE_CONFIG.url),
    title: {
      default: SITE_TITLE,
      template: `%s | ${SITE_CONFIG.name}`,
    },
    description: SITE_DESCRIPTION,
    keywords: [
      "homemade bouquet",
      "signature magic box",
      "custom keychains",
      "homemade crochet toys",
      "proposal cards",
      "greeting cards",
      "chocolate gift hamper",
      "Buddy Craftwork",
    ],
    authors: [{ name: SITE_CONFIG.name }],
    creator: SITE_CONFIG.name,
    openGraph: {
      title: SITE_TITLE,
      description: SITE_DESCRIPTION,
      url: SITE_CONFIG.url,
      siteName: SITE_CONFIG.name,
      images: [
        {
          url: BRAND.logoSupplied,
          width: 1080,
          height: 167,
          alt: SITE_CONFIG.name,
        },
      ],
      locale: OG_LOCALE[locale],
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: SITE_TITLE,
      description: SITE_DESCRIPTION,
      images: [BRAND.logoSupplied],
    },
    robots: {
      index: true,
      follow: true,
    },
    icons: {
      icon: [
        { url: "/favicon.png?v=5", type: "image/png" },
        { url: "/favicon-32x32.png?v=5", type: "image/png" },
        { url: "/favicon.ico?v=5" },
      ],
      shortcut: "/favicon.png?v=5",
      apple: "/apple-touch-icon.png?v=5",
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getLocale();
  const assistantOn = isAssistantEnabled();
  const organizationJsonLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE_CONFIG.name,
    url: SITE_CONFIG.url,
    logo: `${SITE_CONFIG.url}${BRAND.logoSupplied}`,
    description: SITE_CONFIG.description,
  };

  return (
    <html lang={locale} className={`${playfair.variable} ${inter.variable} ${caveat.variable} ${michroma.variable} ${notoTamil.variable}`}>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=5" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(organizationJsonLd) }}
        />
      </head>
      <body
        className="min-h-screen flex flex-col font-sans antialiased text-[#0F2942] bg-[#F4FAFF]"
        style={assistantOn ? ({ "--assistant-offset": "4.5rem" } as React.CSSProperties) : undefined}
      >
        <LocaleProvider locale={locale}>
        <MotionProvider>
        <CartProvider>
          {children}
          <MobileBottomBar />
          <StorefrontEngagementWidgets />
          <BrandCursor />
          {assistantOn && <ShopAssistant />}
          <CartDrawer />
          <SearchModal />
          <QuickViewModal />
          <ToastContainer />
        </CartProvider>
        </MotionProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
