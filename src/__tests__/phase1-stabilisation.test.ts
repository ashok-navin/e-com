import fs from "fs";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Phase 1 regression tests: API access matrix, data-mode policy, no legacy/fabricated content,
 * no built-in coupons or combos, and production secret requirements.
 */

const ROOT = path.resolve(__dirname, "..", "..");

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("Middleware access matrix", () => {
  async function status(method: string, pathname: string): Promise<number> {
    const { middleware } = await import("../middleware");
    const res = await middleware(new NextRequest(new URL(pathname, "http://localhost"), { method }));
    return res.status;
  }

  // Every endpoint the storefront calls without an admin session must pass the middleware
  // (the route handlers apply their own customer-session / secret checks).
  it.each([
    ["GET", "/api/products"],
    ["GET", "/api/categories"],
    ["GET", "/api/notifications/public-config"],
    ["GET", "/api/notifications/subscribe"],
    ["POST", "/api/notifications/subscribe"],
    ["POST", "/api/notifications/track"],
    ["GET", "/api/cron/notifications"],
    ["POST", "/api/cron/notifications"],
    ["POST", "/api/orders"],
    ["POST", "/api/create-order"],
    ["POST", "/api/razorpay-webhook"],
    ["GET", "/api/customers/addresses"],
    ["POST", "/api/customers/addresses"],
    ["PUT", "/api/customers/addresses"],
    ["DELETE", "/api/customers/addresses"],
    ["GET", "/api/orders/status"],
    ["GET", "/api/orders/track"],
    ["GET", "/api/orders/review"],
    ["POST", "/api/orders/review"],
    ["GET", "/api/customers/notification-preferences"],
    ["PUT", "/api/customers/notification-preferences"],
    ["DELETE", "/api/notifications/subscribe"],
    ["POST", "/api/notifications/click"],
    ["GET", "/api/webhooks/whatsapp"],
    ["POST", "/api/webhooks/whatsapp"],
    ["POST", "/api/assistant/chat"],
    ["GET", "/api/cart"],
    ["POST", "/api/cart"],
    ["PUT", "/api/cart"],
    ["DELETE", "/api/cart"],
    ["GET", "/api/wishlist"],
    ["POST", "/api/wishlist"],
    ["PUT", "/api/wishlist"],
    ["DELETE", "/api/wishlist"],
  ])("lets %s %s through to the route", async (method, pathname) => {
    expect(await status(method, pathname)).not.toBe(401);
  });

  it.each([
    ["GET", "/api/upload"],
    ["POST", "/api/upload"],
    ["DELETE", "/api/orders"],
    ["PUT", "/api/orders"],
    ["GET", "/api/admin/notifications"],
    ["POST", "/api/admin/ai-studio/generate"],
    ["GET", "/api/admin/ai-studio"],
    ["PUT", "/api/admin/ai-studio/approve"],
    ["GET", "/api/admin/ai-studio/settings"],
    ["PUT", "/api/admin/ai-studio/settings"],
    ["GET", "/api/admin/hero-slides"],
    ["POST", "/api/admin/hero-slides"],
    ["PUT", "/api/admin/hero-slides"],
    ["PATCH", "/api/admin/hero-slides"],
    ["DELETE", "/api/admin/hero-slides"],
    ["POST", "/api/admin/hero-slides/upload"],
    ["GET", "/api/admin/products-import"],
    ["POST", "/api/admin/products-import"],
    ["GET", "/api/admin/dashboard"],
    ["GET", "/api/admin/nav-counts"],
  ])("blocks %s %s without an admin session", async (method, pathname) => {
    expect(await status(method, pathname)).toBe(401);
  });
});

describe("Cron endpoint fails closed", () => {
  it("rejects a run without CRON_SECRET or an admin session", async () => {
    vi.stubEnv("CRON_SECRET", "");
    const { GET } = await import("../app/api/cron/notifications/route");
    const res = await GET(new NextRequest("http://localhost/api/cron/notifications"));
    expect(res.status).toBe(401);
  });

  it("rejects a wrong bearer token", async () => {
    vi.stubEnv("CRON_SECRET", "correct-secret-value");
    const { GET } = await import("../app/api/cron/notifications/route");
    const res = await GET(
      new NextRequest("http://localhost/api/cron/notifications", { headers: { authorization: "Bearer wrong" } })
    );
    expect(res.status).toBe(401);
  });
});

