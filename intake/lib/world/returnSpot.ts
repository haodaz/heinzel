// Where the visitor stood when they left the workshop for a page (/desk, /mine, /board, …): position, facing and the
// camera (zoom and focus), kept in session storage so "回到工坊 / Back to the workshop" puts them back there instead
// of at the front door. A first visit (nothing stored, or something unreadable) starts at the door. Pure, tested.

import { FACINGS, type Facing } from "./manifest";

export const RETURN_SPOT_KEY = "heinzel.returnSpot";

export interface ReturnSpot {
  x: number;
  z: number;
  facing: Facing;
  /** The side views mirrored (facing left). */
  flip: boolean;
  /** The camera zoom (1: the default). */
  zoom: number;
  /** Where the camera looked on the view plane, or null to centre on the visitor. */
  focus: { x: number; y: number } | null;
}

type Storage = Pick<globalThis.Storage, "getItem" | "setItem">;

const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/** A stored spot, or null when there is none or it is not one. */
export function parseReturnSpot(raw: string | null): ReturnSpot | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const { x, z, facing, flip, zoom, focus } = value as Record<string, unknown>;
  if (!finite(x) || !finite(z) || !finite(zoom) || zoom <= 0) return null;
  if (typeof facing !== "string" || !(FACINGS as readonly string[]).includes(facing)) return null;
  const f = focus as { x?: unknown; y?: unknown } | null | undefined;
  const readFocus = f && finite(f.x) && finite(f.y) ? { x: f.x, y: f.y } : null;
  return { x, z, facing: facing as Facing, flip: flip === true, zoom, focus: readFocus };
}

const round = (n: number) => Math.round(n * 1000) / 1000;

export function serializeReturnSpot(spot: ReturnSpot): string {
  return JSON.stringify({
    x: round(spot.x),
    z: round(spot.z),
    facing: spot.facing,
    flip: spot.flip,
    zoom: round(spot.zoom),
    focus: spot.focus ? { x: round(spot.focus.x), y: round(spot.focus.y) } : null,
  });
}

function sessionStore(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

/** Remembers the spot for this tab (never throws: storage can be blocked). */
export function saveReturnSpot(spot: ReturnSpot, storage: Storage | null = sessionStore()): void {
  try {
    storage?.setItem(RETURN_SPOT_KEY, serializeReturnSpot(spot));
  } catch {
    // storage unavailable: the next visit starts at the door
  }
}

/** The spot remembered for this tab, or null on a first visit. */
export function loadReturnSpot(storage: Storage | null = sessionStore()): ReturnSpot | null {
  try {
    return parseReturnSpot(storage?.getItem(RETURN_SPOT_KEY) ?? null);
  } catch {
    return null;
  }
}
