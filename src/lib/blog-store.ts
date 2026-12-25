import fs from "fs";
import path from "path";
import { BlogPost, BlogCategory } from "@/types";
import { getCollection } from "./db";
import { rethrowIfDatabaseRequired } from "./data-mode";
import { log } from "./logger";

const BLOGS_FILE = path.join(process.cwd(), "src", "data", "blogs.json");
const BLOG_CATS_FILE = path.join(process.cwd(), "src", "data", "blog-categories.json");

const DEFAULT_BLOG_CATEGORIES: BlogCategory[] = [
  { id: "bcat-1", slug: "bouquets-care", name: "Bouquets & Floral Care", sortOrder: 1 },
  { id: "bcat-2", slug: "handmade-gifts", name: "Handmade Gifts", sortOrder: 2 },
  { id: "bcat-3", slug: "proposal-ideas", name: "Proposal & Card Ideas", sortOrder: 3 },
  { id: "bcat-4", slug: "craft-journal", name: "Buddy Craft Journal", sortOrder: 4 },
];

const DEFAULT_BLOG_POSTS: BlogPost[] = [];

function readJson<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, JSON.stringify(fallback, null, 2), "utf-8");
      return fallback;
    }
    return JSON.parse(fs.readFileSync(filePath, "utf-8") || "[]");
  } catch {
    return fallback;
  }
}

function writeJson<T>(filePath: string, data: T): void {
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
  } catch {}
}

function mapDoc(row: any): BlogPost {
  return {
    id: String(row.id),
    slug: String(row.slug),
    title: String(row.title),
    excerpt: row.excerpt || "",
    content: row.content || "",
    featuredImage: row.featuredImage || "/images/buddy/brand-story-banner.png",
    author: row.author || "Buddy Craftwork Editorial",
    status: row.status === "published" ? "published" : "draft",
    publishedAt: row.publishedAt || undefined,
    categoryId: row.categoryId || undefined,
    categoryName: row.categoryName || undefined,
    tags: Array.isArray(row.tags) ? row.tags : [],
    relatedProductIds: Array.isArray(row.relatedProductIds) ? row.relatedProductIds : [],
    metaTitle: row.metaTitle || row.title,
    metaDescription: row.metaDescription || row.excerpt || "",
    createdAt: row.createdAt || new Date().toISOString(),
    updatedAt: row.updatedAt || new Date().toISOString(),
  };
}

export async function getBlogPostsFromDb(status?: string): Promise<BlogPost[]> {
  const col = await getCollection("blogs");
  if (col) {
    try {
      const rows = await col.find({}).sort({ publishedAt: -1, createdAt: -1 }).toArray();
      const list = rows.map(mapDoc);
      if (status === "published") return list.filter((p) => p.status === "published");
      return list;
    } catch (err: any) {
      rethrowIfDatabaseRequired(err);
      log.error("blog-store", err.message, { message: "getBlogPostsFromDb error" });
    }
  }
  const all = readJson<BlogPost[]>(BLOGS_FILE, DEFAULT_BLOG_POSTS);
  return status === "published" ? all.filter((p) => p.status === "published") : all;
}

export async function getBlogPostBySlugFromDb(slug: string): Promise<BlogPost | null> {
  const clean = decodeURIComponent(slug).toLowerCase().trim();
  const col = await getCollection("blogs");
  if (col) {
    try {
      const rows = await col.find({}).toArray();
      const match = rows.find(
        (p) => String(p.slug || "").toLowerCase().trim() === clean || String(p.id || "").toLowerCase().trim() === clean
      );
      if (match) return mapDoc(match);
    } catch (err: any) {
      rethrowIfDatabaseRequired(err);
      log.error("blog-store", err.message, { message: "getBlogPostBySlugFromDb error" });
    }
  }
  const all = readJson<BlogPost[]>(BLOGS_FILE, DEFAULT_BLOG_POSTS);
  return all.find((p) => p.slug.toLowerCase() === clean || p.id.toLowerCase() === clean) || null;
}

export async function addBlogPostToDb(body: Partial<BlogPost>): Promise<BlogPost> {
  const now = new Date().toISOString();
  const title = (body.title || "Untitled Post").trim();
  const slug =
    body.slug?.trim() ||
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  const status: "draft" | "published" = body.status === "published" ? "published" : "draft";
  const post: BlogPost = {
    id: body.id || `blog-${Date.now()}`,
    slug,
    title,
    excerpt: body.excerpt || "",
    content: body.content || "",
    featuredImage: body.featuredImage || "/images/buddy/brand-story-banner.png",
    author: body.author || "Buddy Craftwork Editorial",
    status,
    publishedAt: status === "published" ? body.publishedAt || now : undefined,
    categoryId: body.categoryId || undefined,
    categoryName: body.categoryName || undefined,
    tags: Array.isArray(body.tags) ? body.tags : [],
    relatedProductIds: Array.isArray(body.relatedProductIds) ? body.relatedProductIds : [],
    metaTitle: body.metaTitle || title,
    metaDescription: body.metaDescription || body.excerpt || "",
    createdAt: now,
    updatedAt: now,
  };

  const all = readJson<BlogPost[]>(BLOGS_FILE, DEFAULT_BLOG_POSTS);
  all.unshift(post);
  writeJson(BLOGS_FILE, all);

  const col = await getCollection("blogs");
  if (col) {
    try {
      await col.updateOne({ id: post.id }, { $set: { ...post } }, { upsert: true });
    } catch (err: any) {
      rethrowIfDatabaseRequired(err);
      log.error("blog-store", err.message, { message: "addBlogPostToDb error" });
    }
  }
  return post;
}

