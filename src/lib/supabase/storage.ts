import path from "path";
import { getSupabaseAdminClient } from "./admin";
import { getSupabaseUrl, isSupabaseAdminConfigured } from "./config";

export const STORAGE_BUCKETS = {
  PRODUCT_IMAGES: "product-images",
  PRODUCT_GALLERY: "product-gallery",
  CATEGORY_IMAGES: "category-images",
  HOMEPAGE_BANNERS: "homepage-banners",
  BLOG_IMAGES: "blog-images",
  AI_ORIGINALS: "ai-originals",
  AI_GENERATED: "ai-generated-images",
} as const;

export type PublicStorageBucket =
  | typeof STORAGE_BUCKETS.PRODUCT_IMAGES
  | typeof STORAGE_BUCKETS.PRODUCT_GALLERY
  | typeof STORAGE_BUCKETS.CATEGORY_IMAGES
  | typeof STORAGE_BUCKETS.HOMEPAGE_BANNERS
  | typeof STORAGE_BUCKETS.BLOG_IMAGES;

export type PrivateStorageBucket =
  | typeof STORAGE_BUCKETS.AI_ORIGINALS
  | typeof STORAGE_BUCKETS.AI_GENERATED;

export type AnyStorageBucket = PublicStorageBucket | PrivateStorageBucket;

const PUBLIC_BUCKETS = new Set<string>([
  STORAGE_BUCKETS.PRODUCT_IMAGES,
  STORAGE_BUCKETS.PRODUCT_GALLERY,
  STORAGE_BUCKETS.CATEGORY_IMAGES,
  STORAGE_BUCKETS.HOMEPAGE_BANNERS,
  STORAGE_BUCKETS.BLOG_IMAGES,
]);

const PRIVATE_AI_BUCKETS = new Set<string>([
  STORAGE_BUCKETS.AI_ORIGINALS,
  STORAGE_BUCKETS.AI_GENERATED,
]);

const BUCKET_ALIASES: Record<string, PublicStorageBucket> = {
  product: STORAGE_BUCKETS.PRODUCT_IMAGES,
  products: STORAGE_BUCKETS.PRODUCT_IMAGES,
  "product-images": STORAGE_BUCKETS.PRODUCT_IMAGES,
  gallery: STORAGE_BUCKETS.PRODUCT_GALLERY,
  "product-gallery": STORAGE_BUCKETS.PRODUCT_GALLERY,
  category: STORAGE_BUCKETS.CATEGORY_IMAGES,
  categories: STORAGE_BUCKETS.CATEGORY_IMAGES,
  "category-images": STORAGE_BUCKETS.CATEGORY_IMAGES,
  banner: STORAGE_BUCKETS.HOMEPAGE_BANNERS,
  banners: STORAGE_BUCKETS.HOMEPAGE_BANNERS,
  "homepage-banners": STORAGE_BUCKETS.HOMEPAGE_BANNERS,
  blog: STORAGE_BUCKETS.BLOG_IMAGES,
  blogs: STORAGE_BUCKETS.BLOG_IMAGES,
  "blog-images": STORAGE_BUCKETS.BLOG_IMAGES,
};

export function resolvePublicBucket(raw: unknown): PublicStorageBucket {
  const key = String(raw || "").trim().toLowerCase();
  return BUCKET_ALIASES[key] || STORAGE_BUCKETS.PRODUCT_IMAGES;
}

export function isSupabaseStorageActive(): boolean {
  return isSupabaseAdminConfigured();
}

export function sanitizeStoragePath(objectPath: string): string | null {
  const clean = objectPath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!clean || clean.includes("..") || clean.includes("\0")) return null;
  const ext = path.posix.extname(clean).toLowerCase();
  if (![".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif"].includes(ext)) return null;
  return clean;
}

export function buildAiProxyUrl(bucket: PrivateStorageBucket, objectPath: string): string {
  return `/api/admin/ai-studio/image?bucket=${encodeURIComponent(bucket)}&path=${encodeURIComponent(objectPath)}`;
}

