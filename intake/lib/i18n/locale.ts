export const LOCALES = ["zh", "en"] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_STORAGE_KEY = "heinzel.locale";

export const LOCALE_LABELS: Record<Locale, string> = {
  zh: "中文",
  en: "English",
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/** A saved choice wins; otherwise follow the browser language. */
export function resolveLocale(stored: string | null, browserLanguage: string | undefined): Locale {
  if (isLocale(stored)) {
    return stored;
  }
  if (browserLanguage?.toLowerCase().startsWith("zh")) {
    return "zh";
  }
  return DEFAULT_LOCALE;
}

export function htmlLang(locale: Locale): string {
  return locale === "zh" ? "zh-CN" : "en";
}
