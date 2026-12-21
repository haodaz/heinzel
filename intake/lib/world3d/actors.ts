// Pixel characters standing in the 3D room (Life RPG's chibi sheets on camera-facing planes), the parchment
// cards, and small text badges. Client only.
import * as THREE from "three";
import { PALETTE_URL, colorMap, parsePalette, parseParts, partsUrl, recolor, type LookColors } from "../world/appearance";
import { clipRange, parseSheet, type Facing, type SheetData, type VisitorLook } from "../world/manifest";

/** World units per sheet pixel: a 104 px frame stands about 1.9 units tall. */
const PX = 1 / 55;

interface LoadedSheet {
  texture: THREE.Texture;
  sheet: SheetData;
}

const cache = new Map<string, Promise<LoadedSheet>>();

/** The avatar editor's colours for a sheet: base colour → new colour, with a key for the cache. */
export interface Recolor {
  key: string;
  map: ReadonlyMap<number, number>;
}

/** The colour map for a visitor look and a choice (empty when the appearance files are missing). */
export async function appearanceMap(look: VisitorLook, colors: LookColors | null): Promise<Map<number, number>> {
  if (!colors) return new Map();
  try {
    const [parts, palette] = await Promise.all(
      [partsUrl(look), PALETTE_URL].map((url) => fetch(url).then((response) => (response.ok ? (response.json() as Promise<unknown>) : null))),
    );
    const parsedParts = parseParts(parts);
    const parsedPalette = parsePalette(palette);
    return parsedParts && parsedPalette ? colorMap(parsedParts, parsedPalette, colors) : new Map();
  } catch {
    return new Map();
  }
}

/** The sheet redrawn with its colours swapped, as a pixel-crisp canvas texture. */
function recoloredTexture(texture: THREE.Texture, map: ReadonlyMap<number, number>): THREE.Texture {
  const image = texture.image as HTMLImageElement;
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext("2d");
  if (!context) return texture;
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  recolor(pixels.data, map);
  context.putImageData(pixels, 0, 0);
  texture.dispose();
  return new THREE.CanvasTexture(canvas);
}

async function fetchSheet(base: string, colors?: Recolor): Promise<LoadedSheet> {
  const [json, loadedTexture] = await Promise.all([
    fetch(`${base}.json`).then((response) => {
      if (!response.ok) {
        throw new Error(`sheet ${base}: ${response.status}`);
      }
      return response.json() as Promise<unknown>;
    }),
    new THREE.TextureLoader().loadAsync(`${base}.png`),
  ]);
  const sheet = parseSheet(json);
  if (!sheet) {
    loadedTexture.dispose();
    throw new Error(`sheet ${base}: not a sprite sheet`);
  }
  const texture = colors && colors.map.size > 0 ? recoloredTexture(loadedTexture, colors.map) : loadedTexture;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  return { texture, sheet };
}

/** Loads a sheet once per colour choice (a sheet that fails to load leaves its character hidden). */
export function loadSheet(base: string, colors?: Recolor): Promise<LoadedSheet> {
  const key = colors && colors.map.size > 0 ? `${base}|${colors.key}` : base;
  let promise = cache.get(key);
  if (!promise) {
    promise = fetchSheet(base, colors);
    cache.set(key, promise);
  }
  return promise;
}

export function clearSheetCache(): void {
  for (const promise of cache.values()) {
    promise.then((loaded) => loaded.texture.dispose(), () => undefined);
  }
  cache.clear();
}

/** Facing among the five drawn views, from a move direction in camera space (sr: screen-right, sf: toward camera). */
export function facingFor(sr: number, sf: number): { facing: Facing; flip: boolean } {
  const angle = Math.abs(Math.atan2(sr, sf)) * (180 / Math.PI);
  let facing: Facing = "B";
  if (angle < 22.5) facing = "F";
  else if (angle < 67.5) facing = "FS";
  else if (angle < 112.5) facing = "S";
  else if (angle < 157.5) facing = "BS";
  return { facing, flip: sr < 0 && facing !== "F" && facing !== "B" };
}

/**
 * One character: a group on the floor (turned to the camera every frame) holding the sprite plane. `lying` turns
 * the sprite on its side, for the Product Creator asleep in bed.
 */
export class Actor {
  readonly group = new THREE.Group();
  private readonly body: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private texture: THREE.Texture | null = null;
  private sheet: SheetData | null = null;
  private readonly seed: number;
  private disposed = false;
  facing: Facing = "F";
  flip = false;
  running = false;
  lying = false;
  /** Extra height for a small working bounce. */
  hop = 0;
  /** A named loop (Run_Loop, Run_Work, Run_Sleep) played at `fps`, instead of the facing clips: creatures, 好大壮. */
  clip: string | null = null;
  fps = 3;