describe("Automated WhatsApp reminders need consent", () => {
  it("sends nothing without a database (automation never runs from JSON files)", async () => {
    vi.stubEnv("DATABASE_URL", "");
    vi.stubEnv("DB_PASSWORD", "");
    const { processDueNotifications } = await import("../lib/notification-engine");
    const result = await processDueNotifications();
    expect(result.accepted).toBe(0);
    expect(result.claimed).toBe(0);
    expect(result.skipped).toMatch(/no database/);
  });
});

describe("Data-mode policy", () => {
  it("uses JSON files only when no database is configured", async () => {
    vi.stubEnv("DATABASE_URL", "");
    vi.stubEnv("DB_PASSWORD", "");
    const mode = await import("../lib/data-mode");
    expect(mode.isDatabaseConfigured()).toBe(false);
    expect(mode.jsonWritesAllowed()).toBe(true);
    expect(() => mode.rethrowIfDatabaseRequired(new Error("x"))).not.toThrow();
  });

  it("raises database errors and blocks JSON writes when a database is configured", async () => {
    vi.stubEnv("DATABASE_URL", "postgres://user:pass@127.0.0.1:1/none");
    const mode = await import("../lib/data-mode");
    expect(mode.isDatabaseConfigured()).toBe(true);
    expect(mode.jsonWritesAllowed()).toBe(false);
    expect(() => mode.rethrowIfDatabaseRequired(new Error("db down"))).toThrow("db down");
  });
});

describe("Production session secret", () => {
  it("refuses to sign sessions in production without a strong SESSION_SECRET", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SESSION_SECRET", "too-short");
    const { createToken } = await import("../lib/session");
    expect(() => createToken("admin", "admin@example.com")).toThrow(/SESSION_SECRET/);
  });

  it("signs and verifies with a strong SESSION_SECRET in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SESSION_SECRET", "x".repeat(48));
    const { createToken, verifyToken } = await import("../lib/session");
    const token = createToken("customer", "cust-1");
    expect(verifyToken(token)?.sub).toBe("cust-1");
  });
});

describe("No built-in coupons or combos", () => {
  it("does not accept legacy coupon codes", async () => {
    const { validateCouponInDb } = await import("../lib/coupons-store");
    for (const code of ["ILAI50", "ORGANIC10", "FESTIVE100"]) {
      const result = await validateCouponInDb(code, 1000, []);
      expect(result.valid).toBe(false);
    }
  });

  it("has no default combos", async () => {
    const { DEFAULT_COMBOS } = await import("../lib/combos-store");
    expect(DEFAULT_COMBOS).toEqual([]);
  });

  it("rejects a legacy demo product in a checkout cart", async () => {
    const { priceCart } = await import("../lib/pricing");
    const result = await priceCart([{ id: "demo-2", quantity: 1 }]);
    expect(result.ok).toBe(false);
  });
});

describe("Brand and content integrity", () => {
  function sourceFiles(dir: string): string[] {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) return e.name === "__tests__" ? [] : sourceFiles(full);
      return /\.(tsx?|json|css)$/.test(e.name) ? [full] : [];
    });
  }

  const files = sourceFiles(path.join(ROOT, "src"));
  // Legacy brand / product terms, plus claims and identifiers that were fabricated in earlier builds
  const banned =
    /ilai|ghee|a2 milk|vedic|millet|paneer|jaggery|groundnut|cold[- ]pressed|bhuvanesh|chennai|pollachi|certified organic|next-day farm|33AAAAA0000A1Z5|919876543210|98765 43210|care@drbeepys\.com/i;
  // Keys stored in the database that must not be renamed (documented in LEGACY_BRAND_AUDIT.md)
  const allowed = /story_founder_bhuvanesh/;

  it("contains no legacy Ilai Organics content or fabricated claims in source", () => {
    const hits: string[] = [];
    for (const f of files) {
      fs.readFileSync(f, "utf8")
        .split(/\r?\n/)
        .forEach((line, i) => {
          if (banned.test(line) && !allowed.test(line)) hits.push(`${path.relative(ROOT, f)}:${i + 1}`);
        });
    }
    expect(hits).toEqual([]);
  });

  it("uses the approved brand spelling", () => {
    const hits = files.filter((f) => /Dr\.? ?Beepy/.test(fs.readFileSync(f, "utf8")));
    expect(hits.map((f) => path.relative(ROOT, f))).toEqual([]);
  });

  it("does not import client-only helpers into the server category page", () => {
    const page = fs.readFileSync(path.join(ROOT, "src/app/category/[slug]/page.tsx"), "utf8");
    expect(page).not.toMatch(/isAtelierImage[^\n]*from "@\/components/);
  });
});
