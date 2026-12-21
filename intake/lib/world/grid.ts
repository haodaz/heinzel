// Walking on the workshop floor: a square grid over the room, cells blocked by furniture, and A* between cells.
// Pure and deterministic so it can be tested without a browser.

import type { Box, Point } from "./layout-types";

export interface WalkGrid {
  bounds: Box;
  cell: number;
  cols: number;
  rows: number;
  /** 1 where a character can stand, 0 where furniture (plus the margin) or a wall is. */
  open: Uint8Array;
}

function inside(box: Box, x: number, z: number, margin: number): boolean {
  return x > box.x0 - margin && x < box.x1 + margin && z > box.z0 - margin && z < box.z1 + margin;
}

/**
 * The grid over `bounds`. A cell is open when its centre is clear of every blocker (plus the margin) and, when
 * `areas` is given, inside one of them (the rooms of an L-shaped building, without the outside between them).
 */
export function buildGrid(
  bounds: Box,
  blockers: readonly Box[],
  cell: number,
  margin: number,
  areas?: readonly Box[],
): WalkGrid {
  const cols = Math.max(1, Math.ceil((bounds.x1 - bounds.x0) / cell));
  const rows = Math.max(1, Math.ceil((bounds.z1 - bounds.z0) / cell));
  const open = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = bounds.x0 + (c + 0.5) * cell;
      const z = bounds.z0 + (r + 0.5) * cell;
      const inArea = !areas || areas.some((box) => inside(box, x, z, 0));
      open[r * cols + c] = inArea && !blockers.some((box) => inside(box, x, z, margin)) ? 1 : 0;
    }
  }
  return { bounds, cell, cols, rows, open };
}

export function isOpenCell(grid: WalkGrid, c: number, r: number): boolean {
  return c >= 0 && r >= 0 && c < grid.cols && r < grid.rows && grid.open[r * grid.cols + c] === 1;
}

export function cellOf(grid: WalkGrid, p: Point): [number, number] {
  const c = Math.floor((p.x - grid.bounds.x0) / grid.cell);
  const r = Math.floor((p.z - grid.bounds.z0) / grid.cell);
  return [Math.max(0, Math.min(grid.cols - 1, c)), Math.max(0, Math.min(grid.rows - 1, r))];
}

export function cellCentre(grid: WalkGrid, c: number, r: number): Point {
  return { x: grid.bounds.x0 + (c + 0.5) * grid.cell, z: grid.bounds.z0 + (r + 0.5) * grid.cell };
}

/** Whether a point is somewhere a character may stand. */
export function isWalkable(grid: WalkGrid, p: Point): boolean {
  const { bounds } = grid;
  if (p.x < bounds.x0 || p.x > bounds.x1 || p.z < bounds.z0 || p.z > bounds.z1) {
    return false;
  }
  const [c, r] = cellOf(grid, p);
  return isOpenCell(grid, c, r);
}

/** The open cell nearest to a cell (searching outward ring by ring), or null when the whole grid is blocked. */
export function nearestOpenCell(grid: WalkGrid, c: number, r: number): [number, number] | null {
  if (isOpenCell(grid, c, r)) {
    return [c, r];
  }
  const maxRing = Math.max(grid.cols, grid.rows);
  for (let ring = 1; ring <= maxRing; ring++) {
    let best: [number, number] | null = null;
    let bestDistance = Infinity;
    for (let dc = -ring; dc <= ring; dc++) {
      for (let dr = -ring; dr <= ring; dr++) {
        const onRing = Math.abs(dc) === ring || Math.abs(dr) === ring;
        const distance = Math.hypot(dc, dr);
        if (onRing && distance < bestDistance && isOpenCell(grid, c + dc, r + dr)) {
          best = [c + dc, r + dr];
          bestDistance = distance;
        }
      }
    }
    if (best) {
      return best;
    }
  }
  return null;
}

const STEPS: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

/** A small binary heap of cell keys ordered by score. */
class MinHeap {
  private readonly keys: number[] = [];
  private readonly scores: number[] = [];

  get size(): number {
    return this.keys.length;
  }

  push(key: number, score: number): void {
    this.keys.push(key);
    this.scores.push(score);
    let i = this.keys.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.scores[parent] <= this.scores[i]) {
        break;
      }
      this.swap(i, parent);
      i = parent;
    }
  }

  pop(): number {
    const top = this.keys[0];
    const lastKey = this.keys.pop() as number;
    const lastScore = this.scores.pop() as number;
    if (this.keys.length > 0) {
      this.keys[0] = lastKey;
      this.scores[0] = lastScore;
      this.sink(0);
    }
    return top;
  }

  private sink(start: number): void {
    let i = start;
    for (;;) {
      const left = i * 2 + 1;
      const right = left + 1;
      let smallest = i;
      if (left < this.keys.length && this.scores[left] < this.scores[smallest]) {
        smallest = left;
      }
      if (right < this.keys.length && this.scores[right] < this.scores[smallest]) {
        smallest = right;
      }
      if (smallest === i) {
        return;
      }
      this.swap(i, smallest);
      i = smallest;
    }
  }

  private swap(a: number, b: number): void {
    [this.keys[a], this.keys[b]] = [this.keys[b], this.keys[a]];
    [this.scores[a], this.scores[b]] = [this.scores[b], this.scores[a]];
  }
}

