import { describe, expect, it } from "vitest";
import { buildGrid, findPath, isWalkable, lineIsClear, nearestOpenCell, slide } from "@/lib/world/grid";
import {
  BLOCKERS,
  CELL,
  CREATOR_POSTS,
  CREW_POSTS,
  HOTSPOTS,
  ROOM,
  WALK_AREAS,
  WALK_MARGIN,
  type Box,
  type Point,
} from "@/lib/world/layout";

const square: Box = { x0: 0, z0: 0, x1: 5, z1: 5 };
// A wall across the middle with one gap at the top (z near 0).
const wall: Box[] = [{ x0: 2, z0: 1, x1: 3, z1: 5 }];

function pathLength(from: Point, points: readonly Point[]): number {
  let length = 0;
  let at = from;
  for (const p of points) {
    length += Math.hypot(p.x - at.x, p.z - at.z);
    at = p;
  }
  return length;
}

describe("walking grid", () => {
  it("marks furniture (plus the margin) as blocked", () => {
    const grid = buildGrid(square, wall, 0.5, 0);
    expect(isWalkable(grid, { x: 2.5, z: 3 })).toBe(false);
    expect(isWalkable(grid, { x: 1, z: 3 })).toBe(true);
    expect(isWalkable(grid, { x: 6, z: 3 })).toBe(false); // outside the room
  });

  it("walks straight when nothing is in the way", () => {
    const grid = buildGrid(square, [], 0.5, 0);
    const path = findPath(grid, { x: 0.25, z: 0.25 }, { x: 4.6, z: 4.6 });
    expect(path).toEqual([{ x: 4.6, z: 4.6 }]);
  });

  it("goes around a wall through the gap and ends exactly at the goal", () => {
    const grid = buildGrid(square, wall, 0.5, 0);
    const from = { x: 1, z: 4 };
    const to = { x: 4, z: 4 };
    const path = findPath(grid, from, to);
    expect(path).not.toBeNull();
    expect(path?.at(-1)).toEqual(to);
    expect(path?.some((p) => p.z < 1)).toBe(true);
    let at = from;
    for (const p of path ?? []) {
      expect(lineIsClear(grid, at, p)).toBe(true);
      at = p;
    }
    expect(pathLength(from, path ?? [])).toBeGreaterThan(6);
  });

  it("returns null when the goal is walled off", () => {
    const grid = buildGrid(square, [{ x0: 2, z0: -1, x1: 3, z1: 6 }], 0.5, 0);
    expect(findPath(grid, { x: 1, z: 2 }, { x: 4, z: 2 })).toBeNull();
  });

  it("walks to the nearest free cell when the goal is inside furniture", () => {
    const grid = buildGrid(square, wall, 0.5, 0);
    const path = findPath(grid, { x: 1, z: 3 }, { x: 2.5, z: 3 });
    const end = path?.at(-1);
    expect(end).toBeDefined();
    expect(isWalkable(grid, end as Point)).toBe(true);
    expect(Math.abs((end as Point).z - 3)).toBeLessThan(0.6);
  });

  it("returns an empty path when already there", () => {
    const grid = buildGrid(square, [], 0.5, 0);
    expect(findPath(grid, { x: 1, z: 1 }, { x: 1, z: 1 })).toEqual([]);
  });

  it("finds the nearest open cell, or null when everything is blocked", () => {
    const grid = buildGrid(square, wall, 0.5, 0);
    expect(nearestOpenCell(grid, 5, 6)).not.toBeNull();
    const closed = buildGrid(square, [{ x0: -1, z0: -1, x1: 6, z1: 6 }], 0.5, 0);
    expect(nearestOpenCell(closed, 2, 2)).toBeNull();
  });

  it("slides along a wall instead of stopping", () => {
    const grid = buildGrid(square, wall, 0.25, 0);
    // Pushing diagonally into the wall's left face moves along z only.
    const moved = slide(grid, { x: 1.9, z: 3 }, 0.2, 0.2);
    expect(moved).toEqual({ x: 1.9, z: 3.2 });
    expect(slide(grid, { x: 0.1, z: 0.1 }, -0.5, -0.5)).toEqual({ x: 0.1, z: 0.1 });
  });
});

describe("the workshop floor plan", () => {
  const grid = buildGrid(ROOM.bounds, BLOCKERS, CELL, WALK_MARGIN, WALK_AREAS);

  it("starts the visitor on open floor by the front door", () => {
    expect(isWalkable(grid, ROOM.spawn)).toBe(true);
  });

  it.each(HOTSPOTS.map((spot) => [spot.id, spot.stand] as const))(
    "can walk from the door to the %s spot",
    (_id, stand) => {
      expect(isWalkable(grid, stand)).toBe(true);
      expect(findPath(grid, ROOM.spawn, stand)).not.toBeNull();
    },
  );

  it("lets every elf and the Product Creator walk between all the desks and to the bed", () => {
    const posts = [...Object.values(CREW_POSTS), CREATOR_POSTS.desk];
    for (const from of posts) {
      for (const to of [...posts, CREATOR_POSTS.bed]) {
        expect(findPath(grid, from, to)).not.toBeNull();
      }
    }
  });

  it("keeps the outside closed: in front of the hallway and the bedroom, and behind the closed doors", () => {
    expect(isWalkable(grid, { x: 14, z: 0 })).toBe(false);
    expect(isWalkable(grid, { x: 20, z: 2 })).toBe(false);
    expect(isWalkable(grid, { x: 12, z: -9 })).toBe(false);
  });

  it("walks from the front door through the hallway into the bedroom", () => {
    expect(isWalkable(grid, { x: 13.5, z: -6 })).toBe(true);
    expect(findPath(grid, ROOM.spawn, { x: 19, z: -3 })).not.toBeNull();
  });
});
