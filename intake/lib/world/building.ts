// The workshop is one building: a main hall with the crew stations, a hallway, and rooms that open off it (the
// Product Creator's bedroom first; more later). Each room is one module (lib/world/rooms/) that declares its
// footprint, door, hotspots, furniture and props, registered in BUILDING_ROOMS. Walls, the walk grid and the camera
// are all derived from that list here, so adding a room is one new module plus one line in the list.
//
// Coordinates are world units on the floor: x to the right along the back wall, z toward the camera. The camera
// looks at the back (−z) and left (−x) sides of every space, so only those walls are drawn (a cut-away diorama).

import type { VoxelBuilder } from "../voxel/VoxelBuilder";
import type { Box, Point } from "./layout-types";

/** A prop placed in the room: built lazily (tests never build voxels). */
export interface Placement {
  build: () => VoxelBuilder;
  x: number;
  y: number;
  z: number;
  /** Turned about the vertical axis; a quarter turn stands a prop against the left wall. */
  rotY?: number;
  /** Glow strength of its emissive voxels. */
  glow?: number;
  /** World units per mesher unit for coarse props (1 = the fine 1/32-unit voxels). */
  scale?: number;
}

/** A spot the visitor can talk to, and where they stand to do it. */
export interface RoomHotspot<Id extends string = string> {
  id: Id;
  at: Point;
  stand: Point;
  /** Its click box, when not the default 1 × 1.4 × 1 on the floor. */
  hit?: { w: number; h: number; d: number; y: number };
}

export interface RoomModule<Id extends string = string> {
  id: string;
  /** Shown on the door while the room is closed ("即将开放"), and on its sign. */
  label: { zh: string; en: string };
  /** The room's floor. */
  footprint: Box;
  /** false: reserved for later; only its closed door and a "Coming soon" sign show on the hallway wall. */
  open: boolean;
  /** Where the door is: on which wall of which space, and its centre along that wall. */
  door: { space: string; wall: "back" | "left" | "front"; at: number; width: number };
  hotspots: readonly RoomHotspot<Id>[];
  /** Furniture footprints nobody walks through. */
  blockers: readonly Box[];
  props: readonly Placement[];
  /** Things in its walls: the front door (low front wall, at x; the porch and mail slot come with it), the moon windows. */
  wallFeatures?: {
    frontDoor?: number;
    /** Round moon windows in the back wall (their x). */
    windows?: readonly number[];
    /** Round moon windows in the left wall (their z). */
    sideWindows?: readonly number[];
    starry?: boolean;
  };
  /** The room's furniture, as read from its layout file (the props are built from these). */
  layout?: readonly import("./furniture").LayoutItem[];
  /** Hanging signboards naming its work zones, with their bilingual label. */
  signs?: readonly ZoneSign[];
  /**
   * Where ceiling beams meet the back wall (their x). The view is a cut-away dollhouse with the ceiling removed, so
   * only short stubs sticking out of the back wall are drawn (see beamStubs), never bars across the room.
   */
  beams?: readonly number[];
  /** Warm point lights of the room (kept few: each costs every pixel). */
  lights?: readonly { x: number; y: number; z: number; color: number; intensity: number; distance: number }[];
}

/** A hanging signboard over a work zone; `y` is the board's bottom edge. */
export interface ZoneSign {
  id: string;
  label: { zh: string; en: string };
  /** One plain line under the sign: what happens here. */
  subtitle?: { zh: string; en: string };
  /** The hotspot clicking the sign opens (the zone's NPC or feature). */
  opens?: string;
  x: number;
  y: number;
  z: number;
}

/** One stretch of a space's back or left wall: a solid wall, or open to the neighbouring space. */
export interface WallSegment {
  space: string;
  wall: "back" | "left";
  /** Along x for a back wall, along z for a left wall. */
  from: number;
  to: number;
  kind: "wall" | "opening";
}

const EPS = 1e-6;

function overlap(a0: number, a1: number, b0: number, b1: number): [number, number] | null {
  const lo = Math.max(a0, b0);
  const hi = Math.min(a1, b1);
  return hi - lo > EPS ? [lo, hi] : null;
}