export async function updateBlogPostInDb(id: string, updates: Partial<BlogPost>): Promise<BlogPost | null> {
  const all = readJson<BlogPost[]>(BLOGS_FILE, DEFAULT_BLOG_POSTS);
  const idx = all.findIndex((p) => p.id === id);
  const existing = idx >= 0 ? all[idx] : await getBlogPostBySlugFromDb(id);
  if (!existing) return null;

  const now = new Date().toISOString();
  const nextStatus: "draft" | "published" =
    updates.status === "published" ? "published" : updates.status === "draft" ? "draft" : existing.status;

  const updated: BlogPost = {
    ...existing,
    ...updates,
    status: nextStatus,
    publishedAt:
      nextStatus === "published"
        ? existing.publishedAt || updates.publishedAt || now
        : existing.publishedAt,
    updatedAt: now,
  };

  if (idx >= 0) {
    all[idx] = updated;
    writeJson(BLOGS_FILE, all);
  }

  const col = await getCollection("blogs");
  if (col) {
    try {
      await col.updateOne({ id }, { $set: { ...updated } }, { upsert: true });
    } catch (err: any) {
      rethrowIfDatabaseRequired(err);
      log.error("blog-store", err.message, { message: "updateBlogPostInDb error" });
    }
  }
  return updated;
}

export async function deleteBlogPostFromDb(id: string): Promise<boolean> {
  const all = readJson<BlogPost[]>(BLOGS_FILE, DEFAULT_BLOGS_FILE_FALLBACK());
  const filtered = all.filter((p) => p.id !== id);
  writeJson(BLOGS_FILE, filtered);

  const col = await getCollection("blogs");
  if (col) {
    try {
      const res = await col.deleteOne({ id });
      return res.deletedCount > 0;
    } catch (dbErr) {
      rethrowIfDatabaseRequired(dbErr);
    }
  }
  return filtered.length !== all.length;
}

function DEFAULT_BLOGS_FILE_FALLBACK() {
  return DEFAULT_BLOG_POSTS;
}

export async function getBlogCategoriesFromDb(): Promise<BlogCategory[]> {
  const col = await getCollection("blog_categories");
  if (col) {
    try {
      const rows = await col.find({}).sort({ sortOrder: 1, name: 1 }).toArray();
      if (rows.length > 0) {
        return rows.map((r) => ({
          id: String(r.id),
          slug: String(r.slug),
          name: String(r.name),
          sortOrder: Number(r.sortOrder) || 0,
        }));
      }
    } catch (dbErr) {
      rethrowIfDatabaseRequired(dbErr);
    }
  }
  return readJson<BlogCategory[]>(BLOG_CATS_FILE, DEFAULT_BLOG_CATEGORIES);
}

export async function addBlogCategoryToDb(name: string): Promise<BlogCategory> {
  const clean = name.trim();
  const cat: BlogCategory = {
    id: `bcat-${Date.now()}`,
    slug: clean.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
    name: clean,
    sortOrder: 99,
  };
  const list = readJson<BlogCategory[]>(BLOG_CATS_FILE, DEFAULT_BLOG_CATEGORIES);
  list.push(cat);
  writeJson(BLOG_CATS_FILE, list);

  const col = await getCollection("blog_categories");
  if (col) {
    try {
      await col.updateOne({ slug: cat.slug }, { $setOnInsert: { ...cat } }, { upsert: true });
    } catch (dbErr) {
      rethrowIfDatabaseRequired(dbErr);
    }
  }
  return cat;
}

export async function deleteBlogCategoryFromDb(id: string): Promise<boolean> {
  const list = readJson<BlogCategory[]>(BLOG_CATS_FILE, DEFAULT_BLOG_CATEGORIES);
  const filtered = list.filter((c) => c.id !== id);
  writeJson(BLOG_CATS_FILE, filtered);
  const col = await getCollection("blog_categories");
  if (col) {
    try {
      const res = await col.deleteOne({ id });
      return res.deletedCount > 0;
    } catch (dbErr) {
      rethrowIfDatabaseRequired(dbErr);
    }
  }
  return filtered.length !== list.length;
}
