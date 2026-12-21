// A zone's little hanging wooden plaque with a pixel icon (lib/world/plaques.ts says which), drawn pixel by pixel
// into a tiny canvas and shown on a lit plane turned to the camera. Client only.
import * as THREE from "three";
import { paintIcon, type PixelIconName } from "../ui/pixelIcons";

const W = 32;
const H = 40;

/** Draws the plaque: two strings, a framed board with grain and nails, the icon in the middle. */
export function drawPlaque(context: Pick<CanvasRenderingContext2D, "fillRect" | "fillStyle" | "clearRect">, icon: PixelIconName): void {
  context.clearRect(0, 0, W, H);
  context.fillStyle = "#3a2612";
  // strings from the top corners to the board
  for (let y = 0; y < 9; y++) {
    context.fillRect(8 + Math.floor(y / 3), y, 1, 1);
    context.fillRect(23 - Math.floor(y / 3), y, 1, 1);
  }
  context.fillStyle = "#2a1a0b";
  context.fillRect(1, 9, 30, 30);
  context.fillStyle = "#9c6a3c";
  context.fillRect(2, 10, 28, 28);
  context.fillStyle = "#b8865a";
  context.fillRect(2, 10, 28, 2);
  context.fillStyle = "#86592f";
  for (const y of [17, 25, 33]) context.fillRect(3, y, 26, 1);
  context.fillStyle = "#e2b04a";
  for (const [x, y] of [[3, 11], [28, 11], [3, 36], [28, 36]]) context.fillRect(x, y, 1, 1);
  context.fillStyle = "#c99a5a";
  context.fillRect(4, 12, 24, 24);
  paintIcon(context, icon, 4, 12, 2);
}

/** The plaque as a mesh (about 0.42 × 0.52 units), crisp and gently lit. */
export function makePlaqueMesh(icon: PixelIconName): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial> {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const context = canvas.getContext("2d");
  if (context) drawPlaque(context, icon);
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshStandardMaterial({
    map: texture,
    transparent: true,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    roughness: 0.9,
    emissive: 0xffffff,
    emissiveMap: texture,
    emissiveIntensity: 0.3,
  });
  const geometry = new THREE.PlaneGeometry(0.42, 0.525);
  // hang from the top edge, so swaying turns around the strings' knot
  geometry.translate(0, -0.26, 0);
  return new THREE.Mesh(geometry, material);
}
