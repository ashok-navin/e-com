import { cookies } from "next/headers";
import { LOCALE_COOKIE, makeT, normalizeLocale, type Locale, type TFunction } from "./core";

/** Locale from the `drbeepys_lang` cookie (default English). Server Components and route handlers only. */
export async function getLocale(): Promise<Locale> {
  const store = await cookies();
  return normalizeLocale(store.get(LOCALE_COOKIE)?.value);
}

export async function getT(): Promise<TFunction> {
  return makeT(await getLocale());
}
