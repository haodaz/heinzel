// Where the workshop camera looks and how much it shows. Pure screen-plane maths so the framing is tested: the
// engine projects the world's corners, the hall and the visitor into the camera's view plane and asks for a frame.
//
// The default zoom is set by the size a standing character should have on screen (about 44 px on a desktop,
// 34 px on a phone), not by fitting the whole world: the hall then reads full and lively. Zooming out widens the
// frame up to the whole street; zooming in goes closer.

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
  /** Everything there is to see: the building and the street around it. */
  world: ViewBounds;
  /** What the camera stays on at the default zoom and closer (the main hall). */
  hall: ViewBounds;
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
export const MAX_ZOOM = 6;

/** The height of a standing character on screen at the default zoom, in CSS pixels. */
export function targetCharacterPx(canvasWidth: number): number {
  return canvasWidth < 640 ? 34 : 44;
}

/** Pixels per view unit so a character `characterViewHeight` units tall gets its target height. */
export function pixelsPerUnitFor(canvasWidth: number, characterViewHeight: number): number {
  return targetCharacterPx(canvasWidth) / Math.max(1e-3, characterViewHeight);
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

/** The widest zoom: the whole world, never less than the default. */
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

/**
 * The frame for a zoom level, following `focus` (in the view plane). Up to the zoom that fits the hall, the frame
 * follows the focus but never leaves the hall; zooming out past that it slides toward the middle of the world, and
 * it never shows past the world's edges.
 */
export function frameWorld(view: CameraView, focus: { x: number; y: number }, zoom = 1): Frame {
  const { w, h } = safeSize(view.size);
  const aspect = w / h;
  const top = maxZoom(view);
  const z = clampZoom(zoom, top);
  const hw = defaultHalfWidth(view) * z;
  const hh = hw / aspect;
  const { hall, world } = view;
  const hallZoom = Math.min(top, fitZoom(view, hall));
  const t = top > hallZoom ? Math.max(0, Math.min(1, (z - hallZoom) / (top - hallZoom))) : 0;
  const onHall = {
    x: clampCentre(focus.x, hall.minX, hall.maxX, hw),
    y: clampCentre(focus.y, hall.minY, hall.maxY, hh),
  };
  const worldCentre = { x: (world.minX + world.maxX) / 2, y: (world.minY + world.maxY) / 2 };
  return {
    cx: clampCentre(onHall.x + (worldCentre.x - onHall.x) * t, world.minX, world.maxX, hw),
    cy: clampCentre(onHall.y + (worldCentre.y - onHall.y) * t, world.minY, world.maxY, hh),
    hw,
    hh,
  };
}
