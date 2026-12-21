"use client";

import { useRef, type PointerEvent, type ReactNode } from "react";
import { useLanguage } from "../LanguageProvider";
import { PixelIcon, StringLights } from "../ui/kit";

interface SidePanelProps {
  /** Desktop: the panel is folded to an icon rail. */
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  /** Phones: the bottom sheet is pulled up (otherwise only the peek bar shows). */
  sheetOpen: boolean;
  onSheetOpenChange: (open: boolean) => void;
  /** The visitor's requests and the big "投递需求" button. */
  children: ReactNode;
  hidden?: boolean;
}

/**
 * The framed panel docked to the right of the world (a bottom sheet on phones): the visitor's own requests as list
 * cards and one big orange "投递需求 / Bring a request" button to the request desk. No form here: anything new goes
 * through the reception elf at /desk.
 */
export function SidePanel({ collapsed, onCollapsedChange, sheetOpen, onSheetOpenChange, children, hidden = false }: Readonly<SidePanelProps>) {
  const { t } = useLanguage();
  const dragStart = useRef<number | null>(null);
  const dragged = useRef(false);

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

  const classes = ["side", "mp-side", collapsed ? "is-collapsed" : "", sheetOpen ? "is-sheet-open" : ""].filter(Boolean);
  return (
    <aside className={classes.join(" ")} aria-label={t("sideTitle")} hidden={hidden}>
      <div className="side-rail">
        <button
          type="button"
          className="side-rail-button side-expand"
          aria-label={t("sideExpand")}
          title={t("sideExpand")}
          onClick={() => onCollapsedChange(false)}
        >
          <PixelIcon name="scroll" size={20} />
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
        <div className="side-head mp-panel-head">
          <PixelIcon name="scroll" size={22} />
          <h2 className="mp-panel-title">{t("sideTitle")}</h2>
          <StringLights count={5} />
          <button
            type="button"
            className="mp-chevron side-collapse"
            aria-label={t("sideCollapse")}
            title={t("sideCollapse")}
            onClick={() => onCollapsedChange(true)}
          >
            <span aria-hidden="true">»</span>
          </button>
        </div>
        <div className="side-panel">{children}</div>
      </div>
    </aside>
  );
}
