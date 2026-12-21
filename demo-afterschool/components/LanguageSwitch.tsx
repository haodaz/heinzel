import { setLocale } from "@/app/actions";
import { LOCALES, LOCALE_NAMES, languageTag, type Locale } from "@/lib/i18n/locale";

interface LanguageSwitchProps {
  locale: Locale;
  label: string;
}

/** A plain form, so switching works even before JavaScript has loaded. */
export function LanguageSwitch({ locale, label }: Readonly<LanguageSwitchProps>) {
  return (
    <form action={setLocale} className="language-switch" aria-label={label}>
      {LOCALES.map((option) => (
        <button
          key={option}
          type="submit"
          name="locale"
          value={option}
          lang={languageTag(option)}
          aria-pressed={option === locale}
        >
          {LOCALE_NAMES[option]}
        </button>
      ))}
    </form>
  );
}
