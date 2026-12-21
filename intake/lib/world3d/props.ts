// Every model in the workshop is built in code, voxel by voxel (Life RPG's "art is code" rule).
// 32 voxels per world unit, so furniture has real detail (drawers, handles, book spines, cushions); the mesher
// emits 1/32 units per voxel, so MODEL_SCALE is 1. Small accents drawn in whole voxels are placed at scale 2, and
// the street outside is built coarse (8 or 16 voxels per unit) and placed at scale 4 or 2.
// Props face +z (toward the camera); the engine turns left-wall props by a quarter turn.
import { VoxelBuilder } from "../voxel/VoxelBuilder";

export const VPU = 32;
export const MODEL_SCALE = 32 / VPU;

/** Cosy timber workshop at night: cream plaster, honey floor, warm brass, a few glowing fantasy colours. */
export const C = {
  plaster: 0xf4e8d0,
  plasterShade: 0xe8d8ba,
  plasterLight: 0xfaf2e2,
  beam: 0x8a5a3c,
  beamDark: 0x6b4430,
  floor: [0xdba862, 0xd29d55, 0xe4b46e, 0xcc9650, 0xdfac66],
  floorGap: 0xa8743a,
  wood: 0xb8865a,
  woodLight: 0xd2a676,
  woodDark: 0x8f623f,
  brass: 0xd9a43a,
  brassLight: 0xf2d27a,
  brassDark: 0x9e7426,
  iron: 0x6f6a66,
  ironLight: 0x9b958e,
  paper: 0xfaf2df,
  paperShade: 0xe8dcc2,
  noteYellow: 0xf6e08a,
  notePink: 0xf4b8c0,
  ink: 0x3a2a1c,
  red: 0xc0392b,
  green: 0x4f9a5a,
  cork: 0xc79d6d,
  corkDark: 0xae845a,
  night: 0x2b3a66,
  nightLight: 0x3d5288,
  roofs: 0x1f2848,
  moon: 0xfff1c0,
  star: 0xfff6d2,
  bulb: 0xffd27a,
  flame: 0xffc95e,
  candle: 0xf7eedb,
  crystalPink: 0xff8fd8,
  crystalCyan: 0x7ff0ff,
  crystalGreen: 0x8affa0,
  crystalViolet: 0xb89cff,
  mushroom: 0x5fbfff,
  mushroomLight: 0x9fe0ff,
  stem: 0xeef4f6,
  lampGreen: 0x34a065,
  navy: 0x27305c,
  navyLight: 0x34407a,
  jade: 0x67c096,
  jadeLight: 0x9fe0bf,
  fox: 0xf8f7f2,
  foxShade: 0xdcdde4,
  owl: 0xa77b52,
  owlLight: 0xdcbf94,
  dragon: 0xcf8f50,
  dragonLight: 0xe8b678,
  dragonBelly: 0xf2dca0,
  leaf: 0x6fae55,
  leafLight: 0x9cd07a,
  pot: 0xb5603f,
  quilt: [0xd96c6c, 0xe8b45a, 0x7fb07a, 0x6f9fd0, 0xc98bd0, 0xf2e2c4],
  rug: 0x9e4a3c,
  rugLight: 0xc76a52,
  rugGold: 0xd9a43a,
  laptop: 0x8d939b,
  screen: 0xcfe6ff,
};

const u = (n: number) => Math.round(n * VPU);

/** A small seeded random generator, so the room looks the same on every visit. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Blend two colours (t = 0 → a, 1 → b). */
export function mixC(a: number, b: number, t: number): number {
  const ch = (c: number, sh: number) => (c >> sh) & 255;
  const m = (sh: number) => Math.round(ch(a, sh) + (ch(b, sh) - ch(a, sh)) * t);
  return (m(16) << 16) | (m(8) << 8) | m(0);
}

function planks(g: VoxelBuilder, w: number, d: number): void {
  for (let z = 0; z < d; z++) {
    for (let x = 0; x < w; x++) {
      const row = Math.floor(z / 5);
      const seam = z % 5 === 0 || (x + row * 13) % 41 === 0;
      const tone = C.floor[(row * 7 + Math.floor((x + row * 13) / 41) * 3) % C.floor.length];
      const grain = !seam && (x + row * 5) % 11 === 0 && z % 5 === 2;
      let colour = tone;
      if (seam) colour = mixC(C.floorGap, tone, 0.4);
      else if (grain) colour = mixC(tone, C.woodDark, 0.15);
      g.set(x, 0, z, colour);
    }
  }
}

/** One wall voxel's colour: wainscot, rail, plaster with speckles, timber posts and the top beam. */
function wallColour(along: number, y: number, h: number): number {
  if (y > h - 4) return C.beam;
  if (along % u(2.5) < 2 && y > u(0.9)) return C.beam;
  if (y < u(0.9)) return along % 10 === 0 ? C.woodDark : C.wood;
  if (y < u(1)) return C.beamDark;
  return C.plaster;
}

/** A diagonal timber brace from a post up to the top beam. */
function brace(along: number, h: number, set: (a: number, y: number, c: number) => void): void {
  for (let k = 0; k < u(0.7); k++) {
    set(along + 2 + k, h - 4 - u(0.7) + k, C.beam);
    set(along + 3 + k, h - 4 - u(0.7) + k, C.beam);
  }
}

/** String lights sagging between the posts, a warm bulb every few voxels. */
function stringLights(len: number, h: number, set: (a: number, y: number, c: number, glow: boolean) => void): void {
  const span = u(2.5);
  for (let a = 0; a < len; a++) {
    const t = (a % span) / span;
    const y = h - 6 - Math.round(Math.sin(t * Math.PI) * 7);
    set(a, y, C.beamDark, false);
    if (a % 5 === 2) set(a, y - 1, C.bulb, true);
  }
}

/** The thick base the rooms stand on, so the workshop reads as a diorama. Coarse: 8 voxels per unit (scale 4). */
export function plinth(w: number, d: number, h: number) {
  const W = Math.round(w * 8);
  const D = Math.round(d * 8);
  const H = Math.max(2, Math.round(h * 8));
  const g = new VoxelBuilder(W, H, D);
  for (let y = 0; y < H; y++) {
    for (let z = 0; z < D; z++) {
      for (let x = 0; x < W; x++) {
        const edge = x === 0 || z === 0 || x === W - 1 || z === D - 1;
        if (!edge && y < H - 1) continue;
        let colour = ((x + z + y) >> 1) % 2 ? 0x55576a : 0x62647a;
        if (y >= H - 1) colour = C.beamDark;
        g.set(x, y, z, colour);
      }
    }
  }
  return g;
}

/** A gear lying flat: a disc with teeth and a hole. */
function gear(g: VoxelBuilder, cx: number, y: number, cz: number, r: number, colour: number): void {
  for (let z = cz - r - 1; z <= cz + r + 1; z++) {
    for (let x = cx - r - 1; x <= cx + r + 1; x++) {
      const dist = Math.hypot(x - cx, z - cz);
      const angle = Math.atan2(z - cz, x - cx);
      const tooth = dist <= r + 1 && dist > r && Math.cos(angle * 6) > 0.3;
      if ((dist <= r && dist > 0.9) || tooth) g.set(x, y, z, colour);
    }
  }
}

/** A glowing crystal: a little upright prism, pointed at the top. */
function crystal(g: VoxelBuilder, x: number, y: number, z: number, height: number, colour: number): void {
  for (let k = 0; k < height; k++) {
    const r = k < height - 2 ? 1 : 0;
    g.fillBox(x - r, y + k, z - r, x + r, y + k, z + r, colour, true);
  }
}

