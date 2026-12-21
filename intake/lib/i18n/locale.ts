export const LOCALES = ["zh", "en"] as const;
export type Locale = (typeof LOCALES)[number];

/** The language for anyone who has not chosen one yet: the team works in Chinese. */
export const DEFAULT_LOCALE: Locale = "zh";
export const LOCALE_STORAGE_KEY = "heinzel.locale";

export const LOCALE_LABELS: Record<Locale, string> = {
  zh: "中文",
  en: "English",
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/** A saved choice wins; otherwise Chinese, whatever the browser language. */
export function resolveLocale(stored: string | null): Locale {
  return isLocale(stored) ? stored : DEFAULT_LOCALE;
}

export function htmlLang(locale: Locale): string {
  return locale === "zh" ? "zh-CN" : "en";
}
