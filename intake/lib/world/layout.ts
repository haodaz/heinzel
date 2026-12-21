// The 3D workshop's floor plan in world units (x to the right along the back wall, z toward the camera, y up).
// Pure data shared by the engine (where props stand) and the tests (every spot is reachable on foot).
//
// The main room runs x -6..4, z -4..4 with the back wall at z = -4 and the left wall at x = -6 (the two walls
// the camera looks at, like Life RPG's cut-away rooms). The Product Creator's little bedroom joins on the right
// through a timber archway: x 4..7.2, z -4..-0.4.

import type { StationId } from "../office/stations";

export interface Box {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

export interface Point {
  x: number;
  z: number;
}

export const HOTSPOT_IDS = [
  "INBOX",
  "TRIAGE",
  "FIXER",
  "CHECKER",
  "ANALYST",
  "REPORTER",
  "CREATOR_DESK",
  "CREATOR_BED",
] as const;
export type HotspotId = (typeof HOTSPOT_IDS)[number];

export interface Hotspot {
  id: HotspotId;
  /** The thing itself: talking is offered within TALK_RADIUS of it. */
  at: Point;
  /** Where the visitor stands to use it (walking there by click then opens the dialogue). */
  stand: Point;
}

export const ROOM = {
  /** The walkable rectangle: the main room and the bedroom together, inside the walls. */
  bounds: { x0: -5.8, z0: -3.8, x1: 7, z1: 3.85 } satisfies Box,
  main: { x0: -6, z0: -4, x1: 4, z1: 4 } satisfies Box,
  bedroom: { x0: 4, z0: -4, x1: 7.2, z1: -0.4 } satisfies Box,
  wallHeight: 3.6,
  /** Just inside the front door on the left wall. */
  spawn: { x: -5, z: 2.6 } satisfies Point,
  door: { z: 2.6, width: 1.2 },
};

/** How far from a hotspot or an elf the "Talk" prompt appears. */
export const TALK_RADIUS = 1.5;
/** Clearance kept from furniture when walking (half a character's width). */
export const WALK_MARGIN = 0.22;
/** The walking grid's cell size. */
export const CELL = 0.25;

/** Furniture footprints nobody walks through. */
export const BLOCKERS: readonly Box[] = [
  { x0: -6, z0: 0.6, x1: -5.4, z1: 1.4 }, // mail slot shelf and in-tray
  { x0: -6, z0: -2.6, x1: -5, z1: -0.8 }, // pigeonhole sorting desk
  { x0: -3.6, z0: -4, x1: -1.6, z1: -3.4 }, // map chest under the cork board
  { x0: -2.6, z0: 0.6, x1: -0.4, z1: 1.5 }, // workbench
  { x0: 0, z0: 1.7, x1: 1.1, z1: 2.3 }, // magnifying-glass stand and checklist board
  { x0: 0.5, z0: -4, x1: 2.3, z1: -3.3 }, // writing desk under the round window
  { x0: 2, z0: 0.8, x1: 3.6, z1: 1.6 }, // the Product Creator's desk
  { x0: 3.4, z0: 2.4, x1: 3.9, z1: 2.9 }, // potted plant
  { x0: -6, z0: 3.3, x1: -5.3, z1: 4 }, // glowing mushrooms by the door
  { x0: 4, z0: -0.4, x1: 7.4, z1: 4.2 }, // outside, in front of the bedroom
  { x0: 3.85, z0: -4, x1: 4.15, z1: -3.7 }, // archway post (back)
  { x0: 3.85, z0: -0.7, x1: 4.15, z1: -0.4 }, // archway post (front)
  { x0: 5.2, z0: -4, x1: 6.6, z1: -1.8 }, // patchwork bed
  { x0: 6.6, z0: -4, x1: 7.2, z1: -3.4 }, // bedside table
];

export const HOTSPOTS: readonly Hotspot[] = [
  { id: "INBOX", at: { x: -5.65, z: 1 }, stand: { x: -4.9, z: 1 } },
  { id: "TRIAGE", at: { x: -5.5, z: -1.7 }, stand: { x: -4.2, z: -1.2 } },
  { id: "FIXER", at: { x: -1.5, z: 1.05 }, stand: { x: -1.5, z: 2.1 } },
  { id: "CHECKER", at: { x: 0.5, z: 2 }, stand: { x: 0.5, z: 2.95 } },
  { id: "ANALYST", at: { x: -2.6, z: -3.7 }, stand: { x: -1.6, z: -2.6 } },
  { id: "REPORTER", at: { x: 1.4, z: -3.65 }, stand: { x: 2.4, z: -2.6 } },
  { id: "CREATOR_DESK", at: { x: 2.8, z: 1.2 }, stand: { x: 2.8, z: 2.2 } },
  { id: "CREATOR_BED", at: { x: 5.9, z: -2.85 }, stand: { x: 4.7, z: -2.4 } },
];

/** Where each elf works (feet on the floor), facing the camera. */
export const CREW_POSTS: Readonly<Record<"triage" | "fixer" | "checker" | "analyst" | "reporter", Point>> = {
  triage: { x: -4.55, z: -1.75 },
  fixer: { x: -1.5, z: 0.15 },
  checker: { x: -0.45, z: 2 },
  analyst: { x: -2.6, z: -2.95 },
  reporter: { x: 1.4, z: -2.85 },
};

/** The Product Creator awake (behind her desk) and asleep (on the bed). */
export const CREATOR_POSTS = {
  desk: { x: 2.8, z: 0.2 } satisfies Point,
  bed: { x: 5.9, z: -2.9 } satisfies Point,
};

/** Where the cards of each station lie: world position of the top of the desk or tray. */
export const CARD_SPOTS: Readonly<Record<StationId, { x: number; y: number; z: number }>> = {
  inbox: { x: -5.66, y: 0.98, z: 1 },
  triage: { x: -5.25, y: 0.8, z: -1.05 },
  fixer: { x: -0.85, y: 0.92, z: 1.05 },
  checker: { x: 0.85, y: 0.95, z: 2 },
  analyst: { x: -2, y: 0.82, z: -3.65 },
  reporter: { x: 2, y: 0.8, z: -3.6 },
  creator: { x: 3.25, y: 0.8, z: 1.15 },
};

/** Which hotspot a station's cards and elf belong to. */
export const STATION_HOTSPOTS: Readonly<Record<StationId, HotspotId>> = {
  inbox: "INBOX",
  triage: "TRIAGE",
  fixer: "FIXER",
  checker: "CHECKER",
  analyst: "ANALYST",
  reporter: "REPORTER",
  creator: "CREATOR_DESK",
};

export function hotspot(id: HotspotId): Hotspot {
  const found = HOTSPOTS.find((spot) => spot.id === id);
  if (!found) {
    throw new Error(`Unknown hotspot ${id}`);
  }
  return found;
}

/** The hotspot or elf the visitor is close enough to talk to: the nearest within TALK_RADIUS, or null. */
export function nearestTarget<T extends { at: Point }>(visitor: Point, targets: readonly T[]): T | null {
  let best: T | null = null;
  let bestDistance = TALK_RADIUS;
  for (const target of targets) {
    const distance = Math.hypot(target.at.x - visitor.x, target.at.z - visitor.z);
    if (distance <= bestDistance) {
      best = target;
      bestDistance = distance;
    }
  }
  return best;
}
