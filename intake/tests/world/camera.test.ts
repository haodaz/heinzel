import { describe, expect, it } from "vitest";
import {
  FRAME_PADDING,
  MAX_ZOOM,
  MIN_ZOOM,
  NARROW_SHARE,
  clampZoom,
  frameRoom,
  type ViewBounds,
} from "@/lib/world/camera";

// A room 12 wide and 6 tall in the view plane, not centred on the origin.
const room: ViewBounds = { minX: -4, maxX: 8, minY: -1, maxY: 5 };

function contains(frame: ReturnType<typeof frameRoom>, bounds: ViewBounds): boolean {
  const eps = 1e-9;
  return (
    frame.cx - frame.hw <= bounds.minX + eps &&
    frame.cx + frame.hw >= bounds.maxX - eps &&
    frame.cy - frame.hh <= bounds.minY + eps &&
    frame.cy + frame.hh >= bounds.maxY - eps
  );
}

describe("workshop camera framing", () => {
  it("fits the whole room, centred, on a wide canvas wherever the visitor stands", () => {
    for (const focus of [
      { x: -4, y: 0 },
      { x: 8, y: 5 },
      { x: 2, y: 2 },
    ]) {
      const frame = frameRoom(room, 1280 / 720, focus);
      expect(frame.cx).toBeCloseTo(2);
      expect(frame.cy).toBeCloseTo(2);
      expect(contains(frame, room)).toBe(true);
    }
  });

  it("is limited by the room's width on a wide canvas and keeps only a little air", () => {
    const frame = frameRoom(room, 2, { x: 0, y: 0 });
    expect(frame.hw).toBeCloseTo(6 * FRAME_PADDING);
    expect(frame.hh).toBeCloseTo(3 * FRAME_PADDING);
  });

  it("is limited by the room's height on a very wide canvas", () => {
    const frame = frameRoom(room, 3, { x: 0, y: 0 });
    expect(frame.hh).toBeCloseTo(3 * FRAME_PADDING);
    expect(frame.hw).toBeCloseTo(9 * FRAME_PADDING);
    expect(contains(frame, room)).toBe(true);
  });

  it("shows most of the width on a phone and pans with the visitor, never past the room's edges", () => {
    const aspect = 375 / 500;
    const left = frameRoom(room, aspect, { x: -10, y: 2 });
    const right = frameRoom(room, aspect, { x: 20, y: 2 });
    const middle = frameRoom(room, aspect, { x: 3, y: 2 });
    expect(left.hw).toBeCloseTo(6 * NARROW_SHARE);
    expect(left.cx - left.hw).toBeCloseTo(room.minX);
    expect(right.cx + right.hw).toBeCloseTo(room.maxX);
    expect(middle.cx).toBeCloseTo(3);
    // the frame is taller than the room here, so it stays centred up and down
    expect(left.cy).toBeCloseTo(2);
    expect(left.hw / left.hh).toBeCloseTo(aspect);
  });

  it("zooms in around the visitor, never past the room's edges, and out to a wider frame", () => {
    const close = frameRoom(room, 2, { x: 7.5, y: 2 }, 0.5);
    expect(close.hw).toBeCloseTo(6 * FRAME_PADDING * 0.5);
    expect(close.cx + close.hw).toBeCloseTo(room.maxX);
    const middle = frameRoom(room, 2, { x: 2.5, y: 2.2 }, 0.5);
    expect(middle.cx).toBeCloseTo(2.5);
    expect(middle.cy).toBeCloseTo(2.2);
    const wide = frameRoom(room, 2, { x: 7.5, y: 2 }, 1.5);
    expect(wide.cx).toBeCloseTo(2);
    expect(wide.hw).toBeCloseTo(6 * FRAME_PADDING * 1.5);
  });

  it("keeps the zoom within its limits", () => {
    expect(clampZoom(0.01)).toBe(MIN_ZOOM);
    expect(clampZoom(9)).toBe(MAX_ZOOM);
    expect(clampZoom(0.8)).toBe(0.8);
    expect(clampZoom(Number.NaN)).toBe(1);
  });

  it("treats a broken aspect as square", () => {
    expect(frameRoom(room, Number.NaN, { x: 0, y: 0 })).toEqual(frameRoom(room, 1, { x: 0, y: 0 }));
    expect(frameRoom(room, 0, { x: 0, y: 0 })).toEqual(frameRoom(room, 1, { x: 0, y: 0 }));
  });
});