  constructor(seed: number, scale = 1) {
    this.seed = seed;
    const material = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.5, side: THREE.DoubleSide });
    this.body = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
    this.body.renderOrder = 2;
    this.group.add(this.body);
    this.group.visible = false;
    this.group.scale.setScalar(scale);
  }

  /** Loads the sheet and shows the character; one that fails to load stays hidden. */
  async load(base: string, colors?: Recolor): Promise<void> {
    let loaded: LoadedSheet;
    try {
      loaded = await loadSheet(base, colors);
    } catch {
      return;
    }
    if (this.disposed) {
      return;
    }
    const { texture, sheet } = loaded;
    this.sheet = sheet;
    this.texture?.dispose();
    this.texture = texture.clone();
    this.texture.needsUpdate = true;
    this.body.material.map = this.texture;
    this.body.material.needsUpdate = true;
    const frame = sheet.frames[0];
    const w = frame.w * PX;
    const h = frame.h * PX;
    this.body.geometry.dispose();
    this.body.geometry = new THREE.PlaneGeometry(w, h);
    this.body.geometry.translate(0, h / 2 - 2 * PX, 0); // the sheets' ground row sits 2 px above the bottom
    this.group.visible = true;
  }

  /** Picks the frame for the current clip and turns to the camera. */
  update(t: number, yaw: number): void {
    this.group.rotation.y = yaw;
    // lying: turned a quarter clockwise, head to the screen's right (toward the pillow at the back of the bed)
    this.body.rotation.z = this.lying ? -Math.PI / 2 : 0;
    this.body.position.set(this.lying ? -0.75 : 0, this.hop, 0);
    const sheet = this.sheet;
    const texture = this.texture;
    if (!sheet || !texture) {
      return;
    }
    const loop = this.clip === null ? undefined : (sheet.tags.get(this.clip) ?? sheet.tags.get(this.clip.replace("Run_", "Idle_")));
    const [from, to] = loop ?? clipRange(sheet, this.running && !this.lying, this.lying ? "F" : this.facing);
    const count = to - from + 1;
    let index: number;
    if (loop) index = from + (Math.floor((t + this.seed) * this.fps) % count);
    else index = from + (this.running ? Math.floor(t * 10) % count : Math.floor((t + this.seed) / 1.3) % count);
    const rect = sheet.frames[index];
    const flip = this.flip && !this.lying;
    texture.repeat.set((flip ? -rect.w : rect.w) / sheet.width, rect.h / sheet.height);
    texture.offset.set((rect.x + (flip ? rect.w : 0)) / sheet.width, 1 - (rect.y + rect.h) / sheet.height);
  }

  /** The hit box for clicks: roughly the figure's size. */
  get height(): number {
    return 1.6 * this.group.scale.y;
  }

  dispose(): void {
    this.disposed = true;
    this.texture?.dispose();
    this.body.material.dispose();
    this.body.geometry.dispose();
  }
}

/** The card art (28 px) lying flat, a little bigger than a hand. */
const cardGeometry = new THREE.PlaneGeometry(0.26, 0.26).rotateX(-Math.PI / 2).translate(0, 0.012, 0);

/**
 * The material every request card shares: the card art (`card.png`), kept crisp. Until the art has loaded (or if
 * it fails) the cards show as plain parchment squares. Dispose it, and its map, when the room closes.
 */
export function makeCardMaterial(url: string): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    color: 0xfaf2df,
    roughness: 0.9,
    side: THREE.DoubleSide,
    alphaTest: 0.5,
  });
  new THREE.TextureLoader().load(
    url,
    (texture) => {
      texture.magFilter = THREE.NearestFilter;
      texture.minFilter = THREE.NearestFilter;
      texture.generateMipmaps = false;
      texture.colorSpace = THREE.SRGBColorSpace;
      material.map = texture;
      material.color.set(0xffffff);
      material.needsUpdate = true;
    },
    undefined,
    () => undefined,
  );
  return material;
}

/** One request card. Shares its geometry and material. */
export function makeCard(material: THREE.Material): THREE.Group {
  const card = new THREE.Group();
  card.add(new THREE.Mesh(cardGeometry, material));
  return card;
}

/** A round badge with a number or a letter, drawn on a canvas, always facing the screen. */
export function makeBadge(
  text: string,
  colours: { fill: string; ink: string; outline?: string },
  size = 0.32,
): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = colours.fill;
    context.beginPath();
    context.arc(32, 32, 28, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = colours.ink;
    context.font = "bold 34px -apple-system, 'PingFang SC', sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    if (colours.outline) {
      context.lineWidth = 7;
      context.lineJoin = "round";
      context.strokeStyle = colours.outline;
      context.strokeText(text, 32, 34);
    }
    context.fillText(text, 32, 34);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false, transparent: true }));
  sprite.scale.set(size, size, 1);
  sprite.renderOrder = 6;
  return sprite;
}

export function disposeSprite(sprite: THREE.Sprite): void {
  sprite.material.map?.dispose();
  sprite.material.dispose();
}