export function parseAiProxyUrl(url: unknown): { bucket: PrivateStorageBucket; path: string } | null {
  if (typeof url !== "string" || !url.startsWith("/api/admin/ai-studio/image")) return null;
  try {
    const parsed = new URL(url, "http://localhost");
    const bucket = parsed.searchParams.get("bucket") || "";
    const objectPath = sanitizeStoragePath(parsed.searchParams.get("path") || "");
    if (!PRIVATE_AI_BUCKETS.has(bucket) || !objectPath) return null;
    return { bucket: bucket as PrivateStorageBucket, path: objectPath };
  } catch {
    return null;
  }
}

export function parseSupabasePublicUrl(url: unknown): { bucket: PublicStorageBucket; path: string } | null {
  if (typeof url !== "string") return null;
  const base = getSupabaseUrl();
  if (!base || !url.startsWith(base)) return null;
  try {
    const parsed = new URL(url);
    const prefix = "/storage/v1/object/public/";
    if (!parsed.pathname.startsWith(prefix)) return null;
    const rest = parsed.pathname.slice(prefix.length);
    const slashIdx = rest.indexOf("/");
    if (slashIdx <= 0) return null;
    const bucket = rest.slice(0, slashIdx);
    const objectPath = sanitizeStoragePath(decodeURIComponent(rest.slice(slashIdx + 1)));
    if (!PUBLIC_BUCKETS.has(bucket) || !objectPath) return null;
    return { bucket: bucket as PublicStorageBucket, path: objectPath };
  } catch {
    return null;
  }
}

export async function uploadBufferToSupabase(params: {
  bucket: AnyStorageBucket;
  objectPath: string;
  buffer: Buffer;
  contentType: string;
}): Promise<{ url: string; bucket: AnyStorageBucket; path: string }> {
  const admin = getSupabaseAdminClient();
  if (!admin) {
    throw new Error("Supabase Storage is not configured (SUPABASE_SERVICE_ROLE_KEY missing).");
  }
  const cleanPath = sanitizeStoragePath(params.objectPath);
  if (!cleanPath) {
    throw new Error("Invalid storage object path.");
  }

  const { error } = await admin.storage.from(params.bucket).upload(cleanPath, params.buffer, {
    contentType: params.contentType,
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) {
    throw new Error(`Supabase Storage upload failed (${params.bucket}): ${error.message}`);
  }

  if (PRIVATE_AI_BUCKETS.has(params.bucket)) {
    return {
      url: buildAiProxyUrl(params.bucket as PrivateStorageBucket, cleanPath),
      bucket: params.bucket,
      path: cleanPath,
    };
  }

  const { data } = admin.storage.from(params.bucket).getPublicUrl(cleanPath);
  return {
    url: data.publicUrl,
    bucket: params.bucket,
    path: cleanPath,
  };
}

export async function downloadBufferFromSupabase(bucket: AnyStorageBucket, objectPath: string): Promise<Buffer> {
  const admin = getSupabaseAdminClient();
  if (!admin) {
    throw new Error("Supabase Storage is not configured.");
  }
  const cleanPath = sanitizeStoragePath(objectPath);
  if (!cleanPath) {
    throw new Error("Invalid storage object path.");
  }
  const { data, error } = await admin.storage.from(bucket).download(cleanPath);
  if (error || !data) {
    throw new Error(`Could not download image from Supabase Storage (${bucket}): ${error?.message || "not found"}`);
  }
  return Buffer.from(await data.arrayBuffer());
}

/**
 * Promotes an approved AI image from the private `ai-generated-images` bucket into
 * the public `product-gallery` bucket under `ai-generated/<filename>` so:
 * 1. Unapproved drafts stay private.
 * 2. Approved images remain marked with `/ai-generated/` in their URL so the original photo stays primary.
 */
export async function promoteAiImageToPublicGallery(generatedUrl: string): Promise<string> {
  const parsed = parseAiProxyUrl(generatedUrl);
  if (!parsed || parsed.bucket !== STORAGE_BUCKETS.AI_GENERATED) {
    return generatedUrl;
  }
  const buffer = await downloadBufferFromSupabase(parsed.bucket, parsed.path);
  const filename = path.posix.basename(parsed.path);
  const uploaded = await uploadBufferToSupabase({
    bucket: STORAGE_BUCKETS.PRODUCT_GALLERY,
    objectPath: `ai-generated/${filename}`,
    buffer,
    contentType: "image/webp",
  });
  return uploaded.url;
}
