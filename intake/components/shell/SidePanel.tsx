"use client";

import { useId, useRef, type PointerEvent, type ReactNode } from "react";
import { SIDE_TABS, type SideTab } from "@/lib/dashboard";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { useLanguage } from "../LanguageProvider";

const TAB_LABELS: Record<SideTab, MessageKey> = { requests: "sideTabRequests", send: "sideTabSend" };
const TAB_ICONS: Record<SideTab, string> = { requests: "☰", send: "✉" };

interface SidePanelProps {
  tab: SideTab;
  onTab: (tab: SideTab) => void;
  /** Desktop: the panel is folded to an icon rail. */
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  /** Phones: the bottom sheet is pulled up (otherwise only the peek bar shows). */
  sheetOpen: boolean;
  onSheetOpenChange: (open: boolean) => void;
  panels: Record<SideTab, ReactNode>;
  hidden?: boolean;
}

/**
 * The panel docked to the right of the world (a bottom sheet on phones) with two tabs: every request, and the
 * request form. Both stay mounted so a half-written request survives switching tabs or views.
 */
export function SidePanel({
  tab,
  onTab,
  collapsed,
  onCollapsedChange,
  sheetOpen,
  onSheetOpenChange,
  panels,
  hidden = false,
}: Readonly<SidePanelProps>) {
  const { t } = useLanguage();
  const id = useId();
  const dragStart = useRef<number | null>(null);
  const dragged = useRef(false);

  function choose(next: SideTab) {
    onTab(next);
    onCollapsedChange(false);
    onSheetOpenChange(true);
  }

  // phones: drag the handle up to open the sheet, down to close it; a tap toggles it
  function handleDown(event: PointerEvent<HTMLButtonElement>) {
    dragStart.current = event.clientY;
    dragged.current = false;
  }

  function handleUp(event: PointerEvent<HTMLButtonElement>) {
    const start = dragStart.current;
    dragStart.current = null;
    if (start === null) return;
    const dy = event.clientY - start;
    if (Math.abs(dy) > 24) {
      dragged.current = true;
      onSheetOpenChange(dy < 0);
    }
  }

  const classes = ["side", collapsed ? "is-collapsed" : "", sheetOpen ? "is-sheet-open" : ""].filter(Boolean);
  return (
    <aside className={classes.join(" ")} aria-label={t("sideTabsLabel")} hidden={hidden}>
      <div className="side-rail">
        {SIDE_TABS.map((option) => (
          <button
            key={option}
            type="button"
            className={`side-rail-button${option === tab ? " is-active" : ""}`}
            aria-label={t(TAB_LABELS[option])}
            title={t(TAB_LABELS[option])}
            onClick={() => choose(option)}
          >
            <span aria-hidden="true">{TAB_ICONS[option]}</span>
          </button>
        ))}
        <button
          type="button"
          className="side-rail-button side-expand"
          aria-label={t("sideExpand")}
          title={t("sideExpand")}
          onClick={() => onCollapsedChange(false)}
        >
          <span aria-hidden="true">«</span>
        </button>
      </div>
      <div className="side-body">
        <button
          type="button"
          className="side-handle"
          aria-label={t(sheetOpen ? "sideCollapse" : "sideExpand")}
          aria-expanded={sheetOpen}
          onPointerDown={handleDown}
          onPointerUp={handleUp}
          onClick={() => {
            // a drag already decided; a plain tap (or Enter) toggles
            if (dragged.current) {
              dragged.current = false;
            } else {
              onSheetOpenChange(!sheetOpen);
            }
          }}
        />
        <div className="side-head">
          <div className="side-tabs" role="tablist" aria-label={t("sideTabsLabel")}>
            {SIDE_TABS.map((option) => (
              <button
                key={option}
                id={`${id}-tab-${option}`}
                type="button"
                role="tab"
                className="side-tab"
                aria-selected={option === tab}
                aria-controls={`${id}-panel-${option}`}
                tabIndex={option === tab ? 0 : -1}
                onClick={() => choose(option)}
                onKeyDown={(event) => {
                  if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
                    event.preventDefault();
                    const next = SIDE_TABS[(SIDE_TABS.indexOf(option) + 1) % SIDE_TABS.length];
                    choose(next);
                    document.getElementById(`${id}-tab-${next}`)?.focus();
                  }
                }}
              >
                {t(TAB_LABELS[option])}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="side-collapse"
            aria-label={t("sideCollapse")}
            title={t("sideCollapse")}
            onClick={() => onCollapsedChange(true)}
          >
            <span aria-hidden="true">»</span>
          </button>
        </div>
        {SIDE_TABS.map((option) => (
          <div
            key={option}
            id={`${id}-panel-${option}`}
            className="side-panel"
            role="tabpanel"
            aria-labelledby={`${id}-tab-${option}`}
            hidden={option !== tab}
          >
            {panels[option]}
          </div>
        ))}
      </div>
    </aside>
  );
}