function candleAt(g: VoxelBuilder, x: number, y: number, z: number, height: number): void {
  g.fillBox(x, y, z, x + 1, y + height, z + 1, C.candle);
  g.set(x, y + height + 1, z, C.flame, true);
  g.set(x + 1, y + height + 1, z + 1, C.flame, true);
  g.set(x, y + height + 2, z, C.flame, true);
}

/** The small table under the mail slot with the in-tray on top (INBOX). Faces +z; turned to face the room. */
export function inboxStand() {
  const w = u(0.8);
  const d = u(0.6);
  const g = new VoxelBuilder(w, u(1.1), d);
  const top = u(0.84);
  g.fillBox(0, top, 0, w - 1, top + 1, d - 1, C.woodLight);
  for (const [x, z] of [[1, 1], [w - 3, 1], [1, d - 3], [w - 3, d - 3]]) g.fillBox(x, 0, z, x + 1, top - 1, z + 1, C.woodDark);
  g.fillBox(1, u(0.3), 1, w - 2, u(0.3), d - 2, C.wood); // lower shelf
  // the in-tray: a shallow wooden box
  g.fillBox(2, top + 2, 2, w - 3, top + 2, d - 3, C.woodDark);
  for (let y = top + 2; y < top + 5; y++) {
    for (let x = 2; x < w - 2; x++) {
      g.set(x, y, 2, C.wood);
      g.set(x, y, d - 3, C.wood);
    }
    for (let z = 2; z < d - 2; z++) {
      g.set(2, y, z, C.wood);
      g.set(w - 3, y, z, C.wood);
    }
  }
  return g;
}

/** The pigeonhole sorting desk (TRIAGE): a desk with a cabinet of cubbies, letters, books and crystals. */
export function pigeonholeDesk() {
  const w = u(1.8);
  const d = u(1.0);
  const g = new VoxelBuilder(w, u(2), d);
  const top = u(0.74);
  g.fillBox(0, top, u(0.4), w - 1, top + 1, d - 1, C.woodLight);
  g.fillBox(0, 0, u(0.45), 1, top - 1, d - 2, C.woodDark);
  g.fillBox(w - u(0.6), 0, u(0.45), w - 1, top - 1, d - 2, C.wood); // drawers
  for (const y of [u(0.25), u(0.5)]) g.fillBox(w - u(0.6), y, d - 2, w - 2, y, d - 2, C.woodDark);
  for (const y of [u(0.15), u(0.4), u(0.62)]) g.set(w - u(0.3), y, d - 1, C.brass);
  // the cabinet of cubbies against the wall
  const cabTop = u(1.9);
  g.fillBox(0, top, 0, w - 1, cabTop, u(0.42), C.wood);
  const cols = 4;
  const rows = 3;
  const cw = Math.floor((w - 2) / cols);
  const ch = Math.floor((cabTop - top - 2) / rows);
  const fill = [C.paper, C.green, C.red, C.noteYellow, C.paperShade, C.navyLight];
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const x0 = 1 + c * cw + 1;
      const y0 = top + 2 + r * ch;
      g.clearBox(x0, y0, 2, x0 + cw - 2, y0 + ch - 2, u(0.42));
      const pick = (c * 3 + r * 5) % 7;
      if (pick === 6) {
        crystal(g, x0 + (cw >> 1) - 1, y0, u(0.25), ch - 2, [C.crystalCyan, C.crystalPink, C.crystalGreen][c % 3]);
      } else {
        for (let k = 0; k < cw - 2; k += 2) {
          g.fillBox(x0 + k, y0, 3, x0 + k, y0 + ch - 3 - ((k + r) % 3), u(0.38), fill[(pick + k) % fill.length]);
        }
      }
    }
  }
  g.fillBox(0, cabTop, 0, w - 1, cabTop, u(0.45), C.woodDark);
  // letters on the desk
  g.fillBox(u(0.3), top + 2, u(0.6), u(0.6), top + 2, u(0.8), C.paper);
  g.set(u(0.45), top + 3, u(0.7), C.red);
  candleAt(g, u(1.0), top + 2, u(0.55), 4);
  return g;
}

/** The workbench (FIXER): tools, gears, a vice, a crystal and a little laptop. */
export function workbench() {
  const w = u(2.2);
  const d = u(0.9);
  const g = new VoxelBuilder(w, u(1.5), d);
  const top = u(0.82);
  g.fillBox(0, top, 0, w - 1, top + 1, d - 1, C.woodLight);
  for (let x = 0; x < w; x += 7) g.fillBox(x, top, d - 1, x, top + 1, d - 1, C.woodDark);
  for (const [x, z] of [[1, 1], [w - 3, 1], [1, d - 3], [w - 3, d - 3]]) g.fillBox(x, 0, z, x + 1, top - 1, z + 1, C.woodDark);
  g.fillBox(2, u(0.25), 2, w - 3, u(0.25) + 1, d - 3, C.wood); // lower shelf
  g.fillBox(u(0.4), u(0.25) + 2, 3, u(0.9), u(0.25) + 6, d - 4, C.iron); // toolbox
  g.fillBox(u(0.4), u(0.25) + 7, 5, u(0.9), u(0.25) + 7, 6, C.ironLight);
  // golden runes along the front edge
  for (let x = 3; x < w - 3; x += 4) g.set(x, top, d, C.brassLight, true);
  // a vice on the right end
  g.fillBox(w - 5, top + 2, d - 5, w - 2, top + 5, d - 1, C.iron);
  g.fillBox(w - 4, top + 3, d, w - 3, top + 3, d, C.ironLight);
  // hammer and wrench
  g.fillBox(u(0.2), top + 2, u(0.55), u(0.6), top + 2, u(0.55), C.woodDark);
  g.fillBox(u(0.6), top + 2, u(0.5), u(0.65), top + 3, u(0.62), C.iron);
  g.fillBox(u(0.75), top + 2, u(0.7), u(1.05), top + 2, u(0.72), C.ironLight);
  // gears
  gear(g, u(1.3), top + 2, u(0.6), 3, C.brass);
  gear(g, u(1.55), top + 2, u(0.5), 2, C.brassLight);
  // a pot of tools and a green crystal at the back
  g.fillBox(u(0.25), top + 2, 2, u(0.4), top + 5, 4, C.woodDark);
  g.fillBox(u(0.28), top + 6, 3, u(0.28), top + 9, 3, C.ironLight);
  g.fillBox(u(0.35), top + 6, 2, u(0.35), top + 8, 2, C.red);
  crystal(g, u(0.6), top + 2, 3, 6, C.crystalGreen);
  // a small laptop
  g.fillBox(u(1.6), top + 2, 2, u(2.0), top + 2, 6, C.laptop);
  g.fillBox(u(1.6), top + 3, 1, u(2.0), top + 8, 1, C.laptop);
  g.fillBox(u(1.6) + 1, top + 4, 2, u(2.0) - 1, top + 7, 2, C.screen, true);
  return g;
}

