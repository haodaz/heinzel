"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { fill } from "@/lib/office/bubbles";
import { randomColors, type LookColors, type Palette, type Parts } from "@/lib/world/appearance";
import { LOOK_NAMES, ROTATIONS, swatchName, type Rotation } from "@/lib/world/lookNames";
import { VISITOR_LOOKS, type VisitorLook } from "@/lib/world/manifest";
import { useLanguage } from "../LanguageProvider";
import { CtaButton, PixelIcon } from "../ui/kit";
import { RecoloredSprite, loadAppearance } from "./RecoloredSprite";
import { SpriteThumb } from "./SpriteThumb";
import { WorldPanel } from "./WorldPanel";

/** The categories on the right: the look itself, then one per recolourable part. */
type Category = "look" | string;

const PART_NAMES: Record<string, { zh: string; en: string }> = {
  hair: { zh: "发色", en: "Hair" },
  skin: { zh: "肤色", en: "Skin" },
  outfit: { zh: "衣服", en: "Outfit" },
  scale: { zh: "鳞色", en: "Scales" },
};

interface AvatarEditorProps {
  initialLook: VisitorLook;
  initialColors: LookColors | null;
  /** The visitor's name for the tag under the preview. */
  name?: string | null;
  /** The choice is final: save it (device and account). */
  onDone: (look: VisitorLook, colors: LookColors | null) => void;
  onClose: () => void;
  /** Picks for Random (tests pass a fixed sequence). */
  random?: () => number;
}

/**
 * The avatar editor, Merry Shipmas "Edit" style: on the left a big framed preview, the character standing in a
 * little pixel room with a name tag and a rotate button; on the right the category tiles (造型 / 发色 / 肤色 or 鳞色 /
 * 衣服, each with a small thumbnail), the chosen option's name with "✓ 使用中", the options grid (sprites for looks,
 * colour dots with their names for parts, a check on the chosen one), Random and a big gold Done.
 */
