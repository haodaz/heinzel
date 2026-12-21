// Zoning props for the hall (each zone readable at a glance without text): floors of their own (shaped rugs, a tiled
// pantry patch, herringbone wood for the meeting space, a raised platform for the Product Creator's corner, a runner
// from the door), lights of their own (pendant lamps, lantern clusters), real dividers (half-height walls with plants,
// glass-and-wood partitions, a short railing, a freestanding archway) and a few dense details (umbrella stand, vise,
// kettle, bread, scroll rack, mug rack). Built at 16 voxels per unit (placed at scale 2) so big floors stay cheap.

import { VoxelBuilder } from "../voxel/VoxelBuilder";
import { C, mixC } from "./props";

/** 16 voxels per world unit (these props are placed at scale 2). */
const v = (n: number) => Math.max(1, Math.round(n * 16));

export const FLOOR_KINDS = ["tiles", "herringbone", "platform", "runner", "round", "rect", "oval"] as const;
export type FloorKind = (typeof FLOOR_KINDS)[number];

const FLOOR_COLOURS: Record<string, [number, number, number]> = {
  // base, border, accent
  red: [0x9e4a3c, 0xd9a43a, 0xc76a52],
  blue: [0x35557a, 0xd9c48a, 0x4f77a3],
  green: [0x3f6b4a, 0xd9a43a, 0x5c8c62],
  plum: [0x5e3a5c, 0xe2b04a, 0x84557f],
  ochre: [0x9c7430, 0x5c3a1c, 0xc49a48],
};

/**
 * A floor patch, `w` × `d` world units, one voxel thick: tiles (cream and terracotta checks), herringbone parquet,
 * a raised wooden platform with an edge trim (3 voxels high), a runner rug, or a round / rectangular / oval rug in a
 * colour (variant).
 */
export function floorPatch(kind: FloorKind, w: number, d: number, colour = "red") {
  const W = v(w);
  const D = v(d);
  const raised = kind === "platform";
  const g = new VoxelBuilder(W, raised ? 3 : 1, D);
  const [base, border, accent] = FLOOR_COLOURS[colour] ?? FLOOR_COLOURS.red;
  for (let z = 0; z < D; z++) {
    for (let x = 0; x < W; x++) {
      const edge = Math.min(x, z, W - 1 - x, D - 1 - z);
      let col: number | null = base;
      switch (kind) {
        case "tiles": {
          const check = (Math.floor(x / 4) + Math.floor(z / 4)) % 2 === 0;
          col = x % 4 === 0 || z % 4 === 0 ? 0xb8a98c : check ? 0xefe2c4 : 0xb5603e;
          if (edge === 0) col = 0x8a5a3a;
          break;
        }
        case "herringbone": {
          // planks 6 × 2 voxels, turned every other band
          const band = Math.floor((x + z) / 6) % 2;
          const along = band === 0 ? (x + 2 * z) % 6 : (2 * x + z) % 6;
          col = along === 0 ? C.woodDark : band === 0 ? C.wood : C.woodLight;
          if (edge < 2) col = C.woodDark;
          break;
        }
        case "platform":
          col = x % 8 === 0 ? C.woodDark : mixC(C.wood, C.woodLight, (z % 3) / 3);
          break;
        case "runner":
          col = edge === 0 || edge === 2 ? border : (x + z) % 7 === 0 ? accent : base;
          break;
        case "round":
        case "oval": {
          const r = Math.hypot((x - W / 2) / (W / 2), (z - D / 2) / (D / 2));
          if (r > 1) col = null;
          else if (r > 0.9) col = border;
          else if (r > 0.82 || (r > 0.45 && r < 0.5)) col = accent;
          break;
        }
        default: {
          col = edge < 2 ? border : edge === 3 || (x % 9 === 0 && z % 9 === 0) ? accent : base;
        }
      }
      if (col === null) continue;
      g.set(x, 0, z, col);
      if (raised) {
        g.set(x, 1, z, col);
        g.set(x, 2, z, edge === 0 ? C.woodDark : col);
      }
    }
  }
  return g;
}

