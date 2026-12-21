"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { fill } from "@/lib/office/bubbles";
import { randomColors, type LookColors, type Palette, type Parts } from "@/lib/world/appearance";
import { LOOK_NAMES, swatchName } from "@/lib/world/lookNames";
import { FACINGS, VISITOR_LOOKS, type VisitorLook } from "@/lib/world/manifest";
import type { Locale } from "@/lib/i18n/locale";
import { useLanguage } from "../LanguageProvider";
import { CtaButton, PixelIcon } from "../ui/kit";
import { RecoloredSprite, loadAppearance } from "./RecoloredSprite";
import { SpriteThumb } from "./SpriteThumb";
import { WorldPanel } from "./WorldPanel";

const PART_NAMES: Record<string, { zh: string; en: string }> = {
  hair: { zh: "发色", en: "Hair" },
  skin: { zh: "肤色", en: "Skin" },
  outfit: { zh: "衣服", en: "Outfit" },
  scale: { zh: "鳞色", en: "Scales" },
};

/** The order of the colour categories: 发色 / 肤色 (鳞色) / 衣服; unknown parts go last. */
const PART_ORDER = ["hair", "skin", "scale", "outfit"];

function partRank(part: string): number {
  const index = PART_ORDER.indexOf(part);
  return index === -1 ? PART_ORDER.length : index;
}

function partLabel(part: string, swatches: string, locale: Locale): string {
  return PART_NAMES[swatches]?.[locale] ?? PART_NAMES[part]?.[locale] ?? part;
}

interface AvatarEditorProps {
  initialLook: VisitorLook;
  initialColors: LookColors | null;
  /** The visitor's display name for the tag under the character's feet (no tag without one). */
  name?: string | null;
  /** The choice is final: save it (device and account). */
  onDone: (look: VisitorLook, colors: LookColors | null) => void;
  onClose: () => void;
  /** Picks for Random (tests pass a fixed sequence). */
  random?: () => number;
}

/**
 * The avatar editor: ONE big panel, like Merry Shipmas's "Edit" screen. Left (about 40 %): a large framed preview, the
 * character drawn big and crisp (whole-number pixel scaling, nearest neighbour; 4× on desktop) standing in a small
 * pixel room, the visitor's name tag under the feet and a rotate button that cycles the five facings. Right: the four
 * looks as large cards, then every colour category at once (发色 / 肤色 or 鳞色 / 衣服) with big swatches and their
 * names, "✓ 使用中" on the chosen ones, then 随机 and a big gold 完成. Phones: the preview on top, the options below.
 */
export function AvatarEditor({ initialLook, initialColors, name = null, onDone, onClose, random = Math.random }: Readonly<AvatarEditorProps>) {
  const { t, locale } = useLanguage();
  const [look, setLook] = useState<VisitorLook>(initialLook);
  const [colors, setColors] = useState<LookColors | null>(initialColors);
  const [turn, setTurn] = useState(0);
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
  const parts = ready ? Object.entries(ready.parts).sort(([a], [b]) => partRank(a) - partRank(b)) : [];
  const facing = FACINGS[turn % FACINGS.length];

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

  const lookLabel = (option: VisitorLook) => `${fill(t("lookOption"), { n: VISITOR_LOOKS.indexOf(option) + 1 })} · ${LOOK_NAMES[option][locale]}`;
  const wearing = <span className="mp-chip mp-chip-teal mp-editor-wearing">✓ {t("avatarWearing")}</span>;

  return (
    <WorldPanel title={t("avatarTitle")} onClose={onClose} wide>
      <div className="mp-editor">
        <figure className="mp-editor-preview">
          <div className="mp-editor-room">
            <span className="mp-editor-window" aria-hidden="true" />
            <span className="mp-editor-shelf" aria-hidden="true" />
            <span className="mp-editor-rug" aria-hidden="true" />
            <div className="mp-editor-figure">
              <RecoloredSprite look={look} colors={colors} facing={facing} label={t("avatarPreview")} />
            </div>
            {name && <figcaption className="mp-editor-tag">{name}</figcaption>}
          </div>
          <button type="button" className="mp-editor-rotate" aria-label={t("avatarRotate")} onClick={() => setTurn((n) => (n + 1) % FACINGS.length)}>
            <span aria-hidden="true">⟳</span>
          </button>
        </figure>

        <div className="mp-editor-side">
          <fieldset className="mp-editor-looks">
            <legend className="mp-editor-legend">{t("avatarCatLook")}</legend>
            <div className="mp-editor-look-row">
              {VISITOR_LOOKS.map((option) => (
                <button key={option} type="button" className="mp-editor-look" aria-pressed={option === look} aria-label={lookLabel(option)} onClick={() => pickLook(option)}>
                  <SpriteThumb id={option} width={112} />
                  <span className="mp-editor-option-name">{LOOK_NAMES[option][locale]}</span>
                  {option === look && wearing}
                </button>
              ))}
            </div>
          </fieldset>

          {!ready && <p className="hint">{t("listLoading")}</p>}
          {parts.map(([part, spec]) => {
            const label = partLabel(part, spec.swatches, locale);
            const chosen = colors?.[part] ?? spec.default;
            return (
              <fieldset key={part} className="mp-editor-part">
                <legend className="mp-editor-legend">{label}</legend>
                <div className="mp-editor-swatches">
                  {(ready?.palette[spec.swatches] ?? []).map((swatch) => {
                    const on = swatch.name === chosen;
                    return (
                      <button
                        key={swatch.name}
                        type="button"
                        className="mp-editor-colour"
                        aria-pressed={on}
                        aria-label={`${label}: ${swatchName(swatch.name, locale)}`}
                        onClick={() => setColors({ ...colors, [part]: swatch.name })}
                      >
                        <span className="swatch" style={{ "--swatch": swatch.ramp[3] ?? swatch.ramp[0] } as CSSProperties} aria-hidden="true" />
                        <span className="mp-editor-option-name">{swatchName(swatch.name, locale)}</span>
                        {on && wearing}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            );
          })}

          <div className="mp-editor-actions">
            <button type="button" className="button mp-editor-random" onClick={() => void randomise()}>
              <PixelIcon name="sparkle" size={18} /> {t("avatarRandom")}
            </button>
            <CtaButton tone="gold" className="mp-editor-done" onClick={() => onDone(look, colors)}>
              {t("avatarDone")}
            </CtaButton>
          </div>
        </div>
      </div>
    </WorldPanel>
  );
}
