import path from "path";
import { fileURLToPath } from "url";

const isProduction = process.env.NODE_ENV === "production";

// Full Content-Security-Policy, sent in REPORT-ONLY mode for now: browsers log violations but block nothing.
// Follow-up before enforcing: Next.js App Router emits inline bootstrap scripts, so `script-src` needs a
// per-request nonce (set in middleware) instead of 'unsafe-inline'; then switch the header name.
const contentSecurityPolicyReportOnly = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "form-action 'self' https://accounts.google.com https://api.razorpay.com https://checkout.razorpay.com",
  "frame-ancestors 'none'",
  "script-src 'self' 'unsafe-inline' https://checkout.razorpay.com https://accounts.google.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' https: data: blob:",
  "connect-src 'self' https://*.supabase.co https://api.razorpay.com https://lumberjack.razorpay.com https://accounts.google.com",
  "frame-src 'self' https://checkout.razorpay.com https://api.razorpay.com https://*.razorpay.com https://accounts.google.com",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
].join("; ");

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value:
      'camera=(), microphone=(), geolocation=(), payment=(self "https://checkout.razorpay.com" "https://api.razorpay.com")',
  },
  { key: "X-Frame-Options", value: "DENY" },
  // Enforced: only clickjacking protection. The full policy below is report-only.
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "Content-Security-Policy-Report-Only", value: contentSecurityPolicyReportOnly },
  ...(isProduction
    ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]
    : []),
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  // Resolve page metadata before streaming for every visitor, so a missing product or category answers
  // with a real 404 status (with streamed metadata the status is already 200 when notFound() runs)
  htmlLimitedBots: /.*/,
  // Tree-shake the motion barrel so only the lightweight `m` components ship up front
  experimental: { optimizePackageImports: ["motion"] },
  // Pin the project root (a lockfile in a parent folder otherwise confuses output tracing)
  outputFileTracingRoot: path.dirname(fileURLToPath(import.meta.url)),
  images: {
    // Optimisation is ON by default (responsive srcset + modern formats). Escape hatch for hosts where
    // the image optimiser (sharp) is unavailable: set NEXT_IMAGE_UNOPTIMIZED=true.
    unoptimized: process.env.NEXT_IMAGE_UNOPTIMIZED === "true",
    // External image hosts are not known in advance (admin-supplied URLs), so any host is allowed,
    // but only over https.
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
    ],
  },
};

export default nextConfig;