/** The brass magnifying-glass inspection stand (CHECKER), a checklist board and a little side table. */
export function inspectionStand() {
  const w = u(1.1);
  const d = u(0.6);
  const g = new VoxelBuilder(w, u(2), d);
  const px = u(0.3);
  const pz = u(0.3);
  g.fillCylinderY(px, 0, 1, pz, 4, C.iron);
  g.fillBox(px, 2, pz, px + 1, u(1.45), pz + 1, C.brass);
  // the arm and the lens ring (in the x–y plane, facing the camera)
  const lx = px + 5;
  const ly = u(1.55);
  g.fillBox(px, u(1.45), pz, lx - 4, u(1.45) + 1, pz + 1, C.brass);
  for (let y = ly - 6; y <= ly + 6; y++) {
    for (let x = lx - 6; x <= lx + 6; x++) {
      const dist = Math.hypot(x - lx, y - ly);
      if (dist <= 5.6 && dist > 4.4) g.set(x, y, pz, C.brass);
      else if (dist <= 4.4) g.set(x, y, pz, dist < 2 ? 0xf4fbff : 0xd8eef8, dist < 2);
    }
  }
  // checklist board on a little easel in front
  const bx0 = 0;
  const bx1 = u(0.38);
  for (let y = u(0.55); y < u(1.1); y++) {
    for (let x = bx0; x <= bx1; x++) {
      const frame = x === bx0 || x === bx1 || y === u(0.55) || y === u(1.1) - 1;
      g.set(x, y, d - 1, frame ? C.woodDark : C.paper);
    }
  }
  for (let row = 0; row < 4; row++) {
    const y = u(1.0) - row * 2 - 1;
    g.set(bx0 + 2, y, d - 1, C.green);
    g.fillBox(bx0 + 4, y, d - 1, bx1 - 2, y, d - 1, C.paperShade);
  }
  g.fillBox(bx0 + 2, u(1.1), d - 1, bx0 + 4, u(1.1), d - 1, C.brass); // clip
  g.fillBox(bx0 + 1, 0, d - 2, bx0 + 1, u(0.55), d - 2, C.woodDark);
  g.fillBox(bx1 - 1, 0, d - 2, bx1 - 1, u(0.55), d - 2, C.woodDark);
  // side table for the cards
  const tx = u(0.62);
  const top = u(0.86);
  g.fillBox(tx, top, 1, w - 1, top + 1, d - 2, C.woodLight);
  g.fillBox(tx + 1, 0, 2, tx + 2, top - 1, 3, C.woodDark);
  g.fillBox(w - 3, 0, d - 4, w - 2, top - 1, d - 3, C.woodDark);
  return g;
}

/** The big cork wall board (ANALYST): pinned notes, red string between pins and two charts. */
export function corkBoard() {
  const w = u(2.2);
  const h = u(1.35);
  const g = new VoxelBuilder(w, h, 3);
  const dots = seeded(5);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const frame = x < 2 || x >= w - 2 || y < 2 || y >= h - 2;
      g.set(x, y, 0, C.woodDark);
      g.set(x, y, 1, frame ? C.woodDark : dots() < 0.15 ? C.corkDark : C.cork);
    }
  }
  const notes: [number, number, number, number, number][] = [
    [4, 12, 6, 7, C.paper],
    [13, 5, 6, 6, C.noteYellow],
    [21, 13, 8, 7, C.paper],
    [9, 2, 5, 5, C.notePink],
    [24, 3, 6, 5, C.noteYellow],
  ];
  const pins: [number, number][] = [];
  for (const [x, y, nw, nh, colour] of notes) {
    g.fillBox(x, y, 2, x + nw, y + nh, 2, colour);
    for (let yy = y + 1; yy < y + nh - 1; yy += 2) g.fillBox(x + 1, yy, 2, x + nw - 2, yy, 2, C.paperShade);
    pins.push([x + (nw >> 1), y + nh]);
    g.set(x + (nw >> 1), y + nh, 2, C.red);
  }
  // red string from pin to pin
  for (let i = 0; i + 1 < pins.length; i++) {
    const [ax, ay] = pins[i];
    const [bx, by] = pins[i + 1];
    const steps = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
    for (let s = 1; s < steps; s++) g.set(Math.round(ax + ((bx - ax) * s) / steps), Math.round(ay + ((by - ay) * s) / steps), 2, C.red);
  }
  // a rising line chart on the right
  g.fillBox(w - 9, 3, 2, w - 3, 10, 2, C.paper);
  for (let k = 0; k < 6; k++) g.set(w - 9 + k, 4 + k + (k % 2), 2, C.green);
  return g;
}

/** The cabinet under the cork board, with rolled maps and a jar. */
export function mapChest() {
  const w = u(2);
  const d = u(0.6);
  const g = new VoxelBuilder(w, u(1.1), d);
  const top = u(0.74);
  g.fillBox(0, 0, 0, w - 1, top, d - 1, C.wood);
  for (const y of [u(0.25), u(0.5)]) g.fillBox(1, y, d - 1, w - 2, y, d - 1, C.woodDark);
  for (const x of [u(0.5), u(1.5)]) for (const y of [u(0.12), u(0.37), u(0.62)]) g.set(x, y, d, C.brass);
  g.fillBox(0, top + 1, 0, w - 1, top + 1, d - 1, C.woodLight);
  g.fillBox(u(1.1), top + 2, 2, u(1.6), top + 3, 3, C.paperShade); // rolled maps
  g.fillBox(u(1.2), top + 4, 3, u(1.7), top + 5, 4, C.paper);
  g.fillBox(u(1.75), top + 2, 3, u(1.85), top + 6, 5, C.crystalViolet, true);
  return g;
}

/** The writing desk under the round window (REPORTER): quill, ink, newspapers and a candle. */
export function writingDesk() {
  const w = u(1.8);
  const d = u(0.7);
  const g = new VoxelBuilder(w, u(1.3), d);
  const top = u(0.72);
  g.fillBox(0, top, 0, w - 1, top + 1, d - 1, C.woodLight);
  for (const x of [1, w - 3]) g.fillBox(x, 0, 1, x + 1, top - 1, d - 2, C.woodDark);
  g.fillBox(w - u(0.55), u(0.4), 1, w - 3, top - 1, d - 2, C.wood);
  g.set(w - u(0.3), u(0.55), d - 1, C.brass);
  // a stack of newspapers on the left
  for (let k = 0; k < 4; k++) {
    g.fillBox(3, top + 2 + k, 2, u(0.55), top + 2 + k, d - 3, k % 2 ? C.paperShade : C.paper);
  }
  g.fillBox(4, top + 6, 3, u(0.5), top + 6, 4, C.ink);
  // an open page, the ink pot and the enchanted quill
  g.fillBox(u(0.75), top + 2, 3, u(1.15), top + 2, d - 3, C.paper);
  for (let z = 4; z < d - 3; z += 2) g.fillBox(u(0.78), top + 2, z, u(1.1), top + 2, z, C.paperShade);
  g.fillBox(u(1.25), top + 2, 4, u(1.32), top + 4, 6, C.ink);
  for (let k = 0; k < 7; k++) g.set(u(1.28) + (k >> 2), top + 5 + k, 5, 0xffffff, k > 3);
  g.set(u(1.28) + 2, top + 12, 5, C.crystalCyan, true);
  candleAt(g, w - 5, top + 2, 3, 5);
  return g;
}