/** A pendant lamp on a long cord: a brass dome shade with a glowing bulb under it. */
export function pendantLamp(cord = 18) {
  const g = new VoxelBuilder(9, cord + 7, 9);
  g.fillBox(4, 7, 4, 4, cord + 6, 4, C.iron);
  g.fillBox(1, 4, 1, 7, 5, 7, C.brass);
  g.fillBox(2, 6, 2, 6, 6, 6, C.brass);
  g.fillBox(0, 3, 0, 8, 3, 8, mixC(C.brass, 0x2a1a0e, 0.3));
  g.fillBox(3, 1, 3, 5, 2, 5, 0xfff0b8, true);
  return g;
}

/** Three little lanterns hanging at different heights from one bracket. */
export function lanternCluster() {
  const g = new VoxelBuilder(15, 26, 7);
  g.fillBox(0, 25, 3, 14, 25, 3, C.woodDark);
  const lamp = (x: number, top: number) => {
    g.fillBox(x + 2, top, 3, x + 2, 24, 3, C.iron);
    g.fillBox(x, top - 1, 1, x + 4, top - 1, 5, C.brassDark);
    g.fillBox(x, top - 6, 1, x + 4, top - 2, 5, 0xffd890, true);
    g.fillBox(x, top - 7, 1, x + 4, top - 7, 5, C.brassDark);
  };
  lamp(0, 18);
  lamp(5, 12);
  lamp(10, 20);
  return g;
}

/** A half-height wall (about 0.9 high) with a planter box of greenery along its top. */
export function halfWall(w: number) {
  const W = v(w);
  const D = v(0.3);
  const H = v(0.85);
  const g = new VoxelBuilder(W, H + 6, D);
  g.fillBox(0, 0, 0, W - 1, H - 1, D - 1, 0xe6d6b4);
  g.fillBox(0, 0, 0, W - 1, 1, D - 1, C.woodDark); // skirting
  for (let x = 0; x < W; x += 8) g.fillBox(x, 2, 0, x, H - 2, 0, 0xd2c09a); // panels
  g.fillBox(0, H - 1, 0, W - 1, H, D - 1, C.wood); // cap
  for (let x = 1; x < W - 1; x++) {
    const tall = 2 + ((x * 7) % 4);
    for (let y = H + 1; y < H + 1 + tall; y++) {
      g.set(x, y, 1 + (x % 3 === 0 ? 1 : 0), y > H + tall - 1 ? C.leafLight : C.leaf);
      if (x % 2 === 0) g.set(x, y, D - 2, C.leaf);
    }
  }
  return g;
}

/** A glass-and-wood partition: a timber frame with mullions and pale glass panes, about 1.6 high. */
export function glassPartition(w: number) {
  const W = v(w);
  const H = v(1.6);
  const g = new VoxelBuilder(W, H, 2);
  g.fillBox(0, 0, 0, W - 1, H - 1, 1, 0xbcd8dc);
  for (let x = 0; x < W; x += Math.max(6, Math.round(W / 4))) g.fillBox(x, 0, 0, x, H - 1, 1, C.woodDark);
  g.fillBox(W - 1, 0, 0, W - 1, H - 1, 1, C.woodDark);
  g.fillBox(0, 0, 0, W - 1, 3, 1, C.wood);
  g.fillBox(0, H - 2, 0, W - 1, H - 1, 1, C.wood);
  g.fillBox(0, v(0.8), 0, W - 1, v(0.8), 1, C.woodDark);
  for (let x = 2; x < W; x += 9) g.set(x, H - 6, 0, 0xeaf6f8); // a glint
  return g;
}

/** A short wooden railing: posts and a handrail, about 0.8 high. */
export function railing(w: number) {
  const W = v(w);
  const H = v(0.8);
  const g = new VoxelBuilder(W, H, 2);
  for (let x = 0; x < W; x += 4) g.fillBox(x, 0, 0, x, H - 3, 1, C.wood);
  g.fillBox(0, H - 2, 0, W - 1, H - 1, 1, C.woodDark);
  g.fillBox(0, 2, 0, W - 1, 2, 1, C.woodDark);
  return g;
}

/** A freestanding timber archway (two posts and a curved top), the way from the hall into the pantry. */
export function archFrame(w: number) {
  const W = v(w);
  const H = v(2.5);
  const g = new VoxelBuilder(W, H, 4);
  g.fillBox(0, 0, 0, 2, H - 1, 3, C.woodDark);
  g.fillBox(W - 3, 0, 0, W - 1, H - 1, 3, C.woodDark);
  const top = H - 6;
  for (let x = 0; x < W; x++) {
    const t = (x - W / 2) / (W / 2);
    const y = Math.round(top + (1 - t * t) * 3);
    g.fillBox(x, Math.min(y, H - 3), 0, x, H - 1, 3, C.wood);
  }
  g.fillBox(0, H - 1, 0, W - 1, H - 1, 3, C.woodDark);
  for (let x = 4; x < W - 4; x += 5) g.set(x, H - 2, 3, 0xffd890, true); // tiny lights along the arch
  return g;
}

