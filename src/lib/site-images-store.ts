import fs from "fs";
import path from "path";
import { getCollection } from "./db";
import { rethrowIfDatabaseRequired, jsonWritesAllowed } from "./data-mode";
import { log } from "./logger";

export const DEFAULT_SITE_IMAGES: Record<string, string> = {
  home_hero_desktop: "/images/buddy/hero-desktop.png",
  home_hero_mobile_1: "/images/buddy/prod-bouquet.png",
  home_hero_mobile_2: "/images/buddy/prod-magic-box.png",
  home_hero_mobile_3: "/images/buddy/prod-keychains.png",
  home_brand_promise: "/images/buddy/brand-story-banner.png",
  home_lifestyle_family: "/images/buddy/lifestyle-craft.png",
  home_community_bg: "/images/buddy/hero-desktop.png",
  story_hero_slide_1: "/images/buddy/hero-desktop.png",
  story_promise_banner: "/images/buddy/brand-story-banner.png",
  shop_hero_slide_1: "/images/buddy/hero-desktop.png",
  category_header_banner: "/images/buddy/cat-bouquets.png",
  contact_hero_slide_1: "/images/buddy/brand-story-banner.png",
  login_card_image: "/images/buddy/prod-magic-box.png",
  login_bg_banner: "/images/buddy/hero-desktop.png",
};

const IMAGES_FILE = path.join(process.cwd(), "src", "data", "site-images.json");

export function getSiteImagesFromFile(): Record<string, string> {
  try {
    if (fs.existsSync(IMAGES_FILE)) {
      const raw = fs.readFileSync(IMAGES_FILE, "utf-8");
      const parsed = JSON.parse(raw);
      return { ...DEFAULT_SITE_IMAGES, ...parsed };
    }
  } catch (err) {
    log.error("site-images-store", err, { message: "Error reading site-images.json" });
  }
  return { ...DEFAULT_SITE_IMAGES };
}

export function saveSiteImagesToFile(data: Record<string, string>): void {
  if (!jsonWritesAllowed()) return;
  try {
    const dir = path.dirname(IMAGES_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(IMAGES_FILE, JSON.stringify(data, null, 2), "utf-8");
  } catch (err) {
    log.error("site-images-store", err, { message: "Error writing site-images.json" });
  }
}

export async function getSiteImagesFromDb(): Promise<Record<string, string>> {
  const fileData = getSiteImagesFromFile();
  try {
    const col = await getCollection("site_images");
    if (col) {
      const rows = await col.find({}).toArray();
      if (rows.length > 0) {
        const dbData: Record<string, string> = {};
        for (const row of rows) {
          if (row.imageKey && row.url) {
            dbData[String(row.imageKey)] = String(row.url);
          }
        }
        return { ...fileData, ...dbData };
      }
    }
  } catch (err: any) {
    rethrowIfDatabaseRequired(err);
    log.error("site-images-store", err.message, { message: "site-images getSiteImagesFromDb error" });
  }
  return fileData;
}

export async function updateSiteImagesInDb(updates: Record<string, string>): Promise<Record<string, string>> {
  const current = await getSiteImagesFromDb();
  const merged = { ...current, ...updates };

  saveSiteImagesToFile(merged);

  try {
    const col = await getCollection("site_images");
    if (col) {
      const now = new Date().toISOString();
      for (const [key, url] of Object.entries(updates)) {
        if (!key || typeof url !== "string") continue;
        await col.updateOne(
          { imageKey: key },
          { $set: { imageKey: key, url, updatedAt: now } },
          { upsert: true }
        );
      }
    }
  } catch (err: any) {
    rethrowIfDatabaseRequired(err);
    log.error("site-images-store", err.message, { message: "site-images updateSiteImagesInDb error" });
  }

  return merged;
}
