"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { LanguageSwitch } from "./LanguageSwitch";
import { ProfileMenu } from "./ProfileMenu";
import { useLanguage } from "./LanguageProvider";
import { useCreatorAwake } from "./useCreatorAwake";

interface AppHeaderProps {
  /** The view tabs (看板 / 工坊), after the gate. */
  nav?: ReactNode;
  /** More chips before the language switch (the sender's name). */
  chips?: ReactNode;
}

/**
 * The thin dark top bar: logo, view tabs, the Product Creator's status, chips, the language switch and the profile
 * button at the far right. On phones it stays one row: the status, chips and language fold into a "⋯" menu (the same
 * elements, shown as a drop-down); the profile button stays.
 */
export function AppHeader({ nav, chips }: Readonly<AppHeaderProps>) {
  const { t } = useLanguage();
  const awake = useCreatorAwake();
  const menuId = useId();
  const [menuOpen, setMenuOpen] = useState(false);

  // Escape closes the open menu, wherever focus is
  useEffect(() => {
    if (!menuOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuOpen]);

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
      <button
        type="button"
        className="chip chip-button topbar-menu"
        aria-label={t("menuLabel")}
        aria-expanded={menuOpen}
        aria-controls={menuId}
        onClick={() => setMenuOpen((open) => !open)}
      >
        <span aria-hidden="true">⋯</span>
      </button>
      <div id={menuId} className={`topbar-right${menuOpen ? " is-open" : ""}`}>
        <p className={`chip creator-status${awake ? " is-awake" : ""}`}>
          {t(awake ? "creatorStatusAwake" : "creatorStatusAsleep")}
        </p>
        {chips}
        <LanguageSwitch />
      </div>
      <ProfileMenu />
    </header>
  );
}