/** An umbrella stand with two umbrellas. */
export function umbrellaStand() {
  const g = new VoxelBuilder(6, 16, 6);
  g.fillBox(0, 0, 0, 5, 6, 5, C.brassDark);
  g.fillBox(1, 6, 1, 4, 6, 4, 0x2a1a0e);
  g.fillBox(2, 6, 2, 2, 14, 2, C.red);
  g.fillBox(1, 14, 1, 3, 15, 3, C.red);
  g.fillBox(4, 6, 3, 4, 12, 3, 0x35557a);
  g.fillBox(3, 12, 2, 5, 13, 4, 0x35557a);
  return g;
}

/** A bench vise with a gear beside it. */
export function vise() {
  const g = new VoxelBuilder(8, 7, 6);
  g.fillBox(0, 0, 1, 7, 1, 4, C.iron);
  g.fillBox(1, 2, 1, 2, 5, 4, mixC(C.iron, 0xffffff, 0.15));
  g.fillBox(5, 2, 1, 6, 5, 4, mixC(C.iron, 0xffffff, 0.15));
  g.fillBox(3, 3, 2, 4, 3, 3, C.brass);
  g.fillBox(7, 3, 0, 7, 3, 5, C.woodDark);
  return g;
}

/** A copper kettle and a stack of mugs for the pantry counter. */
export function kettleAndMugs() {
  const g = new VoxelBuilder(12, 8, 6);
  g.fillBox(0, 0, 1, 4, 4, 5, 0xc27a3e);
  g.fillBox(1, 5, 2, 3, 5, 4, 0xc27a3e);
  g.fillBox(2, 6, 3, 2, 6, 3, C.woodDark);
  g.fillBox(5, 2, 3, 5, 3, 3, 0xc27a3e); // spout
  const mug = (x: number, z: number, col: number) => {
    g.fillBox(x, 0, z, x + 1, 2, z + 1, col);
    g.set(x + 2, 1, z, col);
  };
  mug(7, 1, 0xefe2c4);
  mug(7, 4, 0x4f77a3);
  mug(10, 2, 0xc76a52);
  return g;
}

/** A basket of round loaves. */
export function breadBasket() {
  const g = new VoxelBuilder(8, 5, 6);
  g.fillBox(0, 0, 0, 7, 2, 5, 0x9c7430);
  g.fillBox(1, 1, 1, 6, 1, 4, 0x6e4a1f);
  for (const [x, z] of [[1, 1], [4, 2], [2, 3]]) g.fillBox(x, 2, z, x + 2, 3, z + 1, 0xd9a35a);
  g.set(3, 4, 3, 0xe9c07a);
  return g;
}

/** A tall rack of rolled scrolls. */
export function scrollRack() {
  const g = new VoxelBuilder(14, 22, 6);
  g.fillBox(0, 0, 0, 1, 21, 5, C.woodDark);
  g.fillBox(12, 0, 0, 13, 21, 5, C.woodDark);
  for (const y of [0, 7, 14, 21]) g.fillBox(0, y, 0, 13, y, 5, C.wood);
  for (const y of [1, 8, 15]) {
    for (let x = 2; x < 12; x += 2) g.fillBox(x, y, 1, x + 1, y + 1 + (x % 4 === 0 ? 1 : 0), 4, x % 6 === 0 ? 0xefe2c4 : 0xe6cf9e);
  }
  return g;
}

/** A small mug rack on the wall with three hooks. */
export function mugRack() {
  const g = new VoxelBuilder(14, 8, 3);
  g.fillBox(0, 5, 0, 13, 7, 0, C.wood);
  for (const [x, col] of [[2, 0xefe2c4], [6, 0x4f77a3], [10, 0xc76a52]] as const) {
    g.set(x + 1, 4, 1, C.iron);
    g.fillBox(x, 0, 1, x + 2, 3, 2, col);
  }
  return g;
}
