// The avatar editor's colours: each visitor sheet's recolourable parts (public/world/appearance/<look>.parts.json:
// the base ramp of six colours the sheet is drawn in, and which swatch family it takes) and the swatches
// (palette.json). A choice maps every base colour of a part to the same step of the chosen swatch's ramp; the sheet
// is recoloured pixel by pixel. Pure (the canvas work is in the callers), tested.

import type { VisitorLook } from "./manifest";

export const APPEARANCE_DIR = "/world/appearance";
export const LOOK_COLORS_KEY = "heinzel.lookColors";

export interface Swatch {
  name: string;
  ramp: string[];
}

export type Palette = Record<string, Swatch[]>;

export interface PartSpec {
  swatches: string;
  default: string;
  base: string[];
}

export type Parts = Record<string, PartSpec>;

/** Part → chosen swatch name ({ hair: "Ember", outfit: "River" }). */
export type LookColors = Record<string, string>;

export function partsUrl(look: VisitorLook): string {
  return `${APPEARANCE_DIR}/${look}.parts.json`;
}

export const PALETTE_URL = `${APPEARANCE_DIR}/palette.json`;

const HEX = /^#[0-9a-f]{6}$/i;
const PART = /^[a-z]{1,16}$/;
const NAME = /^[A-Za-z][A-Za-z -]{0,23}$/;

const isRamp = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length > 0 && value.length <= 12 && value.every((c) => typeof c === "string" && HEX.test(c));

/** palette.json's swatch families, or null when it is not one. */
export function parsePalette(json: unknown): Palette | null {
  const swatches = (json as { swatches?: unknown } | null)?.swatches;
  if (typeof swatches !== "object" || swatches === null) return null;
  const palette: Palette = {};
  for (const [family, list] of Object.entries(swatches)) {
    if (!Array.isArray(list)) continue;
    palette[family] = list.filter(
      (s): s is Swatch => typeof s?.name === "string" && NAME.test(s.name) && isRamp(s.ramp),
    );
  }
  return Object.keys(palette).length > 0 ? palette : null;
}

/** A sheet's parts file, or null when it is not one. */
export function parseParts(json: unknown): Parts | null {
  if (typeof json !== "object" || json === null) return null;
  const parts: Parts = {};
  for (const [part, spec] of Object.entries(json as Record<string, unknown>)) {
    const s = spec as Partial<PartSpec> | null;
    if (PART.test(part) && typeof s?.swatches === "string" && typeof s.default === "string" && isRamp(s.base)) {
      parts[part] = { swatches: s.swatches, default: s.default, base: s.base };
    }
  }
  return Object.keys(parts).length > 0 ? parts : null;
}

/** A stored choice, checked (at most 8 parts, plain names), or null. Used for the device and the account. */
export function sanitizeColors(value: unknown): LookColors | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const entries = Object.entries(value as Record<string, unknown>).filter(
    (entry): entry is [string, string] => PART.test(entry[0]) && typeof entry[1] === "string" && NAME.test(entry[1]),
  );
  return entries.length > 0 && entries.length <= 8 ? Object.fromEntries(entries) : null;
}

/** Reads a stored choice from its JSON text (the device). */
export function readColors(text: string | null): LookColors | null {
  if (!text) return null;
  try {
    return sanitizeColors(JSON.parse(text));
  } catch {
    return null;
  }
}

const rgb = (hex: string): number => Number.parseInt(hex.slice(1), 16);

/** Base colour → new colour (as 0xRRGGBB) for every part whose chosen swatch differs from the one it is drawn in. */
export function colorMap(parts: Parts, palette: Palette, colors: LookColors | null): Map<number, number> {
  const map = new Map<number, number>();
  for (const [part, spec] of Object.entries(parts)) {
    const name = colors?.[part];
    if (!name || name === spec.default) continue;
    const swatch = palette[spec.swatches]?.find((s) => s.name === name);
    if (!swatch) continue;
    spec.base.forEach((base, i) => {
      const to = swatch.ramp[Math.min(i, swatch.ramp.length - 1)];
      if (to.toLowerCase() !== base.toLowerCase()) map.set(rgb(base), rgb(to));
    });
  }
  return map;
}

/** Recolours RGBA pixels in place: an opaque pixel whose colour is in the map takes the new colour. */
export function recolor(data: Uint8ClampedArray, map: ReadonlyMap<number, number>): void {
  if (map.size === 0) return;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const to = map.get((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
    if (to === undefined) continue;
    data[i] = (to >> 16) & 255;
    data[i + 1] = (to >> 8) & 255;
    data[i + 2] = to & 255;
  }
}

/** A random swatch for every part (`random` returns [0, 1)). */
export function randomColors(parts: Parts, palette: Palette, random: () => number = Math.random): LookColors {
  const colors: LookColors = {};
  for (const [part, spec] of Object.entries(parts)) {
    const list = palette[spec.swatches] ?? [];
    if (list.length > 0) colors[part] = list[Math.floor(random() * list.length) % list.length].name;
  }
  return colors;
}

/** A stable key for a choice (texture caches). */
export function colorsKey(colors: LookColors | null): string {
  if (!colors) return "";
  return Object.keys(colors)
    .sort((a, b) => a.localeCompare(b))
    .map((part) => `${part}=${colors[part]}`)
    .join(",");
}