/** A* over the open cells (8 directions, no corner cutting). Returns the cell keys from start to goal, or null. */
function searchCells(grid: WalkGrid, start: [number, number], goal: [number, number]): number[] | null {
  const key = (c: number, r: number) => r * grid.cols + c;
  const startKey = key(...start);
  const goalKey = key(...goal);
  const cost = new Float64Array(grid.cols * grid.rows).fill(Infinity);
  const came = new Int32Array(grid.cols * grid.rows).fill(-1);
  const closed = new Uint8Array(grid.cols * grid.rows);
  const heap = new MinHeap();
  const estimate = (c: number, r: number) => Math.hypot(c - goal[0], r - goal[1]);
  cost[startKey] = 0;
  heap.push(startKey, estimate(...start));
  while (heap.size > 0) {
    const current = heap.pop();
    if (current === goalKey) {
      const keys = [current];
      while (keys[0] !== startKey) {
        keys.unshift(came[keys[0]]);
      }
      return keys;
    }
    if (closed[current]) {
      continue;
    }
    closed[current] = 1;
    const c = current % grid.cols;
    const r = Math.floor(current / grid.cols);
    for (const [dc, dr] of STEPS) {
      const nc = c + dc;
      const nr = r + dr;
      const diagonalBlocked = dc !== 0 && dr !== 0 && (!isOpenCell(grid, c + dc, r) || !isOpenCell(grid, c, r + dr));
      if (!isOpenCell(grid, nc, nr) || diagonalBlocked) {
        continue;
      }
      const next = key(nc, nr);
      const nextCost = cost[current] + Math.hypot(dc, dr);
      if (nextCost < cost[next]) {
        cost[next] = nextCost;
        came[next] = current;
        heap.push(next, nextCost + estimate(nc, nr));
      }
    }
  }
  return null;
}

/** Whether the straight line between two points stays on open cells (sampled at a quarter cell). */
export function lineIsClear(grid: WalkGrid, a: Point, b: Point): boolean {
  const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (grid.cell / 4)));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (!isWalkable(grid, { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t })) {
      return false;
    }
  }
  return true;
}

/** Drops waypoints that can be skipped in a straight line, so walkers do not zig-zag along the grid. */
export function smoothPath(grid: WalkGrid, from: Point, points: readonly Point[]): Point[] {
  const out: Point[] = [];
  let anchor = from;
  let i = 0;
  while (i < points.length) {
    let far = i;
    while (far + 1 < points.length && lineIsClear(grid, anchor, points[far + 1])) {
      far++;
    }
    out.push(points[far]);
    anchor = points[far];
    i = far + 1;
  }
  return out;
}

/**
 * The waypoints from one point to another around the furniture, ending exactly at the goal when it is
 * walkable (else at the nearest walkable cell). Empty when already there; null when there is no way.
 */
export function findPath(grid: WalkGrid, from: Point, to: Point): Point[] | null {
  const start = nearestOpenCell(grid, ...cellOf(grid, from));
  const goal = nearestOpenCell(grid, ...cellOf(grid, to));
  if (!start || !goal) {
    return null;
  }
  const keys = searchCells(grid, start, goal);
  if (!keys) {
    return null;
  }
  const points = keys.slice(1).map((k) => cellCentre(grid, k % grid.cols, Math.floor(k / grid.cols)));
  if (isWalkable(grid, to)) {
    if (points.length > 0) {
      points[points.length - 1] = { x: to.x, z: to.z };
    } else if (Math.hypot(to.x - from.x, to.z - from.z) > 1e-6) {
      points.push({ x: to.x, z: to.z });
    }
  }
  return smoothPath(grid, from, points);
}

/**
 * One step of free movement (keys or joystick): moves by (dx, dz) where the floor allows, sliding along a wall
 * or table instead of stopping dead when only one axis is blocked.
 */
export function slide(grid: WalkGrid, from: Point, dx: number, dz: number): Point {
  const both = { x: from.x + dx, z: from.z + dz };
  if (isWalkable(grid, both)) {
    return both;
  }
  const alongX = { x: from.x + dx, z: from.z };
  if (dx !== 0 && isWalkable(grid, alongX)) {
    return alongX;
  }
  const alongZ = { x: from.x, z: from.z + dz };
  if (dz !== 0 && isWalkable(grid, alongZ)) {
    return alongZ;
  }
  return from;
}
