// A room's furniture layout: a list of items {kind, x, z, rotation, variant, y} on the floor, read from the room's
// layout file and checked against the prop catalogue. Pure, so parsing, footprints and the JSON the place mode
// copies out are tested.

import type { Placement } from "./building";
import { CATALOGUE, catalogueEntry, isPropKind, variantOf, type PropKind } from "./catalogue";
import type { Box } from "./layout-types";

/** Quarter turns: 0 faces the camera (+z), 1 faces right (+x), 2 faces the back wall, 3 faces left. */
export type Rotation = 0 | 1 | 2 | 3;

export interface LayoutItem {
  kind: PropKind;
  x: number;
  z: number;
  rotation: Rotation;
  variant: string;
  /** Height of its base above the floor (wall and hanging pieces; 0 for floor pieces). */
  y: number;
}

export interface ParsedLayout {
  items: LayoutItem[];
  /** Why items were dropped or fixed (shown in the place mode, logged in tests). */
  problems: string[];
}

/** Positions snap to this grid when placed or moved, and are written out rounded to it. */
export const LAYOUT_STEP = 0.05;

export function snap(value: number, step = LAYOUT_STEP): number {
  return Number((Math.round(value / step) * step).toFixed(6));
}

function round(value: number): number {
  return Number(snap(value).toFixed(2));
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function parseItem(raw: unknown, index: number, room: Box | null, problems: string[]): LayoutItem | null {
  if (typeof raw !== "object" || raw === null) {
    problems.push(`item ${index}: not an object`);
    return null;
  }
  const { kind, x, z, rotation, variant, y } = raw as Record<string, unknown>;
  if (!isPropKind(kind)) {
    problems.push(`item ${index}: unknown kind ${JSON.stringify(kind)}`);
    return null;
  }
  if (!isFiniteNumber(x) || !isFiniteNumber(z)) {
    problems.push(`item ${index} (${kind}): x and z must be numbers`);
    return null;
  }
  if (room && (x < room.x0 || x > room.x1 || z < room.z0 || z > room.z1)) {
    problems.push(`item ${index} (${kind}): outside the room at ${x}, ${z}`);
    return null;
  }
  let turn: Rotation = 0;
  if (rotation !== undefined) {
    if (isFiniteNumber(rotation) && Number.isInteger(rotation) && rotation >= 0 && rotation <= 3) {
      turn = rotation as Rotation;
    } else {
      problems.push(`item ${index} (${kind}): rotation must be 0, 1, 2 or 3; using 0`);
    }
  }
  const entry = catalogueEntry(kind);
  if (variant !== undefined && (typeof variant !== "string" || variantOf(kind, variant) !== variant)) {
    problems.push(`item ${index} (${kind}): unknown variant ${JSON.stringify(variant)}; using the default`);
  }
  const height = isFiniteNumber(y) ? y : (entry.y ?? 0);
  return {
    kind,
    x,
    z,
    rotation: turn,
    variant: variantOf(kind, typeof variant === "string" ? variant : undefined),
    y: height,
  };
}

/**
 * Reads a layout file (`{ "items": [...] }` or a bare array). Bad items are dropped and explained; a bad rotation or
 * variant falls back to the default. With `room`, items outside it are dropped too.
 */
export function parseLayout(json: unknown, room: Box | null = null): ParsedLayout {
  const problems: string[] = [];
  const list = Array.isArray(json) ? json : (json as { items?: unknown } | null)?.items;
  if (!Array.isArray(list)) {
    return { items: [], problems: ["a layout is { \"items\": [ ... ] }"] };
  }
  const items: LayoutItem[] = [];
  list.forEach((raw, index) => {
    const item = parseItem(raw, index, room, problems);
    if (item) items.push(item);
  });
  return { items, problems };
}

/** The item's footprint on the floor, turned with it. */
export function itemFootprint(item: Pick<LayoutItem, "kind" | "x" | "z" | "rotation">): Box {
  const { w, d } = CATALOGUE[item.kind];
  const turned = item.rotation % 2 === 1;
  const hw = (turned ? d : w) / 2;
  const hd = (turned ? w : d) / 2;
  return { x0: item.x - hw, z0: item.z - hd, x1: item.x + hw, z1: item.z + hd };
}

/** The footprints nobody walks through: floor pieces that block. */
export function layoutBlockers(items: readonly LayoutItem[]): Box[] {
  return items
    .filter((item) => {
      const entry = catalogueEntry(item.kind);
      return entry.mount === "floor" && entry.blocks;
    })
    .map(itemFootprint);
}

/** What the engine places: the voxel builder, position, turn, glow and scale of every item. */
export function layoutPlacements(items: readonly LayoutItem[]): Placement[] {
  return items.map((item) => {
    const entry = catalogueEntry(item.kind);
    return {
      build: () => entry.build(item.variant),
      x: item.x,
      y: item.y,
      z: item.z,
      rotY: (item.rotation * Math.PI) / 2,
      glow: entry.glow,
      scale: entry.scale,
    };
  });
}

/** The item under a floor point: the topmost (last placed) floor or rug item whose footprint holds it. */
export function itemAt(items: readonly LayoutItem[], x: number, z: number): number {
  for (let i = items.length - 1; i >= 0; i--) {
    const box = itemFootprint(items[i]);
    if (x >= box.x0 && x <= box.x1 && z >= box.z0 && z <= box.z1) return i;
  }
  return -1;
}

/** The layout as the JSON the place mode copies out: one item per line, positions on the grid, defaults left out. */
export function layoutToJson(items: readonly LayoutItem[]): string {
  const lines = items.map((item) => {
    const entry = catalogueEntry(item.kind);
    const out: Record<string, unknown> = { kind: item.kind, x: round(item.x), z: round(item.z) };
    if (item.rotation !== 0) out.rotation = item.rotation;
    if (entry.variants && item.variant !== entry.variants[0]) out.variant = item.variant;
    if (item.y !== (entry.y ?? 0)) out.y = round(item.y);
    return `    ${JSON.stringify(out)}`;
  });
  return `{\n  "items": [\n${lines.join(",\n")}\n  ]\n}\n`;
}
