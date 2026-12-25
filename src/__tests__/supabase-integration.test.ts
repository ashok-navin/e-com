import fs from "fs";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const ROOT = path.resolve(__dirname, "../..");

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("Supabase configuration & key safety", () => {
  it("ignores placeholder environment values and treats Supabase as unconfigured", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://your-project-ref.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "your-supabase-publishable-key");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "your-supabase-service-role-key");
    const cfg = await import("../lib/supabase/config");
    expect(cfg.isSupabaseConfigured()).toBe(false);
    expect(cfg.isSupabaseAdminConfigured()).toBe(false);
  });

  it("recognizes valid Supabase URL & publishable key without requiring service role for client", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abcdefghijklmnop.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_1234567890abcdef");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    const cfg = await import("../lib/supabase/config");
    expect(cfg.isSupabaseConfigured()).toBe(true);
    expect(cfg.isSupabaseAdminConfigured()).toBe(false);
  });

  it("refuses to expose SUPABASE_SERVICE_ROLE_KEY in a simulated browser window", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "sb_secret_1234567890abcdef");
    vi.stubGlobal("window", {});
    try {
      const cfg = await import("../lib/supabase/config");
      expect(() => cfg.getSupabaseServiceRoleKey()).toThrow(/never be accessed in browser/);
      const admin = await import("../lib/supabase/admin");
      expect(() => admin.getSupabaseAdminClient()).toThrow(/cannot be called in the browser/);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("Supabase Storage helpers & AI bucket separation", () => {
  it("maps upload contexts to the correct public buckets", async () => {
    const s = await import("../lib/supabase/storage");
    expect(s.resolvePublicBucket("product")).toBe("product-images");
    expect(s.resolvePublicBucket("gallery")).toBe("product-gallery");
    expect(s.resolvePublicBucket("category")).toBe("category-images");
    expect(s.resolvePublicBucket("banner")).toBe("homepage-banners");
    expect(s.resolvePublicBucket("blog")).toBe("blog-images");
    expect(s.resolvePublicBucket("ai-originals")).toBe("product-images"); // never exposes private buckets via public upload
  });

  it("rejects path traversal and non-image extensions in storage paths", async () => {
    const s = await import("../lib/supabase/storage");
    expect(s.sanitizeStoragePath("../secret.png")).toBeNull();
    expect(s.sanitizeStoragePath("ok/photo.webp")).toBe("ok/photo.webp");
    expect(s.sanitizeStoragePath("script.svg")).toBeNull();
    expect(s.parseAiProxyUrl("/api/admin/ai-studio/image?bucket=product-images&path=a.png")).toBeNull();
    expect(s.parseAiProxyUrl("/api/admin/ai-studio/image?bucket=ai-generated-images&path=ai-1.webp")).toEqual({
      bucket: "ai-generated-images",
      path: "ai-1.webp",
    });
  });

  it("identifies AI-generated URLs across local paths, proxy URLs, and promoted gallery paths", async () => {
    const rules = await import("../lib/ai-image-rules");
    expect(rules.isAiGeneratedUrl("/api/admin/ai-studio/image?bucket=ai-generated-images&path=ai-1.webp")).toBe(true);
    expect(rules.isAiGeneratedUrl("https://abc.supabase.co/storage/v1/object/public/product-gallery/ai-generated/ai-1.webp")).toBe(true);
    expect(rules.isAiGeneratedUrl("/api/admin/ai-studio/image?bucket=ai-originals&path=orig.png")).toBe(false);
  });

  it("blocks unauthenticated access to private AI Studio image proxy route", async () => {
    const { middleware } = await import("../middleware");
    const res = await middleware(new NextRequest("http://localhost/api/admin/ai-studio/image?bucket=ai-originals&path=a.png"));
    expect(res.status).toBe(401);
  });
});

describe("Migration 008 schema, RLS, and Storage coverage", () => {
  const sql = fs.readFileSync(path.join(ROOT, "db/migrations/008_supabase_schema_rls_storage.sql"), "utf8");

  it.each([
    "profiles",
    "user_roles",
    "product_variants",
    "product_images",
    "inventory",
    "carts",
    "cart_items",
    "wishlists",
    "wishlist_items",
    "payments",
    "banners",
  ])("defines table %s", (table) => {
    expect(sql).toMatch(new RegExp(`CREATE TABLE IF NOT EXISTS ${table}\\b`));
  });

  it.each([
    "product-images",
    "product-gallery",
    "category-images",
    "homepage-banners",
    "blog-images",
    "ai-originals",
    "ai-generated-images",
  ])("configures storage bucket %s", (bucket) => {
    expect(sql).toContain(`'${bucket}'`);
  });

  it("enables RLS and creates customer, public, and admin policies", () => {
    expect(sql).toContain("ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("public.is_admin_user()");
    expect(sql).toContain("public.current_customer_id()");
    expect(sql).toContain("public_read_published_products");
    expect(sql).toContain("customer_own_carts");
    expect(sql).toContain("customer_own_wishlists");
    expect(sql).toContain("customer_own_orders");
  });

  it("hardens legacy notification_settings, checkout_feedback, and PostgREST grants in 009 and 010", () => {
    const sql009 = fs.readFileSync(path.join(ROOT, "db/migrations/009_rls_hardening.sql"), "utf8");
    const sql010 = fs.readFileSync(path.join(ROOT, "db/migrations/010_supabase_grants.sql"), "utf8");
    expect(sql009).toContain("notification_settings ENABLE ROW LEVEL SECURITY");
    expect(sql009).toContain("CREATE TABLE IF NOT EXISTS public.checkout_feedback");
    expect(sql010).toContain("GRANT SELECT ON");
    expect(sql010).toContain("REVOKE ALL ON");
  });
});
