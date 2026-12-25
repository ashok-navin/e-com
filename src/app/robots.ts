import { SITE_CONFIG } from "@/lib/site-config";
import { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin/", "/api/", "/checkout", "/account", "/cart"],
    },
    sitemap: `${SITE_CONFIG.url}/sitemap.xml`,
  };
}
