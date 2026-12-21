"use client";

import { fill } from "@/lib/office/bubbles";
import { VISITOR_LOOKS, type VisitorLook } from "@/lib/world/manifest";
import { useLanguage } from "../LanguageProvider";
import { SpriteThumb } from "./SpriteThumb";

interface LookPickerProps {
  current: VisitorLook | null;
  onPick: (look: VisitorLook) => void;
}

/** Four looks to walk into the workshop as; the choice is remembered on this device. */
export function LookPicker({ current, onPick }: Readonly<LookPickerProps>) {
  const { t } = useLanguage();
  return (
    <div className="look-picker" role="group" aria-labelledby="look-title">
      <h3 id="look-title" className="look-title">
        {t("lookTitle")}
      </h3>
      <p className="hint">{t("lookHint")}</p>
      <div className="look-options">
        {VISITOR_LOOKS.map((look, i) => (
          <button
            key={look}
            type="button"
            className="look-option"
            aria-pressed={current === look}
            onClick={() => onPick(look)}
          >
            <SpriteThumb id={look} width={96} />
            <span>{fill(t("lookOption"), { n: i + 1 })}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
