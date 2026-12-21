export const LOCALES = ["zh", "en"] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_COOKIE = "demo_locale";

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

interface LanguagePreference {
  tag: string;
  weight: number;
  order: number;
}

function parsePreference(part: string, order: number): LanguagePreference {
  const [tag = "", ...params] = part.trim().toLowerCase().split(";");
  const quality = params.map((param) => param.trim()).find((param) => param.startsWith("q="));
  const weight = quality === undefined ? 1 : Number.parseFloat(quality.slice(2));
  return { tag: tag.trim(), weight: Number.isNaN(weight) ? 0 : weight, order };
}

/** The first of zh/en in the browser's Accept-Language header, by preference. */
export function localeFromAcceptLanguage(header: string | null | undefined): Locale {
  const preferences = (header ?? "").split(",").map((part, order) => parsePreference(part, order));
  preferences.sort((a, b) => b.weight - a.weight || a.order - b.order);
  for (const { tag, weight } of preferences) {
    if (weight > 0 && tag.startsWith("zh")) {
      return "zh";
    }
    if (weight > 0 && tag.startsWith("en")) {
      return "en";
    }
  }
  return DEFAULT_LOCALE;
}

/** A saved choice wins; otherwise follow the browser language. */
export function pickLocale(saved: string | undefined, acceptLanguage: string | null | undefined): Locale {
  return isLocale(saved) ? saved : localeFromAcceptLanguage(acceptLanguage);
}
