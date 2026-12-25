import fs from "fs";
import path from "path";
import { NavItem } from "@/types";
import { getCollection } from "./db";
import { jsonWritesAllowed, rethrowIfDatabaseRequired } from "./data-mode";

const DATA_FILE = path.join(process.cwd(), "src", "data", "navigation.json");

export const DEFAULT_NAV_ITEMS: NavItem[] = [
  { id: "nav-1", label: "Home", href: "/", hasDropdown: false, isVisible: true, sortOrder: 1 },
  { id: "nav-2", label: "Shop", href: "/shop", hasDropdown: true, dropdownType: "megamenu", isVisible: true, sortOrder: 2 },
  { id: "nav-3", label: "Categories", href: "/category", hasDropdown: false, isVisible: true, sortOrder: 3 },
  { id: "nav-4", label: "About Us", href: "/about", hasDropdown: false, isVisible: true, sortOrder: 4 },
  { id: "nav-5", label: "Contact", href: "/contact", hasDropdown: false, isVisible: true, sortOrder: 5 },
];

export async function getNavItemsFromDb(): Promise<NavItem[]> {
  const col = await getCollection("navigation_settings");
  if (col) {
    try {
      const rows = await col.find({}).sort({ sortOrder: 1 }).toArray();
      if (rows.length > 0) {
        return rows.map((r) => ({
          id: String(r.id),
          label: String(r.label),
          href: String(r.href),
          hasDropdown: Boolean(r.hasDropdown),
          dropdownType: r.dropdownType || undefined,
          isVisible: r.isVisible !== false,
          sortOrder: Number(r.sortOrder) || 0,
        }));
      }
    } catch (dbErr) {
      rethrowIfDatabaseRequired(dbErr);
    }
  }

  try {
    if (fs.existsSync(DATA_FILE)) {
      return JSON.parse(fs.readFileSync(DATA_FILE, "utf-8") || "[]");
    }
  } catch {}
  return DEFAULT_NAV_ITEMS;
}

export async function saveNavItemsToDb(items: NavItem[]): Promise<NavItem[]> {
  if (jsonWritesAllowed()) {
    try {
      fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
      fs.writeFileSync(DATA_FILE, JSON.stringify(items, null, 2), "utf-8");
    } catch {}
  }

  const col = await getCollection("navigation_settings");
  if (col) {
    try {
      await col.deleteMany({});
      if (items.length > 0) {
        await col.insertMany(items.map((item) => ({ ...item })));
      }
    } catch (dbErr) {
      rethrowIfDatabaseRequired(dbErr);
    }
  }
  return items;
}
