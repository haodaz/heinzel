// The workshop scene's layout, read from public/office/scene.json (written by the artist, not in code).

import { z } from "zod";
import sceneFile from "../../public/office/scene.json";
import { STATION_IDS, isElfStation, type StationId } from "./stations";

/** A point in percent of the background: x from the left edge, y from the top (where an elf's feet stand). */
export interface ScenePoint {
  x: number;
  y: number;
}

export interface SceneConfig {
  stations: Record<StationId, ScenePoint>;
  /** An elf's height in percent of the background's height (sprites are then scaled by a whole number). */
  elfHeightPct: number;
  /** Optional: where cards sit relative to an elf's station point, in percent of the background. */
  cardOffset: ScenePoint;
}

/** Files of the scene, all served from public/office/ (self-hosted, nothing from a CDN). */
export const OFFICE_BASE = "/office";
export const BACKGROUND_URL = `${OFFICE_BASE}/bg.png`;
export const CARD_URL = `${OFFICE_BASE}/card.png`;

export function elfSpriteUrl(role: string, working: boolean): string {
  return `${OFFICE_BASE}/elves/${role}-${working ? "work" : "idle"}.png`;
}

/** Used for anything scene.json leaves out or gets wrong. */
export const DEFAULT_SCENE: SceneConfig = {
  stations: {
    inbox: { x: 9, y: 74 },
    triage: { x: 24, y: 80 },
    fixer: { x: 42, y: 86 },
    checker: { x: 61, y: 84 },
    analyst: { x: 79, y: 70 },
    reporter: { x: 91, y: 88 },
    creator: { x: 52, y: 62 },
  },
  elfHeightPct: 16,
  cardOffset: { x: 5, y: -4 },
};

const percent = z.number().finite().min(0).max(100);
const pointSchema = z.object({ x: percent, y: percent });
const offsetSchema = z.object({ x: z.number().finite().min(-50).max(50), y: z.number().finite().min(-50).max(50) });

/** Reads one field leniently: a missing or bad value falls back to its default. */
function pick<T>(schema: z.ZodType<T>, value: unknown, fallback: T): T {
  const parsed = schema.safeParse(value);
  return parsed.success ? parsed.data : fallback;
}

function field(value: unknown, key: string): unknown {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>)[key] : undefined;
}

/** Turns the contents of scene.json into a complete layout; never throws. */
export function parseScene(value: unknown): SceneConfig {
  const stations = field(value, "stations");
  return {
    stations: Object.fromEntries(
      STATION_IDS.map((id) => [id, pick(pointSchema, field(stations, id), DEFAULT_SCENE.stations[id])]),
    ) as Record<StationId, ScenePoint>,
    elfHeightPct: pick(z.number().finite().min(1).max(100), field(value, "elfHeightPct"), DEFAULT_SCENE.elfHeightPct),
    cardOffset: pick(offsetSchema, field(value, "cardOffset"), DEFAULT_SCENE.cardOffset),
  };
}

/**
 * The layout the scene uses: public/office/scene.json, bundled at build time (no extra request, no jump
 * while it loads) and checked field by field. Replacing the file and rebuilding moves the stations.
 */
export const SCENE: SceneConfig = parseScene(sceneFile);

/** Where the cards of a station sit: beside the elf at a working station, on the spot elsewhere. */
export function cardAnchor(scene: SceneConfig, station: StationId): ScenePoint {
  const point = scene.stations[station];
  if (!isElfStation(station)) {
    return point;
  }
  const clamp = (n: number) => Math.min(100, Math.max(0, n));
  return { x: clamp(point.x + scene.cardOffset.x), y: clamp(point.y + scene.cardOffset.y) };
}

/**
 * The whole-number scale for the 1x pixel art: the elf comes out as close as possible to
 * elfHeightPct of the scene's height, but never smaller than 1x.
 */
export function pixelScale(sceneHeightPx: number, elfHeightPct: number, spriteHeightPx: number): number {
  if (!(sceneHeightPx > 0) || !(spriteHeightPx > 0)) {
    return 1;
  }
  return Math.max(1, Math.round((sceneHeightPx * elfHeightPct) / 100 / spriteHeightPx));
}

/** Keeps a speech bubble inside the scene: anchored left, centred or right of the elf. */
export function bubbleAlign(x: number): "start" | "center" | "end" {
  if (x < 25) {
    return "start";
  }
  return x > 75 ? "end" : "center";
}
