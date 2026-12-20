"use client";

import { LanguageSwitch } from "./LanguageSwitch";
import { useLanguage } from "./LanguageProvider";

export function AppHeader() {
  const { t } = useLanguage();

  return (
    <header>
      <h1>{t("appName")}</h1>
      <p>{t("appTagline")}</p>
      <LanguageSwitch />
    </header>
  );
}
