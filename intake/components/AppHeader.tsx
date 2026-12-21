"use client";

import { LanguageSwitch } from "./LanguageSwitch";
import { useLanguage } from "./LanguageProvider";

export function AppHeader() {
  const { t } = useLanguage();

  return (
    <header className="app-header">
      <div className="app-header-inner">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            H
          </span>
          <div>
            <h1 className="brand-name">{t("appName")}</h1>
            <p className="brand-tagline">{t("appTagline")}</p>
            <p className="creator-status">{t("creatorStatus")}</p>
          </div>
        </div>
        <LanguageSwitch />
      </div>
    </header>
  );
}
