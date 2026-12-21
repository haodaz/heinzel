"use client";

import { useEffect, useRef } from "react";
import {
  PALETTE_URL,
  colorMap,
  parsePalette,
  parseParts,
  partsUrl,
  readColors,
  recolor,
  type LookColors,
  type Palette,
  type Parts,
} from "@/lib/world/appearance";
import { OWNER_SHEET, parseSheet, sheetBase, type AvatarSheet, type Facing, type SheetData, type VisitorLook } from "@/lib/world/manifest";

const jsonCache = new Map<string, Promise<unknown>>();
const imageCache = new Map<string, Promise<HTMLImageElement>>();

function loadJson(url: string): Promise<unknown> {
  let promise = jsonCache.get(url);
  if (!promise) {
    promise = fetch(url).then((response) => (response.ok ? (response.json() as Promise<unknown>) : null));
    promise.catch(() => jsonCache.delete(url));
    jsonCache.set(url, promise);
  }
  return promise;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  let promise = imageCache.get(url);
  if (!promise) {
    promise = new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error(`image ${url}`));
      image.src = url;
    });
    promise.catch(() => imageCache.delete(url));
    imageCache.set(url, promise);
  }
  return promise;
}

/** A look's parts and the swatches (null while loading or when the files are missing). */
export async function loadAppearance(look: VisitorLook): Promise<{ parts: Parts; palette: Palette } | null> {
  const [parts, palette] = await Promise.all([loadJson(partsUrl(look)), loadJson(PALETTE_URL)]);
  const parsedParts = parseParts(parts);
  const parsedPalette = parsePalette(palette);
  return parsedParts && parsedPalette ? { parts: parsedParts, palette: parsedPalette } : null;
}

async function loadSheetData(look: AvatarSheet): Promise<SheetData | null> {
  return parseSheet(await loadJson(`${sheetBase(look)}.json`));
}

interface RecoloredSpriteProps {
  /** A visitor look, or 好大壮's own sheet (never recoloured). */
  look: AvatarSheet;
  colors: LookColors | null;
  /** Width in CSS pixels; the height follows the frame. Left out: the stylesheet sizes it (whole-number pixel scale). */
  width?: number;
  label: string;
  /** Which way the character faces (the editor's rotate button); front by default. */
  facing?: Facing;
}

/** The look's first front-facing frame, recoloured with the chosen swatches and drawn pixel-crisp (live preview). */
export function RecoloredSprite({ look, colors, width, label, facing = "F" }: Readonly<RecoloredSpriteProps>) {
  const canvas = useRef<HTMLCanvasElement>(null);
  // the effect reads the choice back from its text, so it runs once per distinct choice
  const chosen = colors ? JSON.stringify(colors) : null;

  useEffect(() => {
    let active = true;
    (async () => {
      const [sheet, appearance, image] = await Promise.all([
        loadSheetData(look),
        look === OWNER_SHEET ? null : loadAppearance(look),
        loadImage(`${sheetBase(look)}.png`),
      ]);
      const element = canvas.current;
      if (!active || !sheet || !element) return;
      const [from] = sheet.tags.get(`Idle_${facing}`) ?? sheet.tags.get("Idle_F") ?? [0, 0];
      const frame = sheet.frames[from];
      element.width = frame.w;
      element.height = frame.h;
      const context = element.getContext("2d");
      if (!context) return;
      context.imageSmoothingEnabled = false;
      context.clearRect(0, 0, frame.w, frame.h);
      context.drawImage(image, frame.x, frame.y, frame.w, frame.h, 0, 0, frame.w, frame.h);
      if (appearance) {
        const pixels = context.getImageData(0, 0, frame.w, frame.h);
        recolor(pixels.data, colorMap(appearance.parts, appearance.palette, readColors(chosen)));
        context.putImageData(pixels, 0, 0);
      }
    })().catch(() => undefined);
    return () => {
      active = false;
    };
  }, [look, chosen, facing]);

  return (
    <canvas
      ref={canvas}
      className="recolored-sprite"
      style={width === undefined ? undefined : { width }}
      role="img"
      aria-label={label}
      width={128}
      height={104}
    />
  );
}
