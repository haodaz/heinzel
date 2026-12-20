"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { readDeviceValue, subscribeToDeviceValues, writeDeviceValue } from "@/lib/deviceStorage";
import { dictionary, type MessageKey } from "@/lib/i18n/dictionary";
import { DEFAULT_LOCALE, LOCALE_STORAGE_KEY, htmlLang, resolveLocale, type Locale } from "@/lib/i18n/locale";

interface LanguageContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: MessageKey) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function getClientLocale(): Locale {
  return resolveLocale(readDeviceValue(LOCALE_STORAGE_KEY), window.navigator.language);
}

function getServerLocale(): Locale {
  return DEFAULT_LOCALE;
}

export function LanguageProvider({ children }: Readonly<{ children: ReactNode }>) {
  const locale = useSyncExternalStore(subscribeToDeviceValues, getClientLocale, getServerLocale);

  useEffect(() => {
    document.documentElement.lang = htmlLang(locale);
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    writeDeviceValue(LOCALE_STORAGE_KEY, next);
  }, []);

  const value = useMemo<LanguageContextValue>(
    () => ({ locale, setLocale, t: (key) => dictionary[locale][key] }),
    [locale, setLocale],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const value = useContext(LanguageContext);
  if (value === null) {
    throw new Error("useLanguage must be used inside LanguageProvider");
  }
  return value;
}
