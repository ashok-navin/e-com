"use client";

import React, { createContext, useContext, useMemo } from "react";
import { makeT, translateMessage, type Locale, type TFunction } from "./core";

const LocaleContext = createContext<Locale>("en");

export function LocaleProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

export function useLocale(): Locale {
  return useContext(LocaleContext);
}

export function useT(): TFunction {
  const locale = useContext(LocaleContext);
  return useMemo(() => makeT(locale), [locale]);
}

/** Translates known fixed English messages (see translateMessage); unknown text is returned unchanged. */
export function useTM(): (message: string) => string {
  const locale = useContext(LocaleContext);
  return useMemo(() => (message: string) => translateMessage(locale, message), [locale]);
}