/** The Product Creator's desk with a green banker's lamp. */
export function creatorDesk() {
  const w = u(1.6);
  const d = u(0.8);
  const g = new VoxelBuilder(w, u(1.3), d);
  const top = u(0.72);
  g.fillBox(0, top, 0, w - 1, top + 1, d - 1, C.woodDark);
  g.fillBox(0, 0, 1, u(0.45), top - 1, d - 2, C.wood);
  g.fillBox(w - u(0.45), 0, 1, w - 1, top - 1, d - 2, C.wood);
  for (const y of [u(0.22), u(0.47)]) {
    g.fillBox(1, y, d - 2, u(0.45) - 1, y, d - 2, C.woodDark);
    g.fillBox(w - u(0.45) + 1, y, d - 2, w - 2, y, d - 2, C.woodDark);
  }
  // banker's lamp on the left: brass stand, green glass shade, warm bulb underneath
  const lx = u(0.3);
  const lz = u(0.3);
  g.fillBox(lx - 2, top + 2, lz - 1, lx + 2, top + 2, lz + 1, C.brass);
  g.fillBox(lx, top + 3, lz, lx, top + 7, lz, C.brass);
  g.fillBox(lx - 4, top + 8, lz - 2, lx + 4, top + 9, lz + 2, C.lampGreen, true);
  g.fillBox(lx - 3, top + 10, lz - 1, lx + 3, top + 10, lz + 1, C.lampGreen, true);
  g.fillBox(lx - 2, top + 7, lz - 1, lx + 2, top + 7, lz + 1, C.bulb, true);
  // papers and a brass name plate
  g.fillBox(u(0.7), top + 2, 3, u(1.1), top + 2, d - 4, C.paper);
  g.fillBox(u(0.72), top + 3, 4, u(1.05), top + 3, d - 5, C.paperShade);
  g.fillBox(u(1.2), top + 2, d - 4, u(1.45), top + 3, d - 3, C.brass);
  return g;
}

/** A timber archway with an arched lintel and cream curtains tied at the sides. */
export function archway(span: number, H: number) {
  const S = u(span);
  const h = u(H);
  const g = new VoxelBuilder(S, h, 5);
  const top = u(2.5);
  for (let y = 0; y < h; y++) {
    for (let z = 0; z < 4; z++) {
      for (let x = 0; x < S; x++) {
        const post = x < 3 || x >= S - 3;
        const t = (x - S / 2) / (S / 2 - 3);
        // the opening is highest in the middle and curves down a little toward the posts
        const curve = top - Math.round((1 - Math.sqrt(Math.max(0, 1 - t * t))) * u(0.6));
        if (post || y >= curve) g.set(x, y, z, y > h - 4 || post ? C.beamDark : C.beam);
      }
    }
  }
  // curtains gathered at both sides of the opening
  for (const side of [0, 1]) {
    for (let y = u(0.4); y < top; y++) {
      const width = y > u(1.6) ? 4 + Math.round((y - u(1.6)) / 3) : 4;
      for (let k = 0; k < width; k++) {
        const x = side === 0 ? 3 + k : S - 4 - k;
        g.set(x, y, 4, k % 3 === 0 ? 0xeadfc8 : 0xf6efe0);
      }
    }
  }
  return g;
}

/** The patchwork bed (headboard at the back). */
export function bed() {
  const w = u(1.4);
  const d = u(2.2);
  const g = new VoxelBuilder(w, u(1.1), d);
  g.fillBox(0, 0, 0, w - 1, u(0.32), d - 1, C.woodDark);
  g.fillBox(0, 0, 0, w - 1, u(1.05), 2, C.wood);
  g.fillBox(1, u(0.8), 0, w - 2, u(1.05), 2, C.woodLight);
  g.fillBox(0, 0, d - 2, w - 1, u(0.5), d - 1, C.wood);
  g.fillBox(1, u(0.33), 3, w - 2, u(0.48), d - 3, C.paper);
  g.fillBox(3, u(0.49), 4, w - 4, u(0.58), 9, 0xffffff);
  for (let z = 11; z < d - 2; z++) {
    for (let x = 1; x < w - 1; x++) {
      const patch = C.quilt[(Math.floor(x / 4) + Math.floor(z / 4) * 2) % C.quilt.length];
      g.set(x, u(0.55), z, x % 4 === 0 || z % 4 === 0 ? mixC(patch, 0xffffff, 0.35) : patch);
      g.set(x, u(0.5), z, patch);
    }
  }
  for (let y = u(0.25); y < u(0.55); y++) {
    for (let z = 11; z < d - 2; z++) {
      g.set(0, y, z, C.quilt[(z >> 2) % C.quilt.length]);
      g.set(w - 1, y, z, C.quilt[((z >> 2) + 3) % C.quilt.length]);
    }
  }
  return g;
}

/** The bedside table with a little glowing lamp. */
export function bedsideTable() {
  const g = new VoxelBuilder(u(0.55), u(1.1), u(0.5));
  const top = u(0.55);
  g.fillBox(0, 0, 0, u(0.55) - 1, top, u(0.5) - 1, C.wood);
  g.fillBox(1, u(0.3), u(0.5) - 1, u(0.55) - 2, u(0.3), u(0.5) - 1, C.woodDark);
  g.fillBox(3, top + 1, 3, 5, top + 4, 5, C.brass);
  g.fillBox(1, top + 5, 1, 7, top + 9, 7, 0xffe6a8, true);
  return g;
}

/** A warm round rug for the middle of the workshop. */
export function rug(w: number, d: number) {
  const W = u(w);
  const D = u(d);
  const g = new VoxelBuilder(W, 1, D);
  for (let z = 0; z < D; z++) {
    for (let x = 0; x < W; x++) {
      const nx = (x - W / 2) / (W / 2);
      const nz = (z - D / 2) / (D / 2);
      const r = Math.hypot(nx, nz);
      if (r > 1) continue;
      let colour = C.rug;
      if (r > 0.88) colour = C.rugGold;
      else if (r > 0.78) colour = C.rugLight;
      else if ((Math.abs(x - W / 2) + Math.abs(z - D / 2)) % 9 < 2) colour = C.rugLight;
      g.set(x, 0, z, colour);
    }
  }
  return g;
}

/** Three glowing blue mushrooms. */
export function mushrooms() {
  const g = new VoxelBuilder(u(0.8), u(0.7), u(0.8));
  const caps: [number, number, number, number][] = [
    [5, 4, 8, 4],
    [9, 9, 5, 3],
    [3, 9, 4, 2],
  ];
  for (const [x, z, h, r] of caps) {
    g.fillBox(x, 0, z, x + 1, h, z + 1, C.stem);
    for (let k = 0; k < 3; k++) g.fillCylinderY(x + 0.5, h + k, h + k, z + 0.5, r - k, k === 2 ? C.mushroomLight : C.mushroom, true);
  }
  return g;
}

/** A cluster of glowing crystals for a corner. */
export function crystalCluster() {
  const g = new VoxelBuilder(u(0.6), u(0.8), u(0.6));
  crystal(g, 4, 0, 4, 11, C.crystalPink);
  crystal(g, 7, 0, 6, 7, C.crystalCyan);
  crystal(g, 2, 0, 7, 5, C.crystalViolet);
  crystal(g, 7, 0, 2, 4, C.crystalGreen);
  return g;
}

export function plant() {
  const g = new VoxelBuilder(u(0.7), u(1.3), u(0.7));
  const c = u(0.35);
  g.fillCylinderY(c, 0, u(0.35), c, u(0.22), C.pot);
  g.fillCylinderY(c, u(0.35), u(0.37), c, u(0.25), mixC(C.pot, 0xffffff, 0.2));
  const rand = seeded(3);
  for (let i = 0; i < 170; i++) {
    const a = rand() * Math.PI * 2;
    const rr = rand() * u(0.3);
    const y = u(0.38) + Math.floor(rand() * u(0.85));
    g.set(c + Math.cos(a) * rr, y, c + Math.sin(a) * rr, i % 3 ? C.leaf : C.leafLight);
  }
  return g;
}

/** A floating candle (the engine bobs it up and down). */
export function floatingCandle() {
  const g = new VoxelBuilder(3, 9, 3);
  g.fillBox(0, 0, 0, 2, 5, 2, C.candle);
  g.set(1, 6, 1, C.flame, true);
  g.set(1, 7, 1, C.flame, true);
  g.set(1, 8, 1, 0xfff1c0, true);
  return g;
}

