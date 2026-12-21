import { describe, expect, it } from "vitest";
import { FRAME_PADDING, NARROW_SHARE, frameRoom, type ViewBounds } from "@/lib/world/camera";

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

  it("treats a broken aspect as square", () => {
    expect(frameRoom(room, Number.NaN, { x: 0, y: 0 })).toEqual(frameRoom(room, 1, { x: 0, y: 0 }));
    expect(frameRoom(room, 0, { x: 0, y: 0 })).toEqual(frameRoom(room, 1, { x: 0, y: 0 }));
  });
});