/** Splits [from, to] at the given openings into wall and opening segments, in order. */
function splitEdge(
  space: string,
  wall: "back" | "left",
  from: number,
  to: number,
  openings: [number, number][],
): WallSegment[] {
  const sorted = [...openings].sort((a, b) => a[0] - b[0]);
  const segments: WallSegment[] = [];
  let at = from;
  for (const [lo, hi] of sorted) {
    if (lo - at > EPS) segments.push({ space, wall, from: at, to: lo, kind: "wall" });
    segments.push({ space, wall, from: lo, to: hi, kind: "opening" });
    at = Math.max(at, hi);
  }
  if (to - at > EPS) segments.push({ space, wall, from: at, to, kind: "wall" });
  return segments;
}

/**
 * The back and left walls of every open room. Where a room touches another open room along that edge (the hall
 * and the hallway, the hallway and the bedroom) the wall opens up (the engine puts an archway there).
 */
export function wallSegments(rooms: readonly RoomModule[]): WallSegment[] {
  const open = rooms.filter((room) => room.open);
  const segments: WallSegment[] = [];
  for (const room of open) {
    const f = room.footprint;
    const back: [number, number][] = [];
    const left: [number, number][] = [];
    for (const other of open) {
      if (other === room) continue;
      const o = other.footprint;
      if (Math.abs(o.z1 - f.z0) < EPS) {
        const shared = overlap(f.x0, f.x1, o.x0, o.x1);
        if (shared) back.push(shared);
      }
      if (Math.abs(o.x1 - f.x0) < EPS) {
        const shared = overlap(f.z0, f.z1, o.z0, o.z1);
        if (shared) left.push(shared);
      }
    }
    segments.push(...splitEdge(room.id, "back", f.x0, f.x1, back), ...splitEdge(room.id, "left", f.z0, f.z1, left));
  }
  return segments;
}

/**
 * Where a character can stand: each open room inset by `margin` (clear of the walls), plus a bridge across every
 * shared edge between two open rooms so the doorways stay walkable.
 */
export function walkAreas(rooms: readonly RoomModule[], margin: number): Box[] {
  const open = rooms.filter((room) => room.open);
  const areas: Box[] = open.map(({ footprint: f }) => ({
    x0: f.x0 + margin,
    z0: f.z0 + margin,
    x1: f.x1 - margin,
    z1: f.z1 - margin,
  }));
  for (const a of open) {
    for (const b of open) {
      const fa = a.footprint;
      const fb = b.footprint;
      if (Math.abs(fa.x1 - fb.x0) < EPS) {
        const shared = overlap(fa.z0, fa.z1, fb.z0, fb.z1);
        if (shared) areas.push({ x0: fa.x1 - 2 * margin, z0: shared[0] + margin, x1: fa.x1 + 2 * margin, z1: shared[1] - margin });
      }
      if (Math.abs(fa.z1 - fb.z0) < EPS) {
        const shared = overlap(fa.x0, fa.x1, fb.x0, fb.x1);
        if (shared) areas.push({ x0: shared[0] + margin, z0: fa.z1 - 2 * margin, x1: shared[1] - margin, z1: fa.z1 + 2 * margin });
      }
    }
  }
  return areas;
}

/** The rectangle around every open room (the walk grid's extent and the camera's building frame). */
export function buildingBounds(rooms: readonly RoomModule[]): Box {
  const open = rooms.filter((room) => room.open);
  return {
    x0: Math.min(...open.map((room) => room.footprint.x0)),
    z0: Math.min(...open.map((room) => room.footprint.z0)),
    x1: Math.max(...open.map((room) => room.footprint.x1)),
    z1: Math.max(...open.map((room) => room.footprint.z1)),
  };
}

/** How far a ceiling beam stub sticks out of the back wall, in world units. */
export const BEAM_STUB_LENGTH = 0.6;

/** The ceiling beam stubs of a room: short pieces from the back wall into the room (centre z and length). */
export function beamStubs(room: Pick<RoomModule, "footprint" | "beams">): { x: number; z: number; length: number }[] {
  const length = Math.min(BEAM_STUB_LENGTH, room.footprint.z1 - room.footprint.z0);
  return (room.beams ?? []).map((x) => ({ x, z: room.footprint.z0 + length / 2, length }));
}

/** Whether a point lies inside a box. */
export function inBox(box: Box, p: Point): boolean {
  return p.x >= box.x0 && p.x <= box.x1 && p.z >= box.z0 && p.z <= box.z1;
}
