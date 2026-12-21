import { describe, expect, it } from "vitest";
import {
  DEAD_ZONE,
  MIN_ZOOM,
  clampZoom,
  deadZone,
  fitZoom,
  followFocus,
  frameWorld,
  lerpFactor,
  maxZoom,
  pixelsPerUnitFor,
  stepFrame,
  targetCharacterPx,
  type CameraView,
  type ViewBounds,
} from "@/lib/world/camera";

// The camera area (the building and the street in front of it) is 60 by 36 in the view plane.
const world: ViewBounds = { minX: -30, maxX: 30, minY: -18, maxY: 18 };
const CHARACTER = 0.646;

function view(w: number, h: number): CameraView {
  return { world, size: { w, h }, pixelsPerUnit: pixelsPerUnitFor(w, h, CHARACTER) };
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

const characterPx = (v: CameraView, frame: ReturnType<typeof frameWorld>) => (CHARACTER / (2 * frame.hw)) * v.size.w;

describe("workshop camera: default zoom", () => {
  it("shows a standing character 60–70 px tall on the owner's ~2000×1040 desktop (canvas 1640×1040)", () => {
    const v = view(1640, 1040);
    const px = characterPx(v, frameWorld(v, { x: 0, y: 0 }));
    expect(px).toBeGreaterThanOrEqual(60);
    expect(px).toBeLessThanOrEqual(70);
    // about 1.5× closer than the old 44 px
    expect(px / 44).toBeGreaterThan(1.35);
  });

  it("scales with the canvas height on desktops, within limits, and stays readable on phones", () => {
    expect(targetCharacterPx(1640, 1040)).toBe(65);
    expect(targetCharacterPx(1152, 718)).toBe(50);
    expect(targetCharacterPx(2400, 1600)).toBe(76);
    expect(targetCharacterPx(390, 650)).toBe(40);
    expect(targetCharacterPx(1200, Number.NaN)).toBe(65);
    const phone = view(390, 650);
    expect(characterPx(phone, frameWorld(phone, { x: 0, y: 0 }))).toBeCloseTo(40);
  });
});

describe("workshop camera: following the visitor", () => {
  it("centres on the visitor when there is room to", () => {
    const v = view(1640, 1040);
    const frame = frameWorld(v, { x: 4, y: -2 });
    expect(frame.cx).toBeCloseTo(4);
    expect(frame.cy).toBeCloseTo(-2);
  });

  it("follows the visitor far to the right (the bedroom) instead of staying put", () => {
    const v = view(1640, 1040);
    const start = frameWorld(v, { x: 0, y: 0 });
    const bedroom = { x: 22, y: 6 };
    const frame = frameWorld(v, followFocus({ x: start.cx, y: start.cy }, bedroom, deadZone(start)));
    expect(bedroom.x).toBeLessThanOrEqual(frame.cx + frame.hw);
    expect(bedroom.x).toBeGreaterThanOrEqual(frame.cx - frame.hw);
    expect(bedroom.y).toBeLessThanOrEqual(frame.cy + frame.hh);
  });

  it("is clamped to the building and the street: never shows past the camera area's edges", () => {
    const v = view(1640, 1040);
    for (const focus of [
      { x: -100, y: 0 },
      { x: 100, y: 0 },
      { x: 0, y: -100 },
      { x: 0, y: 100 },
      { x: 100, y: 100 },
    ]) {
      expect(inside(frameWorld(v, focus), world)).toBe(true);
    }
    const left = frameWorld(v, { x: -100, y: 0 });
    expect(left.cx - left.hw).toBeCloseTo(world.minX);
  });

  it("does not pan while the visitor moves inside the small dead zone, and keeps them at its edge outside it", () => {
    const frame = { cx: 0, cy: 0, hw: 10, hh: 6 };
    const dead = deadZone(frame);
    expect(dead.x).toBeCloseTo(10 * DEAD_ZONE);
    expect(dead.y).toBeCloseTo(6 * DEAD_ZONE);
    expect(followFocus({ x: 0, y: 0 }, { x: 1, y: -0.5 }, dead)).toEqual({ x: 0, y: 0 });
    const moved = followFocus({ x: 0, y: 0 }, { x: 5, y: -3 }, dead);
    expect(moved.x).toBeCloseTo(5 - dead.x);
    expect(moved.y).toBeCloseTo(-3 + dead.y);
  });

  it("catches up gently: a frame-rate independent lerp that never overshoots", () => {
    expect(lerpFactor(0)).toBe(0);
    expect(lerpFactor(Number.NaN)).toBe(0);
    const k = lerpFactor(1 / 60);
    expect(k).toBeGreaterThan(0);
    expect(k).toBeLessThan(0.15);
    // two half steps cover the same distance as one whole step
    expect(1 - (1 - lerpFactor(0.05)) ** 2).toBeCloseTo(lerpFactor(0.1));
    const from = { cx: 0, cy: 0, hw: 10, hh: 6 };
    const to = { cx: 10, cy: -4, hw: 10, hh: 6 };
    const step = stepFrame(from, to, k);
    expect(step.cx).toBeGreaterThan(0);
    expect(step.cx).toBeLessThan(10);
    expect(stepFrame(from, to, 1)).toEqual(to);
  });
});

describe("workshop camera: zoom", () => {
  it("zooms out to the whole building and street, centred, and never past their edges", () => {
    const v = view(1640, 1040);
    const top = maxZoom(v);
    expect(top).toBeGreaterThan(1);
    const wide = frameWorld(v, { x: -100, y: 0 }, 99);
    expect(wide.cx).toBeCloseTo(0);
    expect(wide.hw * 2).toBeGreaterThanOrEqual(world.maxX - world.minX);
    const half = frameWorld(v, { x: -100, y: 0 }, (1 + top) / 2);
    expect(inside(half, world)).toBe(true);
    expect(fitZoom(v, world)).toBeCloseTo(top);
  });

  it("keeps the zoom within its limits", () => {
    expect(clampZoom(0.01, 3)).toBe(MIN_ZOOM);
    expect(clampZoom(9, 3)).toBe(3);
    expect(clampZoom(0.8, 3)).toBe(0.8);
    expect(clampZoom(Number.NaN, 3)).toBe(1);
  });

  it("survives a canvas of no size and a broken focus", () => {
    const frame = frameWorld({ ...view(0, 0), size: { w: 0, h: Number.NaN } }, { x: Number.NaN, y: 0 });
    expect(Number.isFinite(frame.hw)).toBe(true);
    expect(Number.isFinite(frame.cx)).toBe(true);
  });
});
