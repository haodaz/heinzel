// Pixel characters standing in the 3D room (Life RPG's chibi sheets on camera-facing planes), the parchment
// cards, and small text badges. Client only.
import * as THREE from "three";
import { clipRange, parseSheet, type Facing, type SheetData } from "../world/manifest";

/** World units per sheet pixel: a 104 px frame stands about 1.9 units tall. */
const PX = 1 / 55;

interface LoadedSheet {
  texture: THREE.Texture;
  sheet: SheetData;
}

const cache = new Map<string, Promise<LoadedSheet>>();

async function fetchSheet(base: string): Promise<LoadedSheet> {
  const [json, texture] = await Promise.all([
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
    texture.dispose();
    throw new Error(`sheet ${base}: not a sprite sheet`);
  }
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  return { texture, sheet };
}

/** Loads a sheet once (a sheet that fails to load leaves its character hidden). */
export function loadSheet(base: string): Promise<LoadedSheet> {
  let promise = cache.get(base);
  if (!promise) {
    promise = fetchSheet(base);
    cache.set(base, promise);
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

  constructor(base: string, seed: number, scale = 1) {
    this.seed = seed;
    const material = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.5, side: THREE.DoubleSide });
    this.body = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
    this.body.renderOrder = 2;
    this.group.add(this.body);
    this.group.visible = false;
    this.group.scale.setScalar(scale);
    loadSheet(base).then(
      ({ texture, sheet }) => {
        if (this.disposed) {
          return;
        }
        this.sheet = sheet;
        this.texture = texture.clone();
        this.texture.needsUpdate = true;
        material.map = this.texture;
        material.needsUpdate = true;
        const frame = sheet.frames[0];
        const w = frame.w * PX;
        const h = frame.h * PX;
        this.body.geometry.dispose();
        this.body.geometry = new THREE.PlaneGeometry(w, h);
        this.body.geometry.translate(0, h / 2 - 2 * PX, 0); // the sheets' ground row sits 2 px above the bottom
        this.group.visible = true;
      },
      () => undefined,
    );
  }

  /** Picks the frame for the current clip and turns to the camera. */
  update(t: number, yaw: number): void {
    this.group.rotation.y = yaw;
    this.body.rotation.z = this.lying ? Math.PI / 2 : 0;
    this.body.position.set(this.lying ? 0.75 : 0, this.hop, 0);
    const sheet = this.sheet;
    const texture = this.texture;
    if (!sheet || !texture) {
      return;
    }
    const [from, to] = clipRange(sheet, this.running && !this.lying, this.lying ? "F" : this.facing);
    const count = to - from + 1;
    const index = from + (this.running ? Math.floor(t * 10) % count : Math.floor((t + this.seed) / 1.3) % count);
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

const cardGeometry = new THREE.BoxGeometry(0.3, 0.025, 0.22);
const sealGeometry = new THREE.BoxGeometry(0.06, 0.03, 0.06);

/** A parchment card with a red seal: one request. Shares its geometry; dispose the materials with disposeCardMaterials. */
export function makeCard(materials: { paper: THREE.Material; seal: THREE.Material }): THREE.Group {
  const card = new THREE.Group();
  const paper = new THREE.Mesh(cardGeometry, materials.paper);
  paper.castShadow = false;
  const seal = new THREE.Mesh(sealGeometry, materials.seal);
  seal.position.set(0.07, 0.01, 0.04);
  card.add(paper, seal);
  return card;
}

/** A round badge with a number or a letter, drawn on a canvas, always facing the screen. */
export function makeBadge(text: string, colours: { fill: string; ink: string }, size = 0.32): THREE.Sprite {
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
