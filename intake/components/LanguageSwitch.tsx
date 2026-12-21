"use client";

import { LOCALES, LOCALE_LABELS, htmlLang } from "@/lib/i18n/locale";
import { useLanguage } from "./LanguageProvider";

export function LanguageSwitch() {
  const { locale, setLocale, t } = useLanguage();

  return (
    <fieldset className="language-switch">
      <legend className="visually-hidden">{t("languageSwitchLabel")}</legend>
      {LOCALES.map((option) => (
        <button
          key={option}
          type="button"
          lang={htmlLang(option)}
          aria-pressed={option === locale}
          onClick={() => setLocale(option)}
        >
          {LOCALE_LABELS[option]}
        </button>
      ))}
    </fieldset>
  );
}
