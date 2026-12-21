// Where snow may fall: outside the building. The camera looks down at an angle, so a flake high above the street
// in front of the building is drawn over the inside of the hall; a flake's whole fall, seen along the view
// direction, must stay off the building's floor. Pure, so it is tested.

import type { Box, Point } from "./layout-types";

export interface ViewSlant {
  /** Horizontal direction toward the camera (unit vector on the floor). */
  toward: Point;
  /** tan of the camera's pitch: rising y units looks like moving y / slope back across the floor. */
  slope: number;
}

function inside(box: Box, p: Point, margin: number): boolean {
  return p.x > box.x0 - margin && p.x < box.x1 + margin && p.z > box.z0 - margin && p.z < box.z1 + margin;
}

/** The floor point a flake at height y over `p` is drawn on top of. */
export function apparentFloorPoint(p: Point, y: number, view: ViewSlant): Point {
  const back = y / Math.max(1e-3, view.slope);
  return { x: p.x - view.toward.x * back, z: p.z - view.toward.z * back };
}

/** Whether a flake falling from `height` to the ground at `p` stays outside every footprint all the way down. */
export function fallStaysOutside(
  p: Point,
  height: number,
  footprints: readonly Box[],
  margin: number,
  view: ViewSlant,
): boolean {
  const steps = Math.max(1, Math.ceil(height / 0.5));
  for (let i = 0; i <= steps; i++) {
    const seen = apparentFloorPoint(p, (height * i) / steps, view);
    if (footprints.some((box) => inside(box, seen, margin))) {
      return false;
    }
  }
  return true;
}

export interface Flake {
  x: number;
  z: number;
  /** The height it falls from. */
  top: number;
}

/** Up to `count` flakes over `area` whose fall stays outside the footprints (tries a bounded number of times). */
export function scatterSnow(
  count: number,
  area: Box,
  footprints: readonly Box[],
  margin: number,
  view: ViewSlant,
  rand: () => number,
  maxTop = 9,
): Flake[] {
  const flakes: Flake[] = [];
  for (let tries = 0; tries < count * 20 && flakes.length < count; tries++) {
    const p = { x: area.x0 + rand() * (area.x1 - area.x0), z: area.z0 + rand() * (area.z1 - area.z0) };
    const top = 2 + rand() * (maxTop - 2);
    if (fallStaysOutside(p, top, footprints, margin, view)) {
      flakes.push({ ...p, top });
    }
  }
  return flakes;
}
