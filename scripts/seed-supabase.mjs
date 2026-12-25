#!/usr/bin/env node
/**
 * Idempotent initial data & Storage bucket seed script for Dr Beppy's Supabase PostgreSQL.
 *
 * Usage:
 *   npm run db:seed                     # Seed PostgreSQL tables from src/data/*.json + verify Storage buckets
 *   npm run db:seed -- --upload-assets  # Also upload bundled /public/images/drbeepys/* files to Supabase Storage
 *
 * Safe to run multiple times: uses ON CONFLICT DO NOTHING so records seeded by 001_baseline.sql or
 * edited in Admin are never duplicated or overwritten.
 */
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { createClient } from "@supabase/supabase-js";
import { getPgClientConfig, loadLocalEnv } from "./pg-config.mjs";

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, "src", "data");
const PLACEHOLDER_RE = /your[-_]|placeholder|example\.supabase/i;

loadLocalEnv(ROOT);

function readJson(filename, fallback) {
  const file = path.join(DATA_DIR, filename);
  if (!fs.existsSync(file)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

async function ensureStorageBuckets() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !serviceKey || PLACEHOLDER_RE.test(url) || PLACEHOLDER_RE.test(serviceKey)) {
    console.log("Skipping Supabase Storage bucket check (NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set).");
    return null;
  }

  const supabase = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const buckets = [
    { id: "product-images", public: true },
    { id: "product-gallery", public: true },
    { id: "category-images", public: true },
    { id: "homepage-banners", public: true },
    { id: "blog-images", public: true },
    { id: "ai-originals", public: false },
    { id: "ai-generated-images", public: false },
  ];

  const { data: existing, error: listErr } = await supabase.storage.listBuckets();
  if (listErr) {
    console.warn(`Storage bucket check skipped: ${listErr.message}`);
    return null;
  }
  const existingNames = new Set((existing || []).map((b) => b.name));

  for (const b of buckets) {
    if (!existingNames.has(b.id)) {
      const { error } = await supabase.storage.createBucket(b.id, {
        public: b.public,
        fileSizeLimit: 8 * 1024 * 1024,
        allowedMimeTypes: ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"],
      });
      if (error) console.warn(`Could not create bucket ${b.id}: ${error.message}`);
      else console.log(`Created storage bucket: ${b.id} (public=${b.public})`);
    }
  }

  if (process.argv.includes("--upload-assets")) {
    const assetDir = path.join(ROOT, "public", "images", "drbeepys");
    if (fs.existsSync(assetDir)) {
      for (const file of fs.readdirSync(assetDir)) {
        const full = path.join(assetDir, file);
        if (!fs.statSync(full).isFile()) continue;
        const bucket = file.startsWith("cat-")
          ? "category-images"
          : file.startsWith("prod-")
          ? "product-images"
          : "homepage-banners";
        const ext = path.extname(file).toLowerCase();
        const contentType = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
        const { error } = await supabase.storage
          .from(bucket)
          .upload(`seed/${file}`, fs.readFileSync(full), { contentType, upsert: false });
        if (!error) console.log(`Uploaded seed asset -> ${bucket}/seed/${file}`);
      }
    }
  }
  return supabase;
}

