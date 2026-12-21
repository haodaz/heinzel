"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { LanguageSwitch } from "./LanguageSwitch";
import { ProfileMenu } from "./ProfileMenu";
import { useLanguage } from "./LanguageProvider";

interface AppHeaderProps {
  /** The view tabs (看板 / 工坊), after the gate. */
  nav?: ReactNode;
}

/**
 * The thin dark top bar: logo, view tabs, the language switch and the profile button at the far right. Nothing else:
 * 好大壮's state lives in the world and the dashboard, a guest's name in the sign-in flow. On phones the language
 * folds into a "⋯" menu; the profile button stays.
 */
export function AppHeader({ nav }: Readonly<AppHeaderProps>) {
  const { t } = useLanguage();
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
        <LanguageSwitch />
      </div>
      <ProfileMenu />
    </header>
  );
}
