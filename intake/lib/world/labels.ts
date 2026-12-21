// The zone labels over the signboards: crisp HTML text that follows a point in the 3D room. Pure screen maths so
// placement and fading are tested; the engine projects the point and moves the label.

/** A projected point in normalised device coordinates (x, y in -1..1 on screen; z in -1..1 inside the camera's range). */
export interface Ndc {
  x: number;
  y: number;
  z: number;
}

export interface LabelPlacement {
  /** CSS pixels from the canvas's top-left corner (the label's anchor: bottom centre). */
  x: number;
  y: number;
  visible: boolean;
}

/** Where a label goes on a canvas of `size`; hidden when the point is off screen (with a margin) or behind the camera. */
export function labelScreen(ndc: Ndc, size: { w: number; h: number }, margin = 80): LabelPlacement {
  const x = ((ndc.x + 1) / 2) * size.w;
  const y = ((1 - ndc.y) / 2) * size.h;
  const visible =
    Number.isFinite(x) &&
    Number.isFinite(y) &&
    ndc.z >= -1 &&
    ndc.z <= 1 &&
    x >= -margin &&
    x <= size.w + margin &&
    y >= -margin &&
    y <= size.h + margin;
  return { x, y, visible };
}

/** Labels are fully clear up to 1.5× the default zoom, then fade to 0.5 at the widest zoom. */
export function labelOpacity(zoom: number, maxZoom: number): number {
  if (!Number.isFinite(zoom) || zoom <= 1.5 || maxZoom <= 1.5) return 1;
  const t = Math.min(1, (zoom - 1.5) / (maxZoom - 1.5));
  return 1 - t * 0.5;
}

/** A label's text in the current UI language only (both languages made the labels far too wide). */
export function labelText(label: { zh: string; en: string }, locale: "zh" | "en"): string {
  return label[locale];
}
