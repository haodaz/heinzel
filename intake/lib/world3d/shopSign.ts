// The shop sign under the porch roof: a hanging wooden board with painted pixel letters ("Heinzel" / "夜班工坊").
// The face is drawn into a small canvas (one canvas pixel = one art pixel), the letters are rendered small and
// thresholded to hard-edged pixels, and the texture uses nearest filtering, so it reads as pixel art lit by the porch
// lanterns. The pixel helpers are pure and tested; the canvas and three.js parts run in the browser only.

import * as THREE from "three";

/** The board face in art pixels. */
export const SIGN_SIZE = { w: 104, h: 44 } as const;
/** The board in world units (about 80 art pixels per unit, like the furniture voxels). */
export const SIGN_WORLD = { w: 1.3, h: 0.55, d: 0.06 } as const;

export const SIGN_COLORS = {
  plank: ["#7a4b2c", "#6b4126", "#84532f"],
  grain: "#5a3520",
  border: "#3d2414",
  nail: "#c9a35a",
  paint: "#f2c25c",
  paintLight: "#ffe39a",
  carve: "#2a170c",
} as const;

/** Makes a text mask hard-edged: alpha ≥ threshold becomes 255, the rest 0 (no anti-aliased fringe). */
export function quantizeAlpha(data: Uint8ClampedArray, threshold = 110): void {
  for (let i = 3; i < data.length; i += 4) data[i] = data[i] >= threshold ? 255 : 0;
}

/** Which plank colour a row of the board takes (planks 7 px high, a darker seam between them). */
export function plankAt(y: number): { color: string; seam: boolean } {
  const plank = Math.floor(y / 7);
  return { color: SIGN_COLORS.plank[plank % SIGN_COLORS.plank.length], seam: y % 7 === 6 };
}

/** The pixels of a text mask that are set, as [x, y] pairs (from RGBA data of `width` pixels per row). */
export function maskPixels(data: Uint8ClampedArray, width: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] === 255) {
      const p = (i - 3) / 4;
      out.push([p % width, Math.floor(p / width)]);
    }
  }
  return out;
}

const FONT = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", monospace';

/** A line of text as hard-edged pixels, centred at (cx, top). */
function textPixels(line: string, size: number, cx: number, top: number): [number, number][] {
  const canvas = document.createElement("canvas");
  canvas.width = SIGN_SIZE.w;
  canvas.height = size + 4;
  const c = canvas.getContext("2d");
  if (!c) return [];
  c.imageSmoothingEnabled = false;
  c.fillStyle = "#fff";
  c.font = `bold ${size}px ${FONT}`;
  c.textAlign = "center";
  c.textBaseline = "top";
  c.fillText(line, cx, 1);
  const image = c.getImageData(0, 0, canvas.width, canvas.height);
  quantizeAlpha(image.data);
  return maskPixels(image.data, canvas.width).map(([x, y]) => [x, y + top]);
}

/** Paints the board: planks with grain, a dark frame, nails, and the carved-and-painted letters. */
export function drawShopSign(canvas: HTMLCanvasElement, lines: readonly [string, string] = ["Heinzel", "夜班工坊"]): void {
  canvas.width = SIGN_SIZE.w;
  canvas.height = SIGN_SIZE.h;
  const c = canvas.getContext("2d");
  if (!c) return;
  const { w, h } = SIGN_SIZE;
  const px = (x: number, y: number, color: string) => {
    c.fillStyle = color;
    c.fillRect(x, y, 1, 1);
  };
  for (let y = 0; y < h; y++) {
    const { color, seam } = plankAt(y);
    c.fillStyle = seam ? SIGN_COLORS.grain : color;
    c.fillRect(0, y, w, 1);
    // a few grain streaks per plank
    if (seam) continue;
    for (let x = (y * 13) % 17; x < w; x += 23) {
      c.fillRect(x, y, 6, 1);
      px(x + 3, y, SIGN_COLORS.grain);
    }
  }
  c.fillStyle = SIGN_COLORS.border;
  c.fillRect(0, 0, w, 2);
  c.fillRect(0, h - 2, w, 2);
  c.fillRect(0, 0, 2, h);
  c.fillRect(w - 2, 0, 2, h);
  for (const [x, y] of [
    [4, 4],
    [w - 5, 4],
    [4, h - 5],
    [w - 5, h - 5],
  ]) {
    px(x, y, SIGN_COLORS.nail);
  }
  const top = textPixels(lines[0], 13, w / 2, 4);
  const bottom = textPixels(lines[1], 15, w / 2, 21);
  for (const [x, y] of [...top, ...bottom]) px(x + 1, y + 1, SIGN_COLORS.carve);
  for (const [x, y] of [...top, ...bottom]) px(x, y, SIGN_COLORS.paint);
  // a lantern glint along the letters' upper edges
  const painted = new Set([...top, ...bottom].map(([x, y]) => `${x},${y}`));
  for (const [x, y] of [...top, ...bottom]) if (!painted.has(`${x},${y - 1}`)) px(x, y, SIGN_COLORS.paintLight);
}

/** The board as a lit mesh: the painted face front and back, plain wood on the edges, pixel-crisp. */
export function makeShopSign(): THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial[]> {
  const canvas = document.createElement("canvas");
  drawShopSign(canvas);
  const face = new THREE.CanvasTexture(canvas);
  face.colorSpace = THREE.SRGBColorSpace;
  face.magFilter = THREE.NearestFilter;
  face.minFilter = THREE.NearestFilter;
  face.generateMipmaps = false;
  const wood = new THREE.MeshStandardMaterial({ color: SIGN_COLORS.border, roughness: 0.9 });
  const painted = new THREE.MeshStandardMaterial({ map: face, roughness: 0.85 });
  // box faces: +x, -x, +y, -y, +z (front), -z (back)
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(SIGN_WORLD.w, SIGN_WORLD.h, SIGN_WORLD.d), [wood, wood, wood, wood, painted, painted]);
  mesh.castShadow = true;
  mesh.renderOrder = 3;
  return mesh;
}
