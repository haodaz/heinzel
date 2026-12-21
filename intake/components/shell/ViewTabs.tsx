"use client";

import { VIEWS, type View } from "@/lib/dashboard";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { useLanguage } from "../LanguageProvider";

const VIEW_LABELS: Record<View, MessageKey> = { world: "viewWorld", dashboard: "viewDashboard" };
/** Shown in the bar in this order: 看板 · 工坊. */
const ORDER: readonly View[] = ["dashboard", "world"];

interface ViewTabsProps {
  view: View;
  onView: (view: View) => void;
}

/** The two view tabs in the top bar; the active one is a filled gold pill. */
export function ViewTabs({ view, onView }: Readonly<ViewTabsProps>) {
  const { t } = useLanguage();
  return (
    <nav className="view-tabs" aria-label={t("viewTabsLabel")}>
      {ORDER.filter((option) => VIEWS.includes(option)).map((option) => (
        <button
          key={option}
          type="button"
          className="view-tab"
          aria-pressed={option === view}
          onClick={() => onView(option)}
        >
          {t(VIEW_LABELS[option])}
        </button>
      ))}
    </nav>
  );
}
