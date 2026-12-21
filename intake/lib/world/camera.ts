// Where the workshop camera looks and how much it shows. Pure screen-plane maths so the framing is tested: the
// engine projects the room's corners and the visitor into the camera's view plane and asks for a frame.

/** A rectangle in the camera's view plane (x to the right, y up the screen). */
export interface ViewBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** What the orthographic camera shows: its centre and half-size in the view plane. */
export interface Frame {
  cx: number;
  cy: number;
  hw: number;
  hh: number;
}

/** A little air around the room so its edges do not touch the canvas border. */
export const FRAME_PADDING = 1.04;
/**
 * Below this aspect (portrait phones) fitting the whole width would make the room too small to read, so the
 * frame shows NARROW_SHARE of the room's width and pans with the visitor.
 */
export const NARROW_ASPECT = 1;
export const NARROW_SHARE = 0.8;

function clampCentre(focus: number, min: number, max: number, half: number): number {
  // when the frame is at least as big as the room on this axis, keep the room centred
  if (max - min <= half * 2) {
    return (min + max) / 2;
  }
  return Math.max(min + half, Math.min(max - half, focus));
}

/**
 * The frame for a canvas of the given aspect (width / height), following `focus` (the visitor in the view plane).
 * Wide canvases fit the whole room, centred, and never pan; narrow ones show most of the width and pan with the
 * visitor, never past the room's edges.
 */
export function frameRoom(room: ViewBounds, aspect: number, focus: { x: number; y: number }): Frame {
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const halfW = (room.maxX - room.minX) / 2;
  const halfH = (room.maxY - room.minY) / 2;
  let hw = Math.max(halfW, halfH * safeAspect) * FRAME_PADDING;
  if (safeAspect < NARROW_ASPECT) {
    hw = Math.min(hw, halfW * NARROW_SHARE);
  }
  const hh = hw / safeAspect;
  return {
    cx: clampCentre(focus.x, room.minX, room.maxX, hw),
    cy: clampCentre(focus.y, room.minY, room.maxY, hh),
    hw,
    hh,
  };
}
