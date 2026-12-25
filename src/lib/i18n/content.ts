/**
 * Localised catalogue content (product and category names/descriptions).
 * Pure functions, no React / next/headers: safe to import from Server and Client Components and tests.
 * The Tamil text is entered by the store owner; when it is empty we always fall back to English.
 */
import type { Locale } from "./core";

interface Localizable {
  name?: string | null;
  displayName?: string | null;
  description?: string | null;
  nameTa?: string | null;
  descriptionTa?: string | null;
}

function clean(v: string | null | undefined): string {
  return typeof v === "string" ? v.trim() : "";
}

/** Product/category name for the locale: Tamil when chosen and non-empty, else the English display name / name. */
export function localizedName(item: Localizable, locale: Locale): string {
  if (locale === "ta") {
    const ta = clean(item.nameTa);
    if (ta) return ta;
  }
  return clean(item.displayName) || clean(item.name) || "";
}

/** Description for the locale: Tamil when chosen and non-empty, else the English description. */
export function localizedDescription(item: Localizable, locale: Locale): string {
  if (locale === "ta") {
    const ta = clean(item.descriptionTa);
    if (ta) return ta;
  }
  return item.description || "";
}

/** True when the Tamil name should win for this item and locale. */
export function hasTamilName(item: Localizable, locale: Locale): boolean {
  return locale === "ta" && clean(item.nameTa) !== "";
}

/** Normalises admin input: trimmed string, or null when blank. */
export function cleanTamilInput(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}
