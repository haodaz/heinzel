"use client";

import { LanguageSwitch } from "./LanguageSwitch";
import { useLanguage } from "./LanguageProvider";
import { useCreatorAwake } from "./useCreatorAwake";

export function AppHeader() {
  const { t } = useLanguage();
  const awake = useCreatorAwake();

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
            <p className="creator-status">{t(awake ? "creatorStatusAwake" : "creatorStatusAsleep")}</p>
          </div>
        </div>
        <LanguageSwitch />
      </div>
    </header>
  );
}
