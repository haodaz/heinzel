"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { fill } from "@/lib/office/bubbles";
import { randomColors, type LookColors, type Palette, type Parts } from "@/lib/world/appearance";
import { VISITOR_LOOKS, type VisitorLook } from "@/lib/world/manifest";
import { useLanguage } from "../LanguageProvider";
import { RecoloredSprite, loadAppearance } from "./RecoloredSprite";
import { SpriteThumb } from "./SpriteThumb";
import { WorldPanel } from "./WorldPanel";

const PART_NAMES: Record<string, { zh: string; en: string }> = {
  hair: { zh: "头发", en: "Hair" },
  skin: { zh: "肤色", en: "Skin" },
  outfit: { zh: "衣服", en: "Outfit" },
  scale: { zh: "鳞片", en: "Scales" },
};

interface AvatarEditorProps {
  initialLook: VisitorLook;
  initialColors: LookColors | null;
  /** The choice is final: save it (device and account). */
  onDone: (look: VisitorLook, colors: LookColors | null) => void;
  onClose: () => void;
  /** Picks for Random (tests pass a fixed sequence). */
  random?: () => number;
}

/**
 * The avatar editor, its own panel: step 1 the look, step 2 the colours of each part, with a live preview beside
 * both steps, Random and Done. Opens after registering and from the profile menu's 换造型.
 */
export function AvatarEditor({ initialLook, initialColors, onDone, onClose, random = Math.random }: Readonly<AvatarEditorProps>) {
  const { t, locale } = useLanguage();
  const [step, setStep] = useState<1 | 2>(1);
  const [look, setLook] = useState<VisitorLook>(initialLook);
  const [colors, setColors] = useState<LookColors | null>(initialColors);
  const [appearance, setAppearance] = useState<{ look: VisitorLook; parts: Parts; palette: Palette } | null>(null);

  useEffect(() => {
    let active = true;
    void loadAppearance(look).then((loaded) => {
      if (active && loaded) setAppearance({ look, ...loaded });
    });
    return () => {
      active = false;
    };
  }, [look]);

  const ready = appearance?.look === look ? appearance : null;

  function pickLook(next: VisitorLook) {
    setLook(next);
    // each look has its own parts: keep only the colours of parts it shares
    setColors(null);
  }

  async function randomise() {
    const next = VISITOR_LOOKS[Math.floor(random() * VISITOR_LOOKS.length) % VISITOR_LOOKS.length];
    setLook(next);
    const loaded = await loadAppearance(next);
    setColors(loaded ? randomColors(loaded.parts, loaded.palette, random) : null);
  }

  return (
    <WorldPanel title={t("avatarTitle")} onClose={onClose}>
      <div className="avatar-editor">
        <ol className="avatar-steps" aria-label={t("avatarStepsLabel")}>
          <li aria-current={step === 1 ? "step" : undefined}>{t("avatarStepLook")}</li>
          <li aria-current={step === 2 ? "step" : undefined}>{t("avatarStepColours")}</li>
        </ol>
        <div className="avatar-body">
          <figure className="avatar-preview">
            <RecoloredSprite look={look} colors={colors} width={128} label={t("avatarPreview")} />
            <figcaption className="caps">{t("avatarPreview")}</figcaption>
          </figure>
          {step === 1 ? (
            <fieldset className="avatar-looks">
              <legend className="visually-hidden">{t("avatarStepLook")}</legend>
              {VISITOR_LOOKS.map((option, i) => (
                <button
                  key={option}
                  type="button"
                  className="look-option"
                  aria-pressed={option === look}
                  aria-label={fill(t("lookOption"), { n: i + 1 })}
                  onClick={() => pickLook(option)}
                >
                  <SpriteThumb id={option} width={64} />
                </button>
              ))}
            </fieldset>
          ) : (
            <div className="avatar-parts">
              {!ready && <p className="hint">{t("listLoading")}</p>}
              {ready &&
                Object.entries(ready.parts).map(([part, spec]) => {
                  const current = colors?.[part] ?? spec.default;
                  const name = PART_NAMES[part]?.[locale] ?? part;
                  return (
                    <fieldset key={part} className="avatar-part">
                      <legend>{name}</legend>
                      {(ready.palette[spec.swatches] ?? []).map((swatch) => (
                        <button
                          key={swatch.name}
                          type="button"
                          className="swatch"
                          aria-pressed={swatch.name === current}
                          aria-label={`${name}: ${swatch.name}`}
                          title={swatch.name}
                          style={{ "--swatch": swatch.ramp[3] ?? swatch.ramp[0] } as CSSProperties}
                          onClick={() => setColors({ ...colors, [part]: swatch.name })}
                        />
                      ))}
                    </fieldset>
                  );
                })}
            </div>
          )}
        </div>
        <div className="actions avatar-actions">
          <button type="button" className="button" onClick={() => void randomise()}>
            {t("avatarRandom")}
          </button>
          {step === 2 && (
            <button type="button" className="button" onClick={() => setStep(1)}>
              {t("avatarBack")}
            </button>
          )}
          {step === 1 && (
            <button type="button" className="button" onClick={() => setStep(2)}>
              {t("avatarNext")}
            </button>
          )}
          <button type="button" className="button button-primary" onClick={() => onDone(look, colors)}>
            {t("avatarDone")}
          </button>
        </div>
      </div>
    </WorldPanel>
  );
}
