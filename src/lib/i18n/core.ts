/**
 * Dependency-free i18n core. Pure functions only (no React, no next/headers) so it can be imported from
 * Server Components, Client Components and tests alike.
 *
 * Server Components: `const t = await getT()` from "@/lib/i18n/server".
 * Client Components: `const t = useT()` from "@/lib/i18n/client".
 */
import { en, type MessageKey } from "./en";
import { ta } from "./ta";

export type Locale = "en" | "ta";
export type { MessageKey };

export const LOCALE_COOKIE = "drbeepys_lang";
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // 1 year
export const DEFAULT_LOCALE: Locale = "en";

export type TFunction = (key: MessageKey, vars?: Record<string, string | number>) => string;

/** BCP 47 tag for date and number formatting. */
export function dateLocale(locale: Locale): string {
  return locale === "ta" ? "ta-IN" : "en-IN";
}

export function normalizeLocale(value: string | null | undefined): Locale {
  return value === "ta" ? "ta" : "en";
}

const dictionaries: Record<Locale, Partial<Record<MessageKey, string>>> = { en, ta };

/** Look up a key; a missing or empty Tamil value falls back to English, an unknown key returns the key. */
export function translate(locale: Locale, key: MessageKey, vars?: Record<string, string | number>): string {
  const raw = dictionaries[locale]?.[key] || en[key] || String(key);
  if (!vars) return raw;
  return raw.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m));
}

export function makeT(locale: Locale): TFunction {
  return (key, vars) => translate(locale, key, vars);
}

let reverse: Map<string, MessageKey> | null = null;

/**
 * Translate a fixed English message that came from shared code or an API (for example the address validation
 * errors in src/lib/indian-address.ts). Only exact matches of an English catalogue value are translated;
 * anything else (server text we do not know, user input) is returned unchanged.
 */
export function translateMessage(locale: Locale, message: string): string {
  if (locale === "en" || !message) return message;
  if (!reverse) {
    reverse = new Map();
    for (const k of Object.keys(en) as MessageKey[]) if (!reverse.has(en[k])) reverse.set(en[k], k);
  }
  const key = reverse.get(message);
  return key ? translate(locale, key) : message;
}