/** A brass wall lantern with glowing glass. */
export function lantern() {
  const g = new VoxelBuilder(6, 10, 5);
  g.fillBox(0, 0, 0, 5, 0, 4, C.brassDark);
  g.fillBox(1, 1, 1, 4, 6, 3, 0xffe2a0, true);
  g.fillBox(0, 7, 0, 5, 7, 4, C.brassDark);
  g.fillBox(2, 8, 2, 3, 9, 2, C.brass);
  return g;
}

/** The spectacled owl on the beam. */
export function owl() {
  const g = new VoxelBuilder(u(0.5), u(0.6), u(0.45));
  const cx = u(0.25);
  for (let y = 0; y < u(0.55); y++) {
    const r = y < 3 ? 2.5 : y > u(0.45) ? 3 : 3.6;
    g.fillCylinderY(cx, y, y, 3.5, r, y > u(0.3) ? C.owl : C.owlLight);
  }
  g.fillBox(cx - 2, u(0.4), 6, cx - 1, u(0.4) + 1, 6, 0xffffff);
  g.fillBox(cx + 1, u(0.4), 6, cx + 2, u(0.4) + 1, 6, 0xffffff);
  g.set(cx - 1, u(0.4), 7, C.ink);
  g.set(cx + 1, u(0.4), 7, C.ink);
  for (const ex of [cx - 2, cx + 1]) {
    for (const [dx, dy] of [[-1, 0], [2, 0], [0, 2], [1, 2], [0, -1], [1, -1]]) g.set(ex + dx, u(0.4) + dy, 7, C.brass);
  }
  g.set(cx, u(0.37), 7, C.brass);
  g.set(cx - 3, u(0.55), 3, C.owl);
  g.set(cx + 3, u(0.55), 3, C.owl);
  g.fillBox(cx - 2, 0, 5, cx + 2, 0, 6, C.brassDark);
  return g;
}

/** The jade rabbit on the window sill. */
export function jadeRabbit() {
  const g = new VoxelBuilder(7, 10, 6);
  g.fillCylinderY(3, 0, 3, 3, 2.6, C.jade, true);
  g.fillCylinderY(3, 4, 6, 3, 1.8, C.jadeLight, true);
  g.fillBox(2, 7, 3, 2, 9, 3, C.jadeLight, true);
  g.fillBox(4, 7, 3, 4, 9, 3, C.jadeLight, true);
  g.set(2, 5, 5, C.ink);
  g.set(4, 5, 5, C.ink);
  return g;
}

/** The two-tailed white fox curled up asleep. */
export function fox() {
  const g = new VoxelBuilder(u(0.7), u(0.35), u(0.55));
  g.fillCylinderY(5, 0, 3, 4.5, 4, C.fox);
  g.fillCylinderY(5, 4, 4, 4.5, 3, C.foxShade);
  g.fillBox(7, 1, 3, 10, 4, 7, C.fox); // head resting on the body
  g.set(8, 5, 4, C.fox);
  g.set(10, 5, 4, C.fox);
  g.set(8, 3, 7, C.ink);
  g.set(10, 3, 7, C.ink);
  g.set(9, 2, 8, C.notePink);
  // two tails curling around
  for (let k = 0; k < 7; k++) {
    g.set(1 + k, 1, 8, k > 4 ? C.foxShade : C.fox);
    g.set(1 + k, 2, 0, k > 4 ? C.foxShade : C.fox);
    g.set(k, 1, 1 + (k >> 1), C.fox);
  }
  return g;
}

/** The baby dragon asleep, curled up with its wings folded. */
export function dragon() {
  const g = new VoxelBuilder(u(0.8), u(0.5), u(0.55));
  g.fillCylinderY(6, 0, 3, 4.5, 4, C.dragon);
  g.fillCylinderY(6, 0, 1, 4.5, 3, C.dragonBelly);
  g.fillBox(3, 4, 2, 9, 5, 6, C.dragonLight); // folded wings
  g.fillBox(9, 1, 3, 12, 4, 7, C.dragon); // head
  g.set(11, 3, 8, C.ink);
  g.fillBox(10, 5, 4, 10, 6, 4, C.paper); // horns
  g.fillBox(12, 5, 4, 12, 6, 4, C.paper);
  for (let k = 0; k < 6; k++) g.set(k, 1, 8 - (k >> 1), C.dragon); // tail
  g.set(0, 2, 6, C.dragonLight);
  return g;
}

/** A small star hanging from the bedroom beam on a thread. */
export function hangingStar(thread: number) {
  const g = new VoxelBuilder(5, thread + 5, 1);
  g.fillBox(2, 5, 0, 2, thread + 4, 0, C.paperShade);
  for (const [x, y] of [[2, 0], [1, 1], [2, 1], [3, 1], [0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [1, 3], [2, 3], [3, 3], [2, 4]]) {
    g.set(x, y, 0, C.star, true);
  }
  return g;
}

// ---------- the building: floors and walls as thin slabs (a full room volume would be tens of millions of voxels) ----------

/** A plank floor, one voxel thick. Coarser than the furniture (16 voxels per unit, place at scale 2) to stay cheap. */
export function floorSlab(W: number, D: number) {
  const w = Math.round(W * 16);
  const d = Math.round(D * 16);
  const g = new VoxelBuilder(w, 1, d);
  planks(g, w, d);
  return g;
}

export interface WallOptions {
  /** Centre of the front door along the wall (world units from the wall's start). */
  door?: number;
  /** Centre of the brass mail slot. */
  mailSlot?: number;
  /** Centres of the round moon windows. */
  windows?: readonly number[];
  /** Centres of closed doors to rooms that open later. */
  closedDoors?: readonly number[];
  /** The bedroom: night sky painted above the wainscot, no braces or string lights. */
  starry?: boolean;
}

/**
 * One stretch of wall along x, facing +z, `L` long and `H` tall (world units): wainscot, timber posts and braces,
 * cream plaster, string lights; with a door, the mail slot, the moon window or closed doors where asked.
 */
export function wall(L: number, H: number, opts: WallOptions = {}) {
  const w = Math.max(1, u(L));
  const h = u(H);
  const g = new VoxelBuilder(w, h, 4);
  const stars = seeded(11 + w);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let colour = wallColour(x, y, h);
      let glow = false;
      if (opts.starry && y >= u(1.5) && y < h - 4) {
        colour = y > u(2.3) ? C.navy : C.navyLight;
        if (stars() < 0.025) {
          colour = C.star;
          glow = true;
        }
      }
      g.set(x, y, 0, colour, glow);
      g.set(x, y, 1, colour, glow);
    }
  }
  if (!opts.starry) {
    for (let post = u(2.5); post < w - u(1); post += u(5)) brace(post, h, (a, y, c) => g.set(a, y, 1, c));
  }
  if (opts.door !== undefined) frontDoor(g, u(opts.door));
  if (opts.mailSlot !== undefined) mailSlot(g, u(opts.mailSlot));
  for (const at of opts.windows ?? []) moonWindow(g, u(at));
  for (const at of opts.closedDoors ?? []) closedDoor(g, u(at));
  if (!opts.starry) stringLights(w, h, (a, y, c, glow) => g.set(a, y, 3, c, glow));
  return g;
}

