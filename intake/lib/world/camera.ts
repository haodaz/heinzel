// Where the workshop camera looks and how much it shows. Pure screen-plane maths so the framing is tested: the
// engine projects the camera area (the building and the street in front of it) and the visitor into the camera's
// view plane and asks for a frame.
//
// The default zoom is set by the size a standing character should have on screen (about 65 px on a 1040 px-high
// desktop canvas, 40 px on a phone), not by fitting the whole world: the hall then reads full and lively. The camera
// follows the visitor with a small dead zone and a gentle lerp, and never shows past the camera area's edges.
// Zooming out widens the frame up to the whole area; zooming in goes closer.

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

export interface CameraView {
  /** Everything the camera may show: the building and the street in front of it. */
  world: ViewBounds;
  /** Canvas size in CSS pixels. */
  size: { w: number; h: number };
  /** Screen pixels per view-plane unit at the default zoom. */
  pixelsPerUnit: number;
}

/** A little air around a fitted area so its edges do not touch the canvas border. */
export const FRAME_PADDING = 1.04;
/** The closest zoom: 0.45 of the default frame. */
export const MIN_ZOOM = 0.45;
/** An absolute cap on zooming out (the world's own size usually stops it earlier). */
export const MAX_ZOOM = 8;
/** The dead zone around the frame's centre, as a share of the frame's half-size: moving inside it does not pan. */
export const DEAD_ZONE = 0.12;
/** How quickly the camera catches up with the visitor (per second; higher is snappier). */
export const FOLLOW_RATE = 4;

/**
 * The height of a standing character on screen at the default zoom, in CSS pixels: about 1/16 of the canvas
 * height on a desktop (65 px on a 1040 px-high canvas, never under 50 or over 76), 40 px on a phone.
 */
export function targetCharacterPx(canvasWidth: number, canvasHeight = 1040): number {
  if (canvasWidth < 640) return 40;
  const h = Number.isFinite(canvasHeight) && canvasHeight > 0 ? canvasHeight : 1040;
  return Math.max(50, Math.min(76, Math.round(h / 16)));
}

/** Pixels per view unit so a character `characterViewHeight` units tall gets its target height. */
export function pixelsPerUnitFor(canvasWidth: number, canvasHeight: number, characterViewHeight: number): number {
  return targetCharacterPx(canvasWidth, canvasHeight) / Math.max(1e-3, characterViewHeight);
}

function safeSize(size: { w: number; h: number }): { w: number; h: number } {
  return { w: Number.isFinite(size.w) && size.w > 0 ? size.w : 1, h: Number.isFinite(size.h) && size.h > 0 ? size.h : 1 };
}

/** Half-width of the frame that shows all of `bounds` on a canvas of this aspect. */
export function fitHalfWidth(bounds: ViewBounds, aspect: number): number {
  return Math.max((bounds.maxX - bounds.minX) / 2, ((bounds.maxY - bounds.minY) / 2) * aspect) * FRAME_PADDING;
}

function defaultHalfWidth(view: CameraView): number {
  const { w } = safeSize(view.size);
  return w / (2 * Math.max(1e-3, view.pixelsPerUnit));
}

/** The zoom that shows all of `bounds` (1 is the default). */
export function fitZoom(view: CameraView, bounds: ViewBounds): number {
  const { w, h } = safeSize(view.size);
  return fitHalfWidth(bounds, w / h) / defaultHalfWidth(view);
}

/** The widest zoom: the whole camera area, never less than the default. */
export function maxZoom(view: CameraView): number {
  return Math.min(MAX_ZOOM, Math.max(1, fitZoom(view, view.world)));
}

/** A zoom level kept within MIN_ZOOM..max (a broken value is 1). */
export function clampZoom(zoom: number, max: number = MAX_ZOOM): number {
  if (!Number.isFinite(zoom)) {
    return 1;
  }
  return Math.max(MIN_ZOOM, Math.min(Math.max(1, max), zoom));
}

function clampCentre(focus: number, min: number, max: number, half: number): number {
  // when the frame is at least as big as the area on this axis, keep the area centred
  if (max - min <= half * 2) {
    return (min + max) / 2;
  }
  return Math.max(min + half, Math.min(max - half, focus));
}

/** The frame for a zoom level, centred on `focus` (in the view plane) but never showing past the world's edges. */
export function frameWorld(view: CameraView, focus: { x: number; y: number }, zoom = 1): Frame {
  const { w, h } = safeSize(view.size);
  const aspect = w / h;
  const z = clampZoom(zoom, maxZoom(view));
  const hw = defaultHalfWidth(view) * z;
  const hh = hw / aspect;
  const { world } = view;
  const x = Number.isFinite(focus.x) ? focus.x : (world.minX + world.maxX) / 2;
  const y = Number.isFinite(focus.y) ? focus.y : (world.minY + world.maxY) / 2;
  return {
    cx: clampCentre(x, world.minX, world.maxX, hw),
    cy: clampCentre(y, world.minY, world.maxY, hh),
    hw,
    hh,
  };
}

/** The dead zone of a frame: half-sizes of the box around its centre where the visitor moves without panning. */
export function deadZone(frame: Pick<Frame, "hw" | "hh">): { x: number; y: number } {
  return { x: frame.hw * DEAD_ZONE, y: frame.hh * DEAD_ZONE };
}

function follow1(current: number, target: number, dead: number): number {
  if (target > current + dead) return target - dead;
  if (target < current - dead) return target + dead;
  return current;
}

/**
 * Where the camera should look next: the current focus stays put while the visitor is inside the dead zone around
 * it, and moves just enough to keep the visitor at its edge once they step out.
 */
export function followFocus(
  current: { x: number; y: number },
  target: { x: number; y: number },
  dead: { x: number; y: number },
): { x: number; y: number } {
  return { x: follow1(current.x, target.x, Math.max(0, dead.x)), y: follow1(current.y, target.y, Math.max(0, dead.y)) };
}

/** The share of the remaining distance the camera covers in `dt` seconds (frame-rate independent lerp). */
export function lerpFactor(dt: number, rate: number = FOLLOW_RATE): number {
  if (!Number.isFinite(dt) || dt <= 0) return 0;
  return 1 - Math.exp(-rate * dt);
}

/** One step of the camera toward the frame it wants (`k` from lerpFactor; 1 snaps). */
export function stepFrame(from: Frame, to: Frame, k: number, kZoom: number = k): Frame {
  return {
    cx: from.cx + (to.cx - from.cx) * k,
    cy: from.cy + (to.cy - from.cy) * k,
    hw: from.hw + (to.hw - from.hw) * kZoom,
    hh: from.hh + (to.hh - from.hh) * kZoom,
  };
}