async function main() {
  const client = new pg.Client(getPgClientConfig(ROOT));
  await client.connect();

  try {
    await client.query("BEGIN");

    // 1. Categories (ON CONFLICT DO NOTHING prevents collisions on either id or unique slug)
    const categories = readJson("custom-categories.json", []);
    let catCount = 0;
    for (const c of categories) {
      const res = await client.query(
        `INSERT INTO categories (
           id, slug, name, image, banner_image, description, item_count, status,
           parent_id, collection_label, display_order, menu_visible, seo_title, seo_description
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
         ON CONFLICT DO NOTHING`,
        [
          c.id,
          c.slug,
          c.name,
          c.image || null,
          c.bannerImage || null,
          c.description || null,
          Number(c.itemCount ?? 0),
          c.status || "Published",
          c.parentId ?? null,
          c.collectionLabel ?? null,
          Number(c.displayOrder ?? 0),
          c.menuVisible !== false,
          c.seoTitle || null,
          c.seoDescription || null,
        ]
      );
      catCount += res.rowCount || 0;
    }

    // 2. Products + normalized variants, images, inventory
    const products = readJson("custom-products.json", []);
    let prodCount = 0;
    for (const p of products) {
      const imagesArr = Array.isArray(p.images) && p.images.length > 0 ? p.images : p.image ? [p.image] : [];
      const res = await client.query(
        `INSERT INTO products (
           id, slug, name, display_name, weight, price, original_price, mrp,
           offer_label, offer_badge, image, images, category_name, category_slug,
           collection_tags, rating, review_count, description, in_stock, stock,
           low_stock_threshold, badge, is_featured, benefits, variants, status,
           meta_title, meta_description
         ) VALUES (
           $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28
         ) ON CONFLICT DO NOTHING`,
        [
          p.id,
          p.slug,
          p.name,
          p.displayName || null,
          p.weight || "Standard",
          Number(p.price ?? 0),
          p.originalPrice ?? null,
          p.mrp ?? null,
          p.offerLabel || null,
          p.offerBadge || null,
          p.image || imagesArr[0] || null,
          JSON.stringify(imagesArr),
          p.category || "Daily Essentials",
          p.categorySlug || "daily-essentials",
          JSON.stringify(p.collectionTags || []),
          Number(p.rating ?? 0),
          Number(p.reviewCount ?? 0),
          p.description || "",
          p.inStock !== false,
          Number(p.stock ?? 50),
          Number(p.lowStockThreshold ?? 5),
          p.badge || null,
          Boolean(p.isFeatured),
          JSON.stringify(p.benefits || []),
          JSON.stringify(p.variants || [{ size: p.weight || "Standard", price: Number(p.price ?? 0) }]),
          p.status || "Published",
          p.metaTitle || p.name,
          p.metaDescription || p.description || "",
        ]
      );
      prodCount += res.rowCount || 0;

      // Only populate normalized child tables for products present in DB (without resetting existing stock)
      await client.query(
        `INSERT INTO inventory (item_kind, item_id, stock, low_stock_threshold)
         SELECT 'product', id, stock, low_stock_threshold FROM products WHERE id = $1
         ON CONFLICT DO NOTHING`,
        [p.id]
      );
      const variants = Array.isArray(p.variants) && p.variants.length > 0 ? p.variants : [{ size: p.weight || "Standard", price: p.price }];
      for (let i = 0; i < variants.length; i++) {
        const v = variants[i];
        await client.query(
          `INSERT INTO product_variants (product_id, label, sku, price, mrp, stock, is_default, sort_order)
           SELECT id, $2, $3, $4, $5, stock, $6, $7 FROM products WHERE id = $1
           ON CONFLICT DO NOTHING`,
          [p.id, v.size || "Standard", v.sku || p.sku || null, Number(v.price ?? p.price ?? 0), v.mrp ?? p.mrp ?? null, i === 0, i + 1]
        );
      }
      for (let i = 0; i < imagesArr.length; i++) {
        await client.query(
          `INSERT INTO product_images (product_id, url, is_primary, is_ai_generated, sort_order)
           SELECT id, $2, $3, $4, $5 FROM products WHERE id = $1
           ON CONFLICT DO NOTHING`,
          [p.id, imagesArr[i], i === 0, imagesArr[i].includes("/ai-generated/"), i + 1]
        );
      }
    }

    // 3. Blog categories & blog posts
    const blogCats = readJson("blog-categories.json", []);
    for (const bc of blogCats) {
      await client.query(
        `INSERT INTO blog_categories (id, slug, name, sort_order)
         VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`,
        [bc.id, bc.slug, bc.name, Number(bc.sortOrder ?? 0)]
      );
    }

    const blogs = readJson("blogs.json", []);
    let blogCount = 0;
    for (const b of blogs) {
      const res = await client.query(
        `INSERT INTO blogs (
           id, slug, title, excerpt, content, featured_image, author, status,
           published_at, category_id, category_name, tags, related_product_ids, meta_title, meta_description
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
         ON CONFLICT DO NOTHING`,
        [
          b.id,
          b.slug,
          b.title,
          b.excerpt || null,
          b.content || "",
          b.featuredImage || null,
          b.author || "Dr Beppy's Editorial",
          b.status || "published",
          b.publishedAt || null,
          b.categoryId || null,
          b.categoryName || null,
          JSON.stringify(b.tags || []),
          JSON.stringify(b.relatedProductIds || []),
          b.metaTitle || null,
          b.metaDescription || null,
        ]
      );
      blogCount += res.rowCount || 0;
    }

    // 4. Static pages
    const pages = readJson("static-pages.json", []);
    for (const pgItem of pages) {
      await client.query(
        `INSERT INTO static_pages (id, slug, title, content, faqs, meta_title, meta_description)
         VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING`,
        [
          pgItem.id,
          pgItem.slug,
          pgItem.title,
          pgItem.content || "",
          JSON.stringify(pgItem.faqs || []),
          pgItem.metaTitle || null,
          pgItem.metaDescription || null,
        ]
      );
    }

    // 5. Everyday needs & spotlight
    const needsData = readJson("everyday-needs.json", null);
    if (needsData && Array.isArray(needsData.items)) {
      for (let i = 0; i < needsData.items.length; i++) {
        const it = needsData.items[i];
        await client.query(
          `INSERT INTO everyday_needs (id, title, subtitle, image, icon_name, href, sort_order)
           VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING`,
          [it.id, it.title, it.subtitle || null, it.image, it.icon || "leaf", it.href, i + 1]
        );
      }
    }

    const spotlight = readJson("spotlight-product.json", null);
    if (spotlight && spotlight.title) {
      await client.query(
        `INSERT INTO spotlight_product (
           id, enabled, badge, title, description, image, rating, review_count,
           features_json, variants_json, trust_badges_json, product_id
         ) VALUES (1,$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         ON CONFLICT (id) DO NOTHING`,
        [
          spotlight.enabled !== false,
          spotlight.badge || null,
          spotlight.title,
          spotlight.description || "",
          spotlight.image || "/images/drbeepys/prod-bamboo-comb.jpg",
          Number(spotlight.rating ?? 0),
          Number(spotlight.reviewCount ?? 0),
          JSON.stringify(spotlight.features || []),
          JSON.stringify(spotlight.variants || []),
          JSON.stringify(spotlight.trustBadges || {}),
          spotlight.productId || "db-prod-5",
        ]
      );
    }

    // 6. Site images / banners
    const siteImages = readJson("site-images.json", {});
    for (const [key, url] of Object.entries(siteImages)) {
      if (!key || typeof url !== "string") continue;
      await client.query(
        `INSERT INTO site_images (image_key, url) VALUES ($1,$2) ON CONFLICT DO NOTHING`,
        [key, url]
      );
      await client.query(
        `INSERT INTO banners (banner_key, page, title, image_url, is_published)
         VALUES ($1,$2,$3,$4,TRUE) ON CONFLICT DO NOTHING`,
        [key, key.split("_")[0] || "home", key, url]
      );
    }

    // 7. Store settings
    const settings = readJson("store-settings.json", null);
    if (settings) {
      await client.query(
        `INSERT INTO store_settings (
           id, store_name, store_email, store_phone, store_address, shop_timings,
           smtp_host, smtp_port, sender_name, tier1_max_amount, tier1_delivery_fee,
           tier2_max_amount, tier2_delivery_fee, free_shipping_min_amount
         ) VALUES (1,$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
         ON CONFLICT (id) DO NOTHING`,
        [
          settings.storeName || "Dr Beppy's",
          settings.storeEmail || "",
          settings.storePhone || "",
          settings.storeAddress || "",
          settings.shopTimings || "",
          settings.smtpHost || "smtp.gmail.com",
          Number(settings.smtpPort ?? 465),
          settings.senderName || "Dr Beppy's",
          Number(settings.tier1MaxAmount ?? 499),
          Number(settings.tier1DeliveryFee ?? 40),
          Number(settings.tier2MaxAmount ?? 998),
          Number(settings.tier2DeliveryFee ?? 25),
          Number(settings.freeShippingMinAmount ?? 999),
        ]
      );
    }

    await client.query("COMMIT");
    console.log(
      `Seed complete: +${catCount} categories, +${prodCount} products, +${blogCount} blog posts (existing records preserved).`
    );
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Seed failed:", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  } finally {
    await client.end();
  }

  await ensureStorageBuckets();
}

main();
