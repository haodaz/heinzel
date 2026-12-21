import { cookies } from "next/headers";
import { translator, type Translate } from "./dictionary";
import { LOCALE_COOKIE, languageTag, pickLocale, type Locale } from "./locale";

export interface I18n {
  locale: Locale;
  /** BCP 47 tag for Intl formatting. */
  tag: string;
  t: Translate;
}

/** The visitor's language: the saved cookie, else Chinese. */
export async function getI18n(): Promise<I18n> {
  const cookieStore = await cookies();
  const locale = pickLocale(cookieStore.get(LOCALE_COOKIE)?.value);
  return { locale, tag: languageTag(locale), t: translator(locale) };
}