function frontDoor(g: VoxelBuilder, dx: number): void {
  const half = u(0.6);
  const top = u(2.35);
  for (let y = 1; y < top; y++) {
    for (let x = dx - half - 3; x < dx + half + 3; x++) {
      const frame = x < dx - half || x >= dx + half || y >= top - 3;
      if (frame) {
        for (let z = 0; z < 3; z++) g.set(x, y, z, C.beamDark);
      } else {
        const colour = (x - dx) % 8 === 0 ? C.woodDark : C.wood;
        g.set(x, y, 0, colour);
        g.set(x, y, 1, colour);
        g.clear(x, y, 3);
      }
    }
  }
  for (const y of [u(0.6), u(1.7)]) for (let x = dx - half; x < dx + half; x++) g.set(x, y, 2, C.iron);
  g.fillBox(dx + half - 6, u(1.05), 2, dx + half - 5, u(1.05) + 1, 2, C.brass);
}

function mailSlot(g: VoxelBuilder, sx: number): void {
  for (let y = u(1.15); y < u(1.4); y++) {
    for (let x = sx - u(0.25); x < sx + u(0.25); x++) {
      const slot = Math.abs(y - u(1.27)) < 1 && Math.abs(x - sx) < u(0.18);
      g.set(x, y, 2, slot ? C.ink : C.brass);
    }
  }
  for (let x = sx - u(0.25); x < sx + u(0.25); x++) g.set(x, u(1.4) - 1, 2, C.brassLight);
}

function moonWindow(g: VoxelBuilder, cx: number): void {
  const cy = u(1.95);
  const r = u(0.65);
  const sky = seeded(7);
  for (let y = cy - r - 3; y <= cy + r + 3; y++) {
    for (let x = cx - r - 3; x <= cx + r + 3; x++) {
      const dist = Math.hypot(x - cx, y - cy);
      if (dist > r + 3) continue;
      if (dist > r - 1) {
        for (let z = 0; z < 3; z++) g.set(x, y, z, C.beamDark);
        continue;
      }
      const mullion = Math.abs(x - cx) < 1.5 || Math.abs(y - cy) < 1.5;
      const roofLine = cy - r + 10 + Math.abs(((x - cx + 80) % 18) - 8);
      let colour = y > cy ? C.nightLight : C.night;
      let glow = false;
      if (y < roofLine) colour = C.roofs;
      if (Math.hypot(x - (cx + 9), y - (cy + 9)) < 6) {
        colour = C.moon;
        glow = true;
      } else if (y > cy + 2 && sky() < 0.03) {
        colour = C.star;
        glow = true;
      }
      if (mullion) {
        colour = C.beamDark;
        glow = false;
      }
      g.set(x, y, 0, colour, glow);
      g.set(x, y, 1, mullion ? C.beamDark : colour, glow && !mullion);
    }
  }
  g.fillBox(cx - u(0.55), cy - r - 4, 2, cx + u(0.55), cy - r - 3, 3, C.woodDark); // sill
}

/** A closed plank door with iron bands and a brass ring: a room that opens later. */
function closedDoor(g: VoxelBuilder, dx: number): void {
  const half = u(0.55);
  const top = u(2.1);
  for (let y = 1; y < top; y++) {
    for (let x = dx - half - 3; x < dx + half + 3; x++) {
      const frame = x < dx - half || x >= dx + half || y >= top - 3;
      if (frame) {
        for (let z = 0; z < 3; z++) g.set(x, y, z, C.beamDark);
      } else {
        const plank = (x - dx + half) % 7 === 0;
        g.set(x, y, 0, C.woodDark);
        g.set(x, y, 1, plank ? C.beamDark : C.woodDark);
        g.clear(x, y, 3);
      }
    }
  }
  for (const y of [u(0.45), u(1.6)]) for (let x = dx - half; x < dx + half; x++) g.set(x, y, 2, C.iron);
  for (let k = -2; k <= 2; k++) {
    g.set(dx + half - 7 + k, u(1.05) + Math.abs(k) - 2, 2, C.brass);
    g.set(dx + half - 7 + k, u(1.05) - Math.abs(k) + 2, 2, C.brass);
  }
}

// ---------- furniture with real detail ----------

const SPINES = [0x8e3b2f, 0x2f5d7c, 0x4f7a3a, 0xc59b3c, 0x6b3f6f, 0x2c2c3a, 0xb0563a, 0x3d6f6a, 0xe0d2b0, 0x7a2f3d];

/** A tall bookcase: four shelves of books with different spines and heights, a few leaning, a jar and a plant. */
export function bookshelf() {
  const w = u(1.2);
  const h = u(1.8);
  const d = u(0.4);
  const g = new VoxelBuilder(w, h, d);
  g.fillBox(0, 0, 0, w - 1, h - 1, 1, C.woodDark); // back
  g.fillBox(0, 0, 0, 2, h - 1, d - 1, C.woodDark);
  g.fillBox(w - 3, 0, 0, w - 1, h - 1, d - 1, C.woodDark);
  g.fillBox(0, h - 3, 0, w - 1, h - 1, d - 1, C.beamDark);
  const shelves = [0, u(0.45), u(0.88), u(1.31)];
  const rand = seeded(23);
  for (const sy of shelves) {
    g.fillBox(0, sy, 0, w - 1, sy + 1, d - 1, C.wood);
    let x = 3;
    while (x < w - 6) {
      if (rand() < 0.1) {
        // a small brass jar or a stack of lying books
        if (rand() < 0.5) {
          g.fillBox(x, sy + 2, 4, x + 4, sy + 7, 8, C.brass);
          g.fillBox(x + 1, sy + 8, 5, x + 3, sy + 8, 7, C.brassLight);
        } else {
          for (let k = 0; k < 3; k++) g.fillBox(x, sy + 2 + k * 2, 3, x + 8, sy + 3 + k * 2, d - 3, SPINES[(k * 3 + x) % SPINES.length]);
        }
        x += 10;
        continue;
      }
      const width = 2 + Math.floor(rand() * 3);
      const height = u(0.26) + Math.floor(rand() * u(0.1));
      const colour = SPINES[Math.floor(rand() * SPINES.length)];
      g.fillBox(x, sy + 2, 2, x + width - 1, sy + 1 + height, d - 2, colour);
      // a gold band on some spines
      if (rand() < 0.4) g.fillBox(x, sy + height - 3, d - 2, x + width - 1, sy + height - 3, d - 2, C.brassLight);
      x += width + (rand() < 0.15 ? 1 : 0);
    }
  }
  return g;
}

/** A deep armchair with a seat cushion, a back cushion, rolled arms and little wooden feet. */
export function armchair() {
  const w = u(0.9);
  const h = u(0.9);
  const d = u(0.85);
  const g = new VoxelBuilder(w, h, d);
  const fabric = 0x9a4a3c;
  const light = 0xb8604c;
  const dark = 0x7a362c;
  for (const [x, z] of [[2, 2], [w - 4, 2], [2, d - 4], [w - 4, d - 4]]) g.fillBox(x, 0, z, x + 1, 3, z + 1, C.woodDark);
  g.fillBox(0, 4, 0, w - 1, u(0.38), d - 1, dark); // base
  g.fillBox(0, 4, 0, w - 1, h - 1, u(0.22), fabric); // back
  g.fillBox(3, u(0.4), u(0.22), w - 4, h - 4, u(0.3), light); // back cushion
  g.fillBox(0, 4, 0, u(0.16), u(0.6), d - 1, fabric); // arms
  g.fillBox(w - u(0.16), 4, 0, w - 1, u(0.6), d - 1, fabric);
  g.fillBox(1, u(0.6), 0, u(0.16) - 1, u(0.6) + 2, d - 1, light);
  g.fillBox(w - u(0.16) + 1, u(0.6), 0, w - 2, u(0.6) + 2, d - 1, light);
  g.fillBox(u(0.16) + 1, u(0.38), u(0.24), w - u(0.16) - 2, u(0.46), d - 2, light); // seat cushion
  g.fillBox(w / 2, u(0.39), u(0.24), w / 2, u(0.46), d - 2, dark); // seam
  // a knitted throw over one arm
  g.fillBox(w - u(0.16), u(0.3), u(0.3), w - 1, u(0.62), u(0.55), 0xe8b45a);
  return g;
}