export function AvatarEditor({ initialLook, initialColors, name = null, onDone, onClose, random = Math.random }: Readonly<AvatarEditorProps>) {
  const { t, locale } = useLanguage();
  const [look, setLook] = useState<VisitorLook>(initialLook);
  const [colors, setColors] = useState<LookColors | null>(initialColors);
  const [category, setCategory] = useState<Category>("look");
  const [rotation, setRotation] = useState(0);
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
  const parts = ready ? Object.entries(ready.parts) : [];
  const facing: Rotation = ROTATIONS[rotation % ROTATIONS.length];

  function pickLook(next: VisitorLook) {
    setLook(next);
    // each look has its own parts and colours
    setColors(null);
  }

  async function randomise() {
    const next = VISITOR_LOOKS[Math.floor(random() * VISITOR_LOOKS.length) % VISITOR_LOOKS.length];
    setLook(next);
    const loaded = await loadAppearance(next);
    setColors(loaded ? randomColors(loaded.parts, loaded.palette, random) : null);
  }

  const lookIndex = VISITOR_LOOKS.indexOf(look);
  const lookLabel = (option: VisitorLook) => `${fill(t("lookOption"), { n: VISITOR_LOOKS.indexOf(option) + 1 })} · ${LOOK_NAMES[option][locale]}`;
  const activePart = category === "look" ? null : (ready?.parts[category] ?? null);
  const activeSwatches = activePart && ready ? (ready.palette[activePart.swatches] ?? []) : [];
  const currentSwatch = activePart ? (colors?.[category] ?? activePart.default) : null;
  const wearing = category === "look" ? LOOK_NAMES[look][locale] : swatchName(currentSwatch ?? "", locale);

  return (
    <WorldPanel title={t("avatarTitle")} onClose={onClose}>
      <div className="mp-editor">
        <figure className="mp-editor-preview">
          <div className="mp-editor-room">
            <span className="mp-editor-window" aria-hidden="true" />
            <span className="mp-editor-shelf" aria-hidden="true" />
            <div className={`mp-editor-figure${facing.mirror ? " is-mirrored" : ""}`}>
              <RecoloredSprite look={look} colors={colors} width={176} facing={facing.facing} label={t("avatarPreview")} />
            </div>
          </div>
          <figcaption className="mp-editor-tag">{name ?? LOOK_NAMES[look][locale]}</figcaption>
          <button type="button" className="mp-editor-rotate" aria-label={t("avatarRotate")} onClick={() => setRotation((r) => (r + 1) % ROTATIONS.length)}>
            <span aria-hidden="true">⟳</span>
          </button>
        </figure>
        <div className="mp-editor-side">
          <div className="mp-editor-tiles" role="group" aria-label={t("avatarCategories")}>
            <button type="button" className="mp-editor-tile" aria-pressed={category === "look"} onClick={() => setCategory("look")}>
              <SpriteThumb id={look} width={40} crop="portrait" />
              <span>{t("avatarCatLook")}</span>
            </button>
            {parts.map(([part, spec]) => {
              const chosen = colors?.[part] ?? spec.default;
              const swatch = ready?.palette[spec.swatches]?.find((s) => s.name === chosen);
              return (
                <button key={part} type="button" className="mp-editor-tile" aria-pressed={category === part} onClick={() => setCategory(part)}>
                  <span className="mp-editor-tile-swatch" style={{ "--swatch": swatch?.ramp[3] ?? "#888" } as CSSProperties} aria-hidden="true" />
                  <span>{PART_NAMES[spec.swatches]?.[locale] ?? PART_NAMES[part]?.[locale] ?? part}</span>
                </button>
              );
            })}
          </div>
          <p className="mp-editor-wearing">
            <strong>{wearing}</strong>
            <span className="mp-chip mp-chip-teal">✓ {t("avatarWearing")}</span>
          </p>
          {category === "look" ? (
            <fieldset className="mp-editor-options">
              <legend className="visually-hidden">{t("avatarCatLook")}</legend>
              {VISITOR_LOOKS.map((option) => (
                <button key={option} type="button" className="mp-editor-option" aria-pressed={option === look} aria-label={lookLabel(option)} onClick={() => pickLook(option)}>
                  <SpriteThumb id={option} width={64} />
                  <span className="mp-editor-option-name">{LOOK_NAMES[option][locale]}</span>
                  {option === look && (
                    <span className="mp-editor-check" aria-hidden="true">
                      ✓
                    </span>
                  )}
                </button>
              ))}
            </fieldset>
          ) : (
            <fieldset className="mp-editor-options is-colours">
              <legend className="visually-hidden">{PART_NAMES[category]?.[locale] ?? category}</legend>
              {!ready && <p className="hint">{t("listLoading")}</p>}
              {activeSwatches.map((swatch) => (
                <button
                  key={swatch.name}
                  type="button"
                  className="mp-editor-colour"
                  aria-pressed={swatch.name === currentSwatch}
                  aria-label={swatchName(swatch.name, locale)}
                  onClick={() => setColors({ ...colors, [category]: swatch.name })}
                >
                  <span className="swatch" style={{ "--swatch": swatch.ramp[3] ?? swatch.ramp[0] } as CSSProperties} aria-hidden="true">
                    {swatch.name === currentSwatch && "✓"}
                  </span>
                  <span className="mp-editor-option-name">{swatchName(swatch.name, locale)}</span>
                </button>
              ))}
            </fieldset>
          )}
          <p className="hint">{fill(t("avatarLookOf"), { n: lookIndex + 1, total: VISITOR_LOOKS.length })}</p>
          <div className="mp-editor-actions">
            <button type="button" className="button" onClick={() => void randomise()}>
              <PixelIcon name="sparkle" size={16} /> {t("avatarRandom")}
            </button>
            <CtaButton tone="gold" onClick={() => onDone(look, colors)}>
              {t("avatarDone")}
            </CtaButton>
          </div>
        </div>
      </div>
    </WorldPanel>
  );
}
