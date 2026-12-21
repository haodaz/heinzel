// The 3D workshop's floor plan in world units (x to the right along the back wall, z toward the camera, y up),
// gathered from the building's room modules (lib/world/rooms/, listed in BUILDING_ROOMS). Pure data shared by the
// engine (where things stand) and the tests (every spot is reachable on foot).
//
// The main hall runs x -12..10, z -8..8 (back wall at z = -8, left wall at x = -12, the low front wall with the front
// door and the porch at z = 8, at the bottom of the screen). A hallway
// continues along the back wall to the right (x 10..17, z -8..-4) with two closed doors for later rooms, and ends
// in the Product Creator's bedroom (x 17..23, z -8..-1). A standing character is about 0.9 units tall, roughly one
// desk high and 1/25 of the hall's long side.

import type { StationId } from "../office/stations";
import { buildingBounds, walkAreas, wallSegments, type RoomModule } from "./building";
import { FANTASY_BLOCKERS } from "./creatures";
import type { Box, Point } from "./layout-types";
import {
  CREATOR_DESK_POST,
  FRONT_DOOR_WIDTH,
  FRONT_DOOR_X,
  HALL,
  HALL_CARD_SPOTS,
  HALL_CREW_POSTS,
  HALL_FOOTPRINT,
  PORCH,
  PORCH_STEP,
  PORCH_WALK,
} from "./rooms/hall";
import { ARCHIVE, BEDROOM, BEDROOM_BED_POST, HALLWAY, PRESS } from "./rooms/others";

export type { Box, Point } from "./layout-types";

/** Every room of the building, in the order they are built. Add a new room module here. */
export const BUILDING_ROOMS: readonly RoomModule[] = [HALL, HALLWAY, BEDROOM, PRESS, ARCHIVE];

export const HOTSPOT_IDS = [
  "INBOX",
  "TRIAGE",
  "FIXER",
  "CHECKER",
  "ANALYST",
  "REPORTER",
  "CREATOR_DESK",
  "CREATOR_BED",
  // things that open something (lib/world/features.ts); the reception bell on the desk is only decoration now
  "BOARD",
  "PRINTING_PRESS",
  "ARCHIVE_SHELF",
  "CORKBOARD",
  "INSPECTION",
  // the closed "即将开放" doors on the hallway (knock)
  "PRESS_DOOR",
  "ARCHIVE_DOOR",
] as const;
export type HotspotId = (typeof HOTSPOT_IDS)[number];

export interface Hotspot {
  id: HotspotId;
  /** The thing itself: talking is offered within TALK_RADIUS of it. */
  at: Point;
  /** Where the visitor stands to use it (walking there by click then opens the dialogue). */
  stand: Point;
  /** Its click box, when not the default 1 × 1.4 × 1 on the floor (the board on the wall). */
  hit?: { w: number; h: number; d: number; y: number };
}

/** How far from a hotspot or an elf the "Talk" prompt appears. */
export const TALK_RADIUS = 1.5;
/** Clearance kept from furniture and walls when walking (half a character's width). */
export const WALK_MARGIN = 0.22;
/** The walking grid's cell size. */
export const CELL = 0.25;

const ROOMS_BOX = buildingBounds(BUILDING_ROOMS);

export const ROOM = {
  /** The rectangle around every open room and the porch: the walk grid's extent. */
  bounds: { ...ROOMS_BOX, z1: Math.max(ROOMS_BOX.z1, PORCH_STEP.z1) } satisfies Box,
  /** The rectangle around the open rooms only (the building's walls). */
  rooms: ROOMS_BOX satisfies Box,
  main: HALL_FOOTPRINT,
  wallHeight: 3.6,
  /** On the porch, just up the step from the street: visitors walk up through the front door into the hall. */
  spawn: { x: FRONT_DOOR_X, z: PORCH.z1 - 0.45 } satisfies Point,
  /** The front door in the front wall (at the bottom of the screen). */
  door: { x: FRONT_DOOR_X, z: HALL_FOOTPRINT.z1, width: FRONT_DOOR_WIDTH },
  porch: PORCH,
  porchStep: PORCH_STEP,
};

/** The back and left walls of every open room, solid or open to the next room. */
export const WALL_SEGMENTS = wallSegments(BUILDING_ROOMS);

/** Where a character can stand: inside the open rooms and through the doorways between them. */
export const WALK_AREAS: readonly Box[] = [...walkAreas(BUILDING_ROOMS, WALK_MARGIN), PORCH_WALK];

/** The posts at both ends of every opening between two rooms (the archways). */
const ARCHWAY_POSTS: Box[] = WALL_SEGMENTS.filter((segment) => segment.kind === "opening").flatMap((segment) => {
  const room = BUILDING_ROOMS.find((candidate) => candidate.id === segment.space);
  if (!room) return [];
  const f = room.footprint;
  return segment.wall === "left"
    ? [
        { x0: f.x0 - 0.15, z0: segment.from, x1: f.x0 + 0.15, z1: segment.from + 0.3 },
        { x0: f.x0 - 0.15, z0: segment.to - 0.3, x1: f.x0 + 0.15, z1: segment.to },
      ]
    : [
        { x0: segment.from, z0: f.z0 - 0.15, x1: segment.from + 0.3, z1: f.z0 + 0.15 },
        { x0: segment.to - 0.3, z0: f.z0 - 0.15, x1: segment.to, z1: f.z0 + 0.15 },
      ];
});

/** Furniture footprints (and archway posts) nobody walks through. */
export const BLOCKERS: readonly Box[] = [
  ...BUILDING_ROOMS.filter((room) => room.open).flatMap((room) => room.blockers),
  ...ARCHWAY_POSTS,
  ...FANTASY_BLOCKERS,
];

export const HOTSPOTS: readonly Hotspot[] = BUILDING_ROOMS.filter((room) => room.open).flatMap(
  (room) => room.hotspots as readonly Hotspot[],
);

/** Where each elf works (feet on the floor), facing the camera. */
export const CREW_POSTS: Readonly<Record<"triage" | "fixer" | "checker" | "analyst" | "reporter", Point>> =
  HALL_CREW_POSTS;

/** The Product Creator awake (behind her desk) and asleep (on the bed). */
export const CREATOR_POSTS = {
  desk: CREATOR_DESK_POST,
  bed: BEDROOM_BED_POST,
};

/** Where the cards of each station lie: world position of the top of the desk or tray. */
export const CARD_SPOTS: Readonly<Record<StationId, { x: number; y: number; z: number }>> = HALL_CARD_SPOTS;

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