/** A brass floor lamp with a pleated cream shade glowing at its rim. */
export function floorLamp() {
  const s = u(0.4);
  const h = u(1.55);
  const g = new VoxelBuilder(s, h, s);
  const c = s / 2;
  g.fillCylinderY(c, 0, 1, c, u(0.14), C.brassDark);
  g.fillBox(c - 1, 2, c - 1, c, h - u(0.3), c, C.brass);
  for (let y = h - u(0.32); y < h; y++) {
    const t = (y - (h - u(0.32))) / u(0.32);
    const r = u(0.19) - t * u(0.08);
    for (let z = 0; z < s; z++) {
      for (let x = 0; x < s; x++) {
        const dist = Math.hypot(x - c + 0.5, z - c + 0.5);
        if (dist <= r && dist > r - 1.6) {
          const pleat = Math.round(Math.atan2(z - c, x - c) * 4) % 2 === 0;
          const rim = y === h - u(0.32);
          g.set(x, y, z, rim ? C.bulb : pleat ? 0xf6ead0 : 0xeadcc0, rim);
        }
      }
    }
  }
  g.fillBox(c - 2, h - u(0.3), c - 2, c + 1, h - u(0.24), c + 1, C.bulb, true);
  return g;
}

/** The kitchen counter: cupboards with drawers and handles, a wooden top, the teapot, mugs and a jar of biscuits. */
export function kitchenCounter() {
  const w = u(2.4);
  const d = u(0.6);
  const top = u(0.88);
  const g = new VoxelBuilder(w, u(1.3), d);
  g.fillBox(0, 0, 0, w - 1, 2, d - 3, C.beamDark); // kick plate
  g.fillBox(0, 3, 0, w - 1, top - 1, d - 2, 0x7d9a8a); // sage cupboards
  const doors = 4;
  const dw = Math.floor(w / doors);
  for (let k = 0; k < doors; k++) {
    const x0 = k * dw + 1;
    const x1 = x0 + dw - 3;
    // drawer on top, door below, each with a brass handle
    g.fillBox(x0, top - u(0.18), d - 2, x1, top - 3, d - 1, 0x8fae9c);
    g.fillBox(x0, 5, d - 2, x1, top - u(0.2), d - 1, 0x8fae9c);
    g.fillBox((x0 + x1) / 2 - 2, top - u(0.11), d - 1, (x0 + x1) / 2 + 2, top - u(0.11), d - 1, C.brass);
    g.fillBox(k % 2 ? x0 + 3 : x1 - 3, u(0.3), d - 1, k % 2 ? x0 + 3 : x1 - 3, u(0.45), d - 1, C.brass);
  }
  g.fillBox(0, top, 0, w - 1, top + 2, d - 1, C.woodLight); // counter top
  // the teapot: round blue body, spout, handle, lid with a knob
  const tx = u(0.6);
  const tz = u(0.3);
  for (let y = 0; y < 9; y++) {
    const r = 5.5 - Math.abs(y - 4) * 0.55;
    g.fillCylinderY(tx, top + 3 + y, top + 3 + y, tz, r, 0x4a6fa5);
  }
  g.fillCylinderY(tx, top + 12, top + 12, tz, 3, 0x3a5a8a);
  g.set(tx, top + 13, tz, C.brassLight);
  for (let k = 0; k < 5; k++) g.set(tx + 6 + k, top + 5 + k, tz, 0x4a6fa5);
  g.fillBox(tx - 8, top + 5, tz, tx - 7, top + 9, tz, 0x3a5a8a);
  // three mugs, each a different colour, and steam-free because it is late
  [0xd96c6c, 0xf2e2c4, 0x7fb07a].forEach((colour, i) => {
    const mx = u(1.15) + i * 8;
    g.fillCylinderY(mx, top + 3, top + 8, u(0.32), 2.6, colour);
    g.fillCylinderY(mx, top + 8, top + 8, u(0.32), 1.6, 0x5a3a22);
    g.fillBox(mx + 3, top + 4, u(0.32), mx + 3, top + 6, u(0.32), colour);
  });
  // the biscuit jar and a cutting board with bread
  g.fillCylinderY(u(1.85), top + 3, top + 12, u(0.25), 4, 0xd8e6ea);
  g.fillCylinderY(u(1.85), top + 13, top + 14, u(0.25), 4.2, C.woodDark);
  g.fillBox(u(1.95) + 3, top + 3, u(0.18), u(2.3), top + 3, u(0.48), C.woodDark);
  g.fillBox(u(2.02) + 3, top + 4, u(0.24), u(2.2), top + 7, u(0.4), 0xd9a45a);
  return g;
}

/** A little iron stove with a glowing fire window, a chimney pipe and a copper kettle on top. */
export function stove() {
  const w = u(0.9);
  const d = u(0.7);
  const g = new VoxelBuilder(w, u(2.6), d);
  g.fillBox(2, 0, 2, w - 3, u(0.9), d - 3, 0x3b3a40);
  g.fillBox(0, u(0.9), 0, w - 1, u(0.9) + 2, d - 1, 0x2c2b30);
  for (const [x, z] of [[2, 2], [w - 4, 2], [2, d - 4], [w - 4, d - 4]]) g.fillBox(x, 0, z, x + 1, 2, z + 1, 0x2c2b30);
  // the fire window: glowing coals behind iron bars
  for (let y = u(0.2); y < u(0.62); y++) {
    for (let x = u(0.22); x < w - u(0.22); x++) {
      const bar = (x - u(0.22)) % 5 === 0;
      const flame = y < u(0.35) ? 0xff7a2a : y < u(0.5) ? 0xffa84a : 0xffd27a;
      g.set(x, y, d - 3, bar ? 0x2c2b30 : flame, !bar);
    }
  }
  g.fillBox(w / 2 - 3, u(0.92), d / 2 - 3, w / 2 + 2, u(2.6) - 1, d / 2 + 2, 0x2c2b30); // chimney pipe
  // copper kettle
  g.fillCylinderY(u(0.25), u(0.93), u(1.1), u(0.45), 4.5, 0xc0703a);
  g.fillCylinderY(u(0.25), u(1.11), u(1.12), u(0.45), 2, 0xe09050);
  return g;
}

// ---------- the sleeping town outside (coarse) ----------

const N = {
  plaster: [0x3b3a55, 0x433f5a, 0x37344d, 0x464261],
  timber: 0x221a18,
  roof: [0x2a3046, 0x31283a, 0x2b3a42],
  snow: 0xdfe6f2,
  snowShade: 0xbac6da,
  window: 0x161b30,
  sill: 0x2c2420,
  stone: 0x55576a,
  stoneLight: 0x6a6c82,
  iron: 0x23232b,
};

/**
 * A dark, sleeping town house: timber frame on plaster, unlit windows, a steep snowy gable roof and a chimney.
 * Coarse: 8 voxels per unit (place at scale 4). `w` along x, `d` deep, `h` to the eaves, in world units.
 */
