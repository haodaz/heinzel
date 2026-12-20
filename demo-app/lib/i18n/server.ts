import { cookies, headers } from "next/headers";
import { translator, type Translate } from "./dictionary";
import { LOCALE_COOKIE, languageTag, pickLocale, type Locale } from "./locale";

export interface I18n {
  locale: Locale;
  /** BCP 47 tag for Intl formatting. */
  tag: string;
  t: Translate;
}

/** The visitor's language: the saved cookie, else the browser's Accept-Language. */
export async function getI18n(): Promise<I18n> {
  const [cookieStore, headerList] = await Promise.all([cookies(), headers()]);
  const locale = pickLocale(cookieStore.get(LOCALE_COOKIE)?.value, headerList.get("accept-language"));
  return { locale, tag: languageTag(locale), t: translator(locale) };
}
