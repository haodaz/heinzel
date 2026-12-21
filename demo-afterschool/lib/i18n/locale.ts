export const LOCALES = ["zh", "en"] as const;
export type Locale = (typeof LOCALES)[number];

/** The language for anyone who has not chosen one yet: the schools work in Chinese. */
export const DEFAULT_LOCALE: Locale = "zh";
export const LOCALE_COOKIE = "afterschool_locale";

export const LOCALE_NAMES: Record<Locale, string> = {
  zh: "中文",
  en: "English",
};

export function isLocale(value: unknown): value is Locale {
  return value === "zh" || value === "en";
}

/** BCP 47 tag for html lang and Intl formatting. */
export function languageTag(locale: Locale): string {
  return locale === "zh" ? "zh-CN" : "en";
}

/** A saved choice wins; otherwise Chinese, whatever the browser language. */
export function pickLocale(saved: string | undefined): Locale {
  return isLocale(saved) ? saved : DEFAULT_LOCALE;
}
