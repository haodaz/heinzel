import { describe, expect, it } from "vitest";
import {
  MIN_ZOOM,
  clampZoom,
  fitZoom,
  frameWorld,
  maxZoom,
  pixelsPerUnitFor,
  targetCharacterPx,
  type CameraView,
  type ViewBounds,
} from "@/lib/world/camera";

// A hall 27 wide and 17 tall in the view plane inside a world 60 by 36.
const hall: ViewBounds = { minX: -14, maxX: 13, minY: -9, maxY: 8 };
const world: ViewBounds = { minX: -30, maxX: 30, minY: -18, maxY: 18 };
const CHARACTER = 0.64;

function view(w: number, h: number): CameraView {
  return { world, hall, size: { w, h }, pixelsPerUnit: pixelsPerUnitFor(w, CHARACTER) };
}

function inside(frame: ReturnType<typeof frameWorld>, b: ViewBounds): boolean {
  const eps = 1e-9;
  return (
    frame.cx - frame.hw >= b.minX - eps &&
    frame.cx + frame.hw <= b.maxX + eps &&
    frame.cy - frame.hh >= b.minY - eps &&
    frame.cy + frame.hh <= b.maxY + eps
  );
}

describe("workshop camera framing", () => {
  it("shows a standing character about 40–50 px tall on a 1512×784 desktop (canvas 1152×718)", () => {
    const v = view(1152, 718);
    const frame = frameWorld(v, { x: 0, y: 0 });
    const characterPx = (CHARACTER / (2 * frame.hw)) * 1152;
    expect(characterPx).toBeGreaterThanOrEqual(40);
    expect(characterPx).toBeLessThanOrEqual(50);
    expect(targetCharacterPx(1152)).toBe(44);
  });

  it("is a little smaller but still readable on a phone", () => {
    const v = view(390, 650);
    const frame = frameWorld(v, { x: 0, y: 0 });
    expect((CHARACTER / (2 * frame.hw)) * 390).toBeCloseTo(34);
  });

  it("follows the visitor at the default zoom but never leaves the hall", () => {
    const v = view(1152, 718);
    const left = frameWorld(v, { x: -100, y: 0 });
    expect(left.cx - left.hw).toBeCloseTo(hall.minX);
    const middle = frameWorld(v, { x: -1, y: 0.5 });
    expect(middle.cx).toBeCloseTo(-1);
    expect(middle.cy).toBeCloseTo(0.5);
  });

  it("zooms out to the whole world, centred, and never past its edges", () => {
    const v = view(1152, 718);
    const top = maxZoom(v);
    expect(top).toBeGreaterThan(1);
    const wide = frameWorld(v, { x: -100, y: 0 }, 99);
    expect(wide.cx).toBeCloseTo(0);
    expect(wide.hw * 2).toBeGreaterThanOrEqual(world.maxX - world.minX);
    // half way out the frame still stays within the world
    const half = frameWorld(v, { x: -100, y: 0 }, (1 + top) / 2);
    expect(inside(half, world)).toBe(true);
    const fitHall = frameWorld(v, { x: 5, y: 3 }, fitZoom(v, hall));
    expect(fitHall.cx).toBeCloseTo((hall.minX + hall.maxX) / 2);
  });

  it("keeps the zoom within its limits", () => {
    expect(clampZoom(0.01, 3)).toBe(MIN_ZOOM);
    expect(clampZoom(9, 3)).toBe(3);
    expect(clampZoom(0.8, 3)).toBe(0.8);
    expect(clampZoom(Number.NaN, 3)).toBe(1);
  });

  it("survives a canvas of no size", () => {
    const frame = frameWorld({ ...view(0, 0), size: { w: 0, h: Number.NaN } }, { x: 0, y: 0 });
    expect(Number.isFinite(frame.hw)).toBe(true);
    expect(Number.isFinite(frame.cx)).toBe(true);
  });
});