export function house(w: number, d: number, h: number, seed: number) {
  const W = Math.round(w * 8);
  const D = Math.round(d * 8);
  const H = Math.round(h * 8);
  const roofH = Math.round(D * 0.6);
  const g = new VoxelBuilder(W + 2, H + roofH + 6, D + 2);
  const rand = seeded(seed);
  const plaster = N.plaster[seed % N.plaster.length];
  const roof = N.roof[seed % N.roof.length];
  // solid inside, so the mesher emits no inner faces
  g.fillBox(2, 0, 2, W - 1, H - 1, D - 1, plaster);
  for (let y = 0; y < H; y++) {
    for (let z = 1; z <= D; z++) {
      for (let x = 1; x <= W; x++) {
        const edge = x === 1 || x === W || z === 1 || z === D;
        if (!edge) continue;
        const along = z === 1 || z === D ? x : z;
        const timber = along % 6 === 1 || y % Math.max(4, Math.round(H / 2)) === 0 || y === H - 1;
        g.set(x, y, z, timber ? N.timber : plaster);
      }
    }
  }
  // unlit windows with sills, on the front (+z) and the sides
  for (let floor = 0; floor < 2; floor++) {
    const wy = 2 + floor * Math.round(H / 2);
    if (wy + 3 >= H) continue;
    for (let x = 3; x < W - 2; x += 6) {
      g.fillBox(x, wy, D, x + 2, wy + 3, D + 1, N.window);
      g.fillBox(x, wy - 1, D + 1, x + 2, wy - 1, D + 1, N.sill);
    }
    for (let z = 3; z < D - 2; z += 6) g.fillBox(W, wy, z, W + 1, wy + 3, z + 2, N.window);
  }
  // one or two houses keep a dim candle in a window
  if (seed % 4 === 3 && H > 8) g.fillBox(3, 2, D, 5, 5, D + 1, 0xd9934a, true);
  // flower boxes under the ground-floor windows, a little snow on the flowers
  for (let x = 3; x < W - 2; x += 6) {
    if (Math.abs(x + 1 - Math.round(W / 2)) < 3) continue;
    g.fillBox(x, 1, D + 1, x + 2, 1, D + 2, 0x6b4430);
    g.fillBox(x, 2, D + 2, x + 2, 2, D + 2, [0xb84a5a, 0x8a6ab8, 0xd9a43a][(x + seed) % 3]);
  }
  // a wooden door with a lit step, on the front
  g.fillBox(Math.round(W / 2) - 1, 0, D, Math.round(W / 2) + 1, 5, D + 1, 0x5a3a28);
  g.set(Math.round(W / 2) + 1, 3, D + 2, C.brass);
  g.fillBox(Math.round(W / 2) - 1, 0, D + 2, Math.round(W / 2) + 1, 0, D + 2, N.stone);
  // the gable roof, ridge along x, snow on top
  for (let k = 0; k <= roofH; k++) {
    const z0 = k;
    const z1 = D + 1 - k;
    if (z1 < z0) break;
    const y = H + k;
    for (let x = 0; x <= W + 1; x++) {
      g.set(x, y, z0, k >= roofH - 1 ? N.snow : roof);
      g.set(x, y, z1, k >= roofH - 1 ? N.snow : roof);
    }
    // a strip of snow along every other roof course (whole rows, so the mesher merges them)
    if (k % 3 === 0) for (let x = 0; x <= W + 1; x++) g.set(x, y + 1, z1, N.snowShade);
    // the gable ends, solid under the roof
    if (z1 - z0 > 1) g.fillBox(1, y, z0 + 1, W, y, z1 - 1, plaster);
  }
  // chimney with a cap of snow
  const cx = Math.round(W * (0.25 + rand() * 0.5));
  g.fillBox(cx, H + Math.round(roofH / 2), Math.round(D / 2) + 1, cx + 1, H + roofH + 3, Math.round(D / 2) + 2, N.stone);
  g.fillBox(cx, H + roofH + 4, Math.round(D / 2) + 1, cx + 1, H + roofH + 4, Math.round(D / 2) + 2, N.snow);
  return g;
}

/** A little humpbacked stone bridge across the canal, snow on its parapets. 16 voxels per unit (scale 2). */
export function stoneBridge() {
  const w = 48;
  const d = 80;
  const g = new VoxelBuilder(w, 20, d);
  for (let z = 0; z < d; z++) {
    const t = (z - d / 2) / (d / 2);
    const top = Math.round(10 * (1 - t * t)) + 3;
    for (let x = 4; x < w - 4; x++) g.fillBox(x, 0, z, x, top, z, ((x + z) >> 2) % 2 ? N.stone : N.stoneLight);
    g.fillBox(0, 0, z, 3, top + 3, z, N.stone);
    g.fillBox(w - 4, 0, z, w - 1, top + 3, z, N.stone);
    g.fillBox(0, top + 4, z, 3, top + 4, z, N.snow);
    g.fillBox(w - 4, top + 4, z, w - 1, top + 4, z, N.snow);
  }
  // the arch underneath
  for (let z = 22; z < d - 22; z++) {
    const t = (z - d / 2) / (d / 2 - 22);
    const h = Math.round(7 * Math.sqrt(Math.max(0, 1 - t * t)));
    g.clearBox(0, 0, z, w - 1, h, z);
  }
  return g;
}

/** A black cat curled on a ridge, eyes half open and glowing. 16 voxels per unit (scale 2). */
export function cat() {
  const g = new VoxelBuilder(8, 6, 4);
  g.fillBox(1, 0, 0, 6, 2, 3, 0x15141a);
  g.fillBox(5, 2, 0, 7, 4, 3, 0x15141a);
  g.set(5, 5, 0, 0x15141a);
  g.set(7, 5, 0, 0x15141a);
  g.set(5, 3, 3, 0xf2d24a, true);
  g.set(7, 3, 3, 0xf2d24a, true);
  for (let k = 0; k < 4; k++) g.set(0, k % 2, k, 0x15141a); // tail
  return g;
}

/** A warm iron street lantern on a post. 16 voxels per unit (scale 2): about 2.4 units tall. */
export function streetLantern() {
  const g = new VoxelBuilder(7, 40, 7);
  g.fillBox(1, 0, 1, 5, 1, 5, N.iron);
  g.fillBox(3, 2, 3, 3, 32, 3, N.iron);
  g.fillBox(1, 33, 1, 5, 33, 5, N.iron);
  g.fillBox(2, 34, 2, 4, 37, 4, 0xffd27a, true);
  for (const [x, z] of [[1, 1], [5, 1], [1, 5], [5, 5]]) g.fillBox(x, 34, z, x, 37, z, N.iron);
  g.fillBox(1, 38, 1, 5, 38, 5, N.iron);
  g.fillBox(2, 39, 2, 4, 39, 4, N.snow);
  return g;
}

/** The little stone fountain on the square, its water frozen into blue ice. 16 voxels per unit (scale 2). */
export function fountain() {
  const s = 36;
  const c = s / 2;
  const g = new VoxelBuilder(s, 22, s);
  g.fillCylinderY(c, 0, 4, c, 17, N.stone);
  g.fillCylinderY(c, 1, 4, c, 15, 0x8fb4d8); // ice
  g.fillCylinderY(c, 4, 4, c, 17, N.stoneLight);
  g.fillCylinderY(c, 4, 4, c, 15, 0xa9c8e6);
  g.fillCylinderY(c, 5, 14, c, 3, N.stone);
  g.fillCylinderY(c, 13, 14, c, 7, N.stoneLight);
  g.fillCylinderY(c, 14, 14, c, 6, 0xa9c8e6);
  g.fillCylinderY(c, 15, 19, c, 1.5, N.stoneLight);
  g.fillCylinderY(c, 20, 21, c, 2.2, N.snow);
  for (let a = 0; a < 12; a++) {
    const x = Math.round(c + Math.cos(a) * 16);
    const z = Math.round(c + Math.sin(a) * 16);
    g.set(x, 5, z, N.snow);
  }
  return g;
}
