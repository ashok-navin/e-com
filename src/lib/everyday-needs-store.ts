import fs from "fs";
import path from "path";
import { getCollection } from "./db";
import { rethrowIfDatabaseRequired, jsonWritesAllowed } from "./data-mode";
import { log } from "./logger";

export interface EverydayNeedItem {
  id: string;
  title: string;
  subtitle?: string;
  image: string;
  iconName: string;
  href: string;
  productId?: string;
}

export interface EverydayNeedsData {
  sectionHeading: string;
  sectionSubtitle: string;
  items: EverydayNeedItem[];
}

const DATA_FILE = path.join(process.cwd(), "src", "data", "everyday-needs.json");

// Mirrors the Buddy Craftwork seed in src/data/everyday-needs.json
const DEFAULT_DATA: EverydayNeedsData = {
  "sectionHeading": "Shop by Your Everyday Needs",
  "sectionSubtitle": "Natural hair care, crafts, oudh, and sacred rituals tailored for daily mindful living.",
  "items": [
    {
      "id": "need_1",
      "title": "Daily Eco Essentials",
      "subtitle": "Pure neem wood & bamboo hair care",
      "image": "/images/buddy/prod-bouquet.png",
      "iconName": "leaf",
      "href": "/category/daily-eco-essentials"
    },
    {
      "id": "need_2",
      "title": "Oudh & Perfumes",
      "subtitle": "Artisanal natural fragrances",
      "image": "atelier:oudh-perfumes",
      "iconName": "sparkles",
      "href": "/category/oudh-perfumes"
    },
    {
      "id": "need_3",
      "title": "8 Herbs Thailam",
      "subtitle": "Traditional herbal care",
      "image": "atelier:8-herbs-thailam",
      "iconName": "droplet",
      "href": "/category/8-herbs-thailam"
    },
    {
      "id": "need_4",
      "title": "Divine & Incense",
      "subtitle": "Sacred home rituals & aromatics",
      "image": "atelier:home-incense-needs",
      "iconName": "flame",
      "href": "/category/home-incense-needs"
    },
    {
      "id": "need_5",
      "title": "Wooden & Bamboo Crafts",
      "subtitle": "Sustainable handcrafted living",
      "image": "/images/buddy/prod-toys.png",
      "iconName": "home",
      "href": "/category/bamboo-crafts"
    }
  ]
};

export async function getEverydayNeedsFromDb(): Promise<EverydayNeedsData> {
  const fallback = getEverydayNeeds();
  const sectionHeading = fallback.sectionHeading || "Shop by Your Gifting Occasion";
  const sectionSubtitle =
    fallback.sectionSubtitle ||
    "Handcrafted bouquets, keychains, magic boxes, and heartfelt gifts for every celebration.";

  try {
    const col = await getCollection("everyday_needs");
    if (col) {
      const doc = await col.findOne({ id: "singleton" });
      if (doc) {
        return {
          sectionHeading: doc.sectionHeading || sectionHeading,
          sectionSubtitle: doc.sectionSubtitle || sectionSubtitle,
          items: Array.isArray(doc.items) && doc.items.length > 0 ? doc.items : fallback.items,
        };
      }
    }
  } catch (err: any) {
    rethrowIfDatabaseRequired(err);
    log.error("everyday-needs-store", err.message, { message: "everyday-needs-store getEverydayNeedsFromDb error" });
  }

  return {
    ...fallback,
    sectionHeading,
    sectionSubtitle,
  };
}

export async function saveEverydayNeedsToDb(data: EverydayNeedsData): Promise<boolean> {
  saveEverydayNeeds(data);

  try {
    const col = await getCollection("everyday_needs");
    if (col) {
      await col.updateOne(
        { id: "singleton" },
        {
          $set: {
            id: "singleton",
            sectionHeading: data.sectionHeading || "Shop by Your Gifting Occasion",
            sectionSubtitle: data.sectionSubtitle || "Handcrafted gifts for every celebration.",
            items: Array.isArray(data.items) ? data.items : [],
            updatedAt: new Date().toISOString(),
          },
        },
        { upsert: true }
      );
      return true;
    }
  } catch (err: any) {
    rethrowIfDatabaseRequired(err);
    log.error("everyday-needs-store", err.message, { message: "everyday-needs-store saveEverydayNeedsToDb error" });
  }

  return true;
}

// ================= Legacy File Helpers (Fallback Only) =================
export function getEverydayNeeds(): EverydayNeedsData {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      return DEFAULT_DATA;
    }
    const raw = fs.readFileSync(DATA_FILE, "utf-8");
    const parsed = JSON.parse(raw);
    return {
      sectionHeading: parsed.sectionHeading || DEFAULT_DATA.sectionHeading,
      sectionSubtitle: parsed.sectionSubtitle || DEFAULT_DATA.sectionSubtitle,
      items: Array.isArray(parsed.items) && parsed.items.length > 0 ? parsed.items : DEFAULT_DATA.items,
    };
  } catch (error) {
    log.error("everyday-needs-store", error, { message: "Failed to read everyday-needs.json" });
    return DEFAULT_DATA;
  }
}

export function saveEverydayNeeds(data: EverydayNeedsData): boolean {
  if (!jsonWritesAllowed()) return true; // database is the store; nothing to write locally
  try {
    const dir = path.dirname(DATA_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), "utf-8");
    return true;
  } catch (error) {
    log.error("everyday-needs-store", error, { message: "Failed to save everyday-needs.json" });
    return false;
  }
}
