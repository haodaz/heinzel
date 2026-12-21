// Checked before the 3D engine is downloaded, so this file must not import three.

/** Whether this browser can draw WebGL at all (old WeChat builds and some locked-down phones cannot). */
export function webglAvailable(): boolean {
  if (typeof WebGLRenderingContext === "undefined") {
    return false;
  }
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

/** Phones and tablets: no bloom or shadows, a lower pixel ratio, and the on-screen joystick. */
export function isTouchDevice(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
}

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
