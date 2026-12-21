"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { useLanguage } from "../LanguageProvider";

interface WorldPanelProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** A big panel (the avatar editor): nearly the whole window. */
  wide?: boolean;
}

/** A modal panel over the workshop for the request form or the list (Escape or Close returns to walking). */
export function WorldPanel({ title, onClose, children, wide = false }: Readonly<WorldPanelProps>) {
  const { t } = useLanguage();
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) {
      if (typeof element.showModal === "function") {
        element.showModal();
      } else {
        element.setAttribute("open", "");
      }
    }
  }, []);

  return (
    <dialog ref={dialog} className={`world-panel${wide ? " is-wide" : ""}`} aria-labelledby={titleId} onClose={onClose}>
      <div className="world-panel-head">
        <h2 id={titleId} className="card-title">
          {title}
        </h2>
        <button type="button" className="button button-small" onClick={onClose}>
          {t("panelClose")}
        </button>
      </div>
      <div className="stack world-panel-body">{children}</div>
    </dialog>
  );
}
