"use client";

import type { ReactNode } from "react";
import { LanguageSwitch } from "./LanguageSwitch";
import { useLanguage } from "./LanguageProvider";
import { useCreatorAwake } from "./useCreatorAwake";

interface AppHeaderProps {
  /** The view tabs (看板 / 工坊), after the gate. */
  nav?: ReactNode;
  /** More chips before the language switch (the sender's name). */
  chips?: ReactNode;
}

/** The thin dark top bar: logo, view tabs, the Product Creator's status, chips and the language switch. */
export function AppHeader({ nav, chips }: Readonly<AppHeaderProps>) {
  const { t } = useLanguage();
  const awake = useCreatorAwake();

  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true">
          H
        </span>
        <div className="brand-text">
          <h1 className="brand-name">{t("appName")}</h1>
          <p className="brand-tagline">{t("appTagline")}</p>
        </div>
      </div>
      {nav}
      <div className="topbar-right">
        <p className={`chip creator-status${awake ? " is-awake" : ""}`}>
          {t(awake ? "creatorStatusAwake" : "creatorStatusAsleep")}
        </p>
        {chips}
        <LanguageSwitch />
      </div>
    </header>
  );
}
