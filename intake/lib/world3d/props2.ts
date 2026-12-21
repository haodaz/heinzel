// The dollhouse furniture: every piece a little workshop's office needs, built voxel by voxel at 32 voxels per
// world unit (MODEL_SCALE 1). Props face +z (toward the camera); a quarter turn faces them to +x. Wall pieces are
// built thin, with their back at z = 0, to hang on a wall.
import { VoxelBuilder } from "../voxel/VoxelBuilder";
import { C, VPU, mixC, seeded } from "./props";

const u = (n: number) => Math.round(n * VPU);

const RED_CAP = 0xc8362e;
const SPINES = [0x8e3b2f, 0x2f5d7c, 0x4f7a3a, 0xc59b3c, 0x6b3f6f, 0x2c2c3a, 0xb0563a, 0x3d6f6a];

function legs(g: VoxelBuilder, w: number, d: number, top: number, colour: number, inset = 1): void {
  for (const [x, z] of [
    [inset, inset],
    [w - inset - 2, inset],
    [inset, d - inset - 2],
    [w - inset - 2, d - inset - 2],
  ]) {
    g.fillBox(x, 0, z, x + 1, top - 1, z + 1, colour);
  }
}

function paperPile(g: VoxelBuilder, x: number, y: number, z: number, sheets: number): void {
  for (let k = 0; k < sheets; k++) {
    g.fillBox(x + (k % 2), y + k, z, x + 7 + (k % 2), y + k, z + 5, k % 3 === 2 ? C.paperShade : C.paper);
  }
}

function smallGear(g: VoxelBuilder, cx: number, y: number, cz: number, r: number, colour: number): void {
  g.fillCylinderY(cx, y, y, cz, r, colour);
  for (let a = 0; a < 8; a++) {
    g.set(Math.round(cx + Math.cos((a * Math.PI) / 4) * (r + 1)), y, Math.round(cz + Math.sin((a * Math.PI) / 4) * (r + 1)), colour);
  }
  g.clear(cx, y, cz);
}

/** The reception counter: a raised front panel with brass trim, a bell, the sorting trays and a little lamp. */
export function receptionDesk() {
  const w = u(2.4);
  const d = u(0.8);
  const top = u(0.78);
  const g = new VoxelBuilder(w, u(1.3), d);
  g.fillBox(0, 0, d - 4, w - 1, u(0.98), d - 1, C.woodDark); // raised front panel
  for (let x = 4; x < w - 4; x += 12) g.fillBox(x, 4, d - 1, x + 8, u(0.8), d - 1, C.wood); // panels
  g.fillBox(0, u(0.98), d - 5, w - 1, u(0.98) + 1, d - 1, C.brass); // brass top rail
  g.fillBox(0, 0, 0, w - 1, top - 1, d - 5, C.wood); // body
  g.fillBox(0, top, 0, w - 1, top + 1, d - 5, C.woodLight); // work top
  // three sorting trays with letters
  [0x9e4a3c, 0x2f5d7c, 0x4f7a3a].forEach((colour, i) => {
    const x = u(0.25) + i * 12;
    g.fillBox(x, top + 2, 4, x + 9, top + 4, 14, colour);
    g.fillBox(x + 1, top + 3, 5, x + 8, top + 3 + (i % 2), 13, C.paper);
  });
  // the brass bell and a lamp with a green shade
  g.fillCylinderY(u(1.55), top + 2, top + 2, u(0.4), 2.5, C.brassDark);
  g.fillCylinderY(u(1.55), top + 3, top + 5, u(0.4), 2, C.brass);
  g.set(u(1.55), top + 6, u(0.4), C.brassLight);
  const lx = u(2.05);
  g.fillBox(lx - 1, top + 2, 6, lx + 1, top + 2, 8, C.brass);
  g.fillBox(lx, top + 3, 7, lx, top + 11, 7, C.brass);
  g.fillBox(lx - 4, top + 12, 4, lx + 4, top + 13, 10, C.lampGreen, true);
  g.fillBox(lx - 2, top + 11, 6, lx + 2, top + 11, 8, C.bulb, true);
  // a visitors' book and quill
  g.fillBox(u(1.1), top + 2, 6, u(1.35), top + 2, 14, 0x7a2f3d);
  g.fillBox(u(1.12), top + 3, 7, u(1.33), top + 3, 13, C.paper);
  g.fillBox(u(1.3), top + 4, 9, u(1.3), top + 9, 9, 0xf2f2f2);
  return g;
}

/** A tall coat stand with a coat, a scarf and two little red caps. */
export function coatStand() {
  const s = u(0.45);
  const h = u(1.45);
  const c = Math.floor(s / 2);
  const g = new VoxelBuilder(s, h, s);
  g.fillCylinderY(c, 0, 1, c, 5, C.woodDark);
  g.fillBox(c - 1, 2, c - 1, c, h - 2, c, C.wood);
  for (const [dx, dz] of [[-5, 0], [5, 0], [0, -5], [0, 5]]) {
    g.fillBox(c + Math.sign(dx) * 2, h - 6, c + Math.sign(dz) * 2, c + dx, h - 5, c + dz, C.woodDark);
  }
  g.fillBox(c + 2, h - 26, c - 3, c + 6, h - 6, c + 3, 0x4a5a7a); // a coat
  g.fillBox(c - 6, h - 14, c - 2, c - 3, h - 6, c + 1, 0xe8b45a); // a scarf
  for (const [x, z] of [[c - 4, c + 4], [c + 3, c - 5]]) {
    g.fillBox(x - 2, h - 4, z - 2, x + 2, h - 3, z + 2, RED_CAP);
    g.fillBox(x - 1, h - 2, z - 1, x + 1, h - 1, z + 1, RED_CAP);
    g.set(x, h, z, 0xffffff);
  }
  return g;
}

/** A wooden bench with a cushion. */
export function bench() {
  const w = u(1.4);
  const d = u(0.45);
  const top = u(0.42);
  const g = new VoxelBuilder(w, u(0.9), d);
  legs(g, w, d, top, C.woodDark);
  g.fillBox(0, top, 0, w - 1, top + 1, d - 1, C.wood);
  g.fillBox(0, top + 2, 0, w - 1, u(0.88), 2, C.wood); // back rest
  for (let x = 3; x < w - 3; x += 6) g.fillBox(x, top + 4, 2, x + 2, u(0.84), 2, C.woodDark);
  g.fillBox(3, top + 2, 4, w - 4, top + 3, d - 2, 0x9e4a3c);
  return g;
}

/** A free-standing pegboard tool wall: hammers, saws, wrenches and a coil of rope. */
export function toolWall() {
  const w = u(2.2);
  const h = u(1.6);
  const g = new VoxelBuilder(w, h, 8);
  g.fillBox(0, 0, 2, 2, h - 1, 5, C.woodDark);
  g.fillBox(w - 3, 0, 2, w - 1, h - 1, 5, C.woodDark);
  g.fillBox(3, u(0.5), 3, w - 4, h - 3, 4, 0xb48a5c);
  for (let x = 6; x < w - 6; x += 5) for (let y = u(0.5) + 3; y < h - 4; y += 5) g.set(x, y, 5, 0x7a5a3a);
  g.fillBox(0, h - 3, 1, w - 1, h - 1, 6, C.beamDark);
  const tools: [number, number, number][] = [
    [u(0.25), u(1.1), C.iron],
    [u(0.6), u(0.95), C.ironLight],
    [u(1.0), u(1.15), C.iron],
    [u(1.45), u(0.9), C.brass],
    [u(1.85), u(1.1), C.ironLight],
  ];
  for (const [x, y, colour] of tools) {
    g.fillBox(x, y - 8, 6, x + 1, y, 6, C.woodDark); // handle
    g.fillBox(x - 2, y, 6, x + 3, y + 3, 6, colour); // head
  }
  g.fillCylinderY(u(1.2), u(0.6), u(0.6), 6, 4, 0xc9a66b); // rope coil
  // a low shelf with jars of screws
  g.fillBox(3, u(0.5) - 2, 3, w - 4, u(0.5) - 1, 7, C.wood);
  for (let x = 6; x < w - 8; x += 9) g.fillBox(x, u(0.5), 4, x + 4, u(0.5) + 5, 7, 0xbcd6dc);
  return g;
}

/** A wooden crate of parts: gears (variant "gears"), parchment rolls ("scrolls") or glowing crystals ("crystals"). */
export function crate(variant = "gears") {
  const s = u(0.6);
  const h = u(0.45);
  const g = new VoxelBuilder(s, u(0.62), s);
  g.fillBox(0, 0, 0, s - 1, h, s - 1, C.wood);
  for (let y = 2; y < h; y += 5) g.fillBox(0, y, 0, s - 1, y, s - 1, C.woodDark);
  g.fillBox(2, 2, 2, s - 3, h, s - 3, 0); // hollow
  g.clearBox(2, 2, 2, s - 3, h, s - 3);
  g.fillBox(2, 2, 2, s - 3, h - 3, s - 3, C.woodDark);
  const rand = seeded(s + variant.length);
  for (let k = 0; k < 7; k++) {
    const x = 4 + Math.floor(rand() * (s - 10));
    const z = 4 + Math.floor(rand() * (s - 10));
    if (variant === "scrolls") {
      g.fillBox(x, h - 2, z, x + 2, h + 3, z + 2, C.paper);
      g.set(x + 1, h + 4, z + 1, C.red);
    } else if (variant === "crystals") {
      g.fillBox(x, h - 2, z, x + 1, h + 2 + (k % 3), z + 1, [C.crystalPink, C.crystalCyan, C.crystalViolet][k % 3], true);
    } else {
      smallGear(g, x + 2, h - 1 + (k % 2), z + 2, 2, k % 2 ? C.brass : C.ironLight);
    }
  }
  return g;
}

/** A small lab table: a rack of glowing vials, a round flask and a notebook. */
export function labTable() {
  const w = u(1.2);
  const d = u(0.6);
  const top = u(0.78);
  const g = new VoxelBuilder(w, u(1.25), d);
  legs(g, w, d, top, C.iron);
  g.fillBox(0, top, 0, w - 1, top + 1, d - 1, 0xe6e2d8);
  g.fillBox(2, u(0.25), 2, w - 3, u(0.25) + 1, d - 3, C.wood);
  const vials = [C.crystalGreen, C.crystalPink, C.crystalCyan, C.crystalViolet, 0xffd27a];
  g.fillBox(4, top + 2, 4, u(0.55), top + 3, 9, C.woodDark); // rack
  vials.forEach((colour, i) => {
    const x = 5 + i * 3;
    g.fillBox(x, top + 4, 6, x + 1, top + 8 + (i % 2) * 2, 7, colour, true);
  });
  const fx = u(0.8);
  const fz = u(0.32);
  g.fillCylinderY(fx, top + 2, top + 6, fz, 3.5, 0xa8e8ff, true);
  g.fillBox(fx, top + 7, fz, fx, top + 10, fz, 0xd8eef8);
  g.fillBox(u(0.92), top + 2, u(0.08), u(1.12), top + 2, u(0.3), 0x2f5d7c);
  g.fillBox(u(0.94), top + 3, u(0.1), u(1.1), top + 3, u(0.28), C.paper);
  return g;
}

/** A checklist board on an easel: green ticks and one row still open. */
export function checklistBoard() {
  const w = u(0.8);
  const h = u(1.35);
  const g = new VoxelBuilder(w, h, 10);
  g.fillBox(3, 0, 6, 4, h - 6, 7, C.woodDark);
  g.fillBox(w - 5, 0, 6, w - 4, h - 6, 7, C.woodDark);
  g.fillBox(Math.floor(w / 2), 0, 0, Math.floor(w / 2) + 1, h - 8, 1, C.woodDark);
  const y0 = u(0.55);
  g.fillBox(0, y0, 4, w - 1, h - 1, 5, C.woodDark);
  g.fillBox(2, y0 + 2, 5, w - 3, h - 3, 5, C.paper);
  for (let row = 0; row < 6; row++) {
    const y = h - 7 - row * 4;
    const done = row !== 4;
    g.fillBox(4, y, 6, 6, y + 2, 6, done ? C.green : C.red);
    g.fillBox(9, y + 1, 6, w - 6, y + 1, 6, C.paperShade);
  }
  g.fillBox(Math.floor(w / 2) - 3, h - 2, 6, Math.floor(w / 2) + 3, h - 1, 6, C.brass);
  return g;
}

/** A star globe: a dark sphere with glowing constellations in a brass ring on a stand. */
export function starGlobe() {
  const s = u(0.6);
  const c = Math.floor(s / 2);
  const g = new VoxelBuilder(s, u(1.2), s);
  g.fillCylinderY(c, 0, 1, c, 6, C.woodDark);
  g.fillBox(c - 1, 2, c - 1, c, u(0.55), c, C.brass);
  const cy = u(0.85);
  const r = 8;
  const rand = seeded(9);
  for (let y = cy - r; y <= cy + r; y++) {
    for (let z = c - r; z <= c + r; z++) {
      for (let x = c - r; x <= c + r; x++) {
        const dist = Math.hypot(x - c, y - cy, z - c);
        if (dist > r) continue;
        const star = dist > r - 1.5 && rand() < 0.08;
        g.set(x, y, z, star ? C.star : C.navy, star);
      }
    }
  }
  for (let a = 0; a < 48; a++) {
    const t = (a / 48) * Math.PI * 2;
    g.set(Math.round(c + Math.cos(t) * (r + 2)), Math.round(cy + Math.sin(t) * (r + 2)), c, C.brass);
  }
  return g;
}

/** The analyst's desk: unrolled maps and scrolls, an inkwell, a quill and a candle. */
export function scrollDesk() {
  const w = u(1.6);
  const d = u(0.8);
  const top = u(0.74);
  const g = new VoxelBuilder(w, u(1.2), d);
  legs(g, w, d, top, C.woodDark);
  g.fillBox(0, top, 0, w - 1, top + 1, d - 1, C.wood);
  g.fillBox(2, u(0.2), 2, w - 3, u(0.2) + 1, d - 3, C.woodDark);
  g.fillBox(u(0.2), top + 2, u(0.2), u(0.9), top + 2, u(0.6), 0xf0e2c0); // an open map
  for (let x = u(0.25); x < u(0.85); x += 3) g.set(x, top + 2, u(0.3) + (x % 7), C.red);
  g.fillBox(u(0.18), top + 2, u(0.2), u(0.2), top + 4, u(0.6), C.paperShade);
  g.fillBox(u(0.9), top + 2, u(0.2), u(0.92), top + 4, u(0.6), C.paperShade);
  for (let k = 0; k < 4; k++) g.fillBox(u(1.05) + k * 4, top + 2 + (k % 2) * 3, 4, u(1.05) + k * 4 + 2, top + 4 + (k % 2) * 3, u(0.4), C.paper);
  g.fillBox(u(1.35), top + 2, u(0.55), u(1.38), top + 4, u(0.58), 0x1c1c28); // inkwell
  g.fillBox(u(1.37), top + 5, u(0.56), u(1.37), top + 11, u(0.56), 0xf2f2f2); // quill
  g.fillBox(u(1.5), top + 2, u(0.15), u(1.52), top + 6, u(0.17), C.candle);
  g.set(u(1.51), top + 7, u(0.16), C.flame, true);
  return g;
}

/** A little iron printing press with a big wheel and a fresh sheet. */
export function printingPress() {
  const w = u(1.2);
  const d = u(0.8);
  const g = new VoxelBuilder(w, u(1.4), d);
  g.fillBox(2, 0, 2, w - 3, u(0.6), d - 3, 0x3b3a40);
  g.fillBox(0, u(0.6), 0, w - 1, u(0.62), d - 1, 0x2c2b30);
  g.fillBox(4, u(0.63), 4, w - 5, u(1.15), 7, 0x3b3a40); // frame back
  g.fillBox(4, u(1.1), 4, w - 5, u(1.2), d - 5, 0x3b3a40); // head
  g.fillBox(Math.floor(w / 2) - 1, u(0.8), Math.floor(d / 2), Math.floor(w / 2), u(1.1), Math.floor(d / 2) + 1, C.brass);
  g.fillBox(8, u(0.63), 10, w - 9, u(0.65), d - 6, C.paper);
  const cy = u(0.85);
  for (let a = 0; a < 40; a++) {
    const t = (a / 40) * Math.PI * 2;
    g.set(w - 1, Math.round(cy + Math.sin(t) * 9), Math.round(d / 2 + Math.cos(t) * 9), C.brass);
  }
  for (let k = -9; k <= 9; k++) g.set(w - 1, cy + k, Math.floor(d / 2), C.brassDark);
  return g;
}

/** Stacks of tied newspapers. */
export function newspaperStack() {
  const w = u(0.55);
  const d = u(0.4);
  const g = new VoxelBuilder(w, u(0.7), d);
  const heights = [u(0.4), u(0.62), u(0.28)];
  heights.forEach((h, i) => {
    const x0 = i === 2 ? 1 : 0;
    const z0 = i * 4;
    const x1 = Math.min(w - 1, x0 + u(0.3));
    for (let y = 0; y < h; y++) g.fillBox(x0 + i * 4, y, z0, x1 + i * 4, y, Math.min(d - 1, z0 + u(0.24)), y % 3 === 0 ? C.paperShade : C.paper);
    g.fillBox(x0 + i * 4 + 6, 0, z0, x0 + i * 4 + 6, h, z0, 0x8a5a3c);
  });
  return g;
}

/** The long meeting table: a runner, a teapot, cups, papers and a candle in the middle. */
export function meetingTable() {
  const w = u(3);
  const d = u(1.3);
  const top = u(0.74);
  const g = new VoxelBuilder(w, u(1.1), d);
  for (const x of [u(0.3), w - u(0.3) - 3]) g.fillBox(x, 0, u(0.35), x + 3, top - 1, d - u(0.35), C.woodDark);
  g.fillBox(u(0.3), u(0.12), Math.floor(d / 2) - 1, w - u(0.3), u(0.12) + 1, Math.floor(d / 2), C.woodDark);
  g.fillBox(0, top, 0, w - 1, top + 2, d - 1, C.woodLight);
  g.fillBox(0, top, 0, w - 1, top, d - 1, C.wood);
  g.fillBox(u(0.2), top + 3, Math.floor(d / 2) - 6, w - u(0.2), top + 3, Math.floor(d / 2) + 6, 0x9e4a3c); // runner
  for (let x = u(0.2); x < w - u(0.2); x += 6) g.set(x, top + 3, Math.floor(d / 2), C.rugGold);
  const cx = Math.floor(w / 2);
  const cz = Math.floor(d / 2);
  g.fillBox(cx - 1, top + 4, cz - 1, cx + 1, top + 9, cz + 1, C.candle);
  g.set(cx, top + 10, cz, C.flame, true);
  [u(0.5), u(1.2), u(1.8), u(2.5)].forEach((x, i) => {
    const z = i % 2 ? d - u(0.25) : u(0.25);
    paperPile(g, x - 4, top + 3, z - 3, 2);
    g.fillCylinderY(x + 6, top + 3, top + 6, z, 2, [0xd96c6c, 0xf2e2c4, 0x7fb07a, 0x6f9fd0][i]);
  });
  return g;
}

/** A little wooden chair with a cushion; its back is at the far side (−z). */
export function chair(variant = "red") {
  const s = u(0.45);
  const seat = u(0.42);
  const g = new VoxelBuilder(s, u(0.9), s);
  const cushion = variant === "blue" ? 0x4a6fa5 : variant === "green" ? 0x5f8a4a : 0x9e4a3c;
  legs(g, s, s, seat, C.woodDark);
  g.fillBox(0, seat, 0, s - 1, seat + 1, s - 1, C.wood);
  g.fillBox(2, seat + 2, 3, s - 3, seat + 3, s - 3, cushion);
  g.fillBox(0, seat + 2, 0, s - 1, u(0.88), 1, C.wood);
  for (let x = 3; x < s - 3; x += 4) g.fillBox(x, seat + 4, 0, x + 1, u(0.82), 1, C.woodDark);
  return g;
}

/** A low partition shelf dividing zones: cubbies of books, pots and a trailing plant on top. */
export function partitionShelf() {
  const w = u(2);
  const d = u(0.35);
  const h = u(0.9);
  const g = new VoxelBuilder(w, u(1.3), d);
  g.fillBox(0, 0, 0, w - 1, h - 1, d - 1, C.woodDark);
  const rand = seeded(w);
  for (let cell = 0; cell < 4; cell++) {
    const x0 = 2 + cell * Math.floor((w - 4) / 4);
    const x1 = x0 + Math.floor((w - 4) / 4) - 2;
    for (const y0 of [2, Math.floor(h / 2) + 1]) {
      const y1 = y0 + Math.floor(h / 2) - 4;
      g.clearBox(x0, y0, 0, x1, y1, d - 1);
      g.fillBox(x0, y0, 0, x1, y1, 1, C.wood);
      let x = x0 + 1;
      while (x < x1 - 2) {
        const width = 2 + Math.floor(rand() * 2);
        const top = y0 + Math.floor((y1 - y0) * (0.6 + rand() * 0.35));
        g.fillBox(x, y0, 2, x + width - 1, top, d - 2, SPINES[Math.floor(rand() * SPINES.length)]);
        x += width;
      }
    }
  }
  g.fillBox(0, h, 0, w - 1, h + 1, d - 1, C.wood);
  // pots on top with a trailing plant
  for (const x of [u(0.3), u(1.1), u(1.7)]) {
    g.fillCylinderY(x, h + 2, h + 6, Math.floor(d / 2), 3.5, C.pot);
    for (let k = 0; k < 10; k++) g.set(x - 3 + (k % 7), h + 7 + (k % 4), Math.floor(d / 2) - 2 + (k % 5), k % 2 ? C.leaf : C.leafLight);
  }
  for (let k = 0; k < 8; k++) g.set(u(1.1) + 3, h - k, d - 1, C.leaf);
  return g;
}

/** A plump sofa with cushions and a knitted throw. */
export function sofa() {
  const w = u(1.8);
  const d = u(0.8);
  const g = new VoxelBuilder(w, u(0.85), d);
  const fabric = 0x4a6a5a;
  const light = 0x5f8a74;
  g.fillBox(0, 3, 0, w - 1, u(0.36), d - 1, mixC(fabric, 0x000000, 0.2));
  for (const x of [2, w - 4]) for (const z of [2, d - 4]) g.fillBox(x, 0, z, x + 1, 2, z + 1, C.woodDark);
  g.fillBox(0, 3, 0, w - 1, u(0.82), u(0.2), fabric);
  g.fillBox(0, 3, 0, u(0.14), u(0.56), d - 1, fabric);
  g.fillBox(w - u(0.14), 3, 0, w - 1, u(0.56), d - 1, fabric);
  for (let k = 0; k < 3; k++) {
    const x0 = u(0.15) + k * Math.floor((w - u(0.3)) / 3);
    g.fillBox(x0 + 1, u(0.36), u(0.2), x0 + Math.floor((w - u(0.3)) / 3) - 1, u(0.44), d - 2, light);
  }
  g.fillBox(u(0.25), u(0.45), u(0.2), u(0.5), u(0.7), u(0.28), 0xe8b45a);
  g.fillBox(w - u(0.5), u(0.45), u(0.2), w - u(0.25), u(0.68), u(0.28), 0xd96c6c);
  g.fillBox(u(1), u(0.3), u(0.2), u(1.35), u(0.62), d - 1, 0xc98bd0); // throw
  return g;
}

/** A round coffee table with teacups and a book. */
export function coffeeTable() {
  const s = u(0.8);
  const c = Math.floor(s / 2);
  const top = u(0.38);
  const g = new VoxelBuilder(s, u(0.6), s);
  g.fillCylinderY(c, 0, top - 1, c, 2, C.woodDark);
  g.fillCylinderY(c, 0, 0, c, 6, C.woodDark);
  g.fillCylinderY(c, top, top + 1, c, c - 1, C.wood);
  g.fillCylinderY(c - 5, top + 2, top + 4, c - 3, 2, 0xf2e2c4);
  g.fillCylinderY(c + 4, top + 2, top + 4, c + 2, 2, 0xd96c6c);
  g.fillBox(c - 4, top + 2, c + 3, c + 3, top + 3, c + 8, 0x2f5d7c);
  return g;
}

/** An elf-sized ladder, leaning (an A-frame). */
export function ladder() {
  const w = u(0.45);
  const h = u(1.6);
  const d = u(0.4);
  const g = new VoxelBuilder(w, h, d);
  for (let y = 0; y < h; y++) {
    const z = Math.round((y / h) * (d / 2 - 2));
    for (const x of [0, 1, w - 2, w - 1]) {
      g.set(x, y, z, C.wood);
      g.set(x, y, d - 1 - z, C.woodDark);
    }
    if (y % 8 === 4) g.fillBox(2, y, z, w - 3, y, z, C.woodLight);
  }
  return g;
}

/** A tiny wheelbarrow full of parchment rolls. */
export function wheelbarrow() {
  const w = u(0.9);
  const d = u(0.5);
  const g = new VoxelBuilder(w, u(0.6), d);
  const c = Math.floor(d / 2);
  for (let a = 0; a < 28; a++) {
    const t = (a / 28) * Math.PI * 2;
    g.set(w - 5 + Math.round(Math.cos(t) * 4), 4 + Math.round(Math.sin(t) * 4), c, C.woodDark);
  }
  g.fillBox(4, 7, 2, w - 8, u(0.32), d - 3, C.wood);
  g.clearBox(6, 9, 4, w - 10, u(0.32), d - 5);
  g.fillBox(0, u(0.2), 3, 6, u(0.22), 4, C.woodDark);
  g.fillBox(0, u(0.2), d - 5, 6, u(0.22), d - 4, C.woodDark);
  g.fillBox(8, 0, 4, 9, 7, 5, C.woodDark);
  g.fillBox(8, 0, d - 6, 9, 7, d - 5, C.woodDark);
  for (let k = 0; k < 6; k++) {
    g.fillBox(8 + k * 3, u(0.28), 5 + (k % 3) * 3, 9 + k * 3, u(0.28) + 2, 6 + (k % 3) * 3 + 4, C.paper);
    g.set(8 + k * 3, u(0.28) + 3, 8 + (k % 3) * 3, C.red);
  }
  return g;
}

/** Bunches of dried herbs hanging from a rod (wall piece). */
export function hangingHerbs() {
  const w = u(0.9);
  const h = u(0.6);
  const g = new VoxelBuilder(w, h, 4);
  g.fillBox(0, h - 2, 1, w - 1, h - 1, 2, C.woodDark);
  const colours = [0x7a9a4a, 0x9a8a4a, 0x6a8a5a, 0xa0703a, 0x8aa05a];
  for (let k = 0; k < 5; k++) {
    const x = 3 + k * Math.floor((w - 6) / 5);
    g.fillBox(x + 1, h - 6, 2, x + 1, h - 3, 2, C.paperShade);
    for (let y = 0; y < 10; y++) {
      const half = Math.max(1, 3 - Math.floor(y / 4));
      g.fillBox(x + 1 - half, h - 7 - y, 1, x + 1 + half, h - 7 - y, 3, colours[k]);
    }
  }
  return g;
}

/** A cuckoo clock showing the middle of the night, with a little moon on its dial (wall piece). */
export function cuckooClock() {
  const w = u(0.5);
  const h = u(0.8);
  const g = new VoxelBuilder(w, h, 6);
  const c = Math.floor(w / 2);
  for (let y = u(0.3); y < h - 2; y++) {
    const roof = y > h - 9 ? (y - (h - 9)) * 1.2 : 0;
    g.fillBox(Math.round(roof), y, 0, Math.round(w - 1 - roof), y, 3, C.woodDark);
  }
  for (let y = h - 9; y < h; y++) {
    const inset = Math.round((y - (h - 9)) * 1.4);
    g.fillBox(inset, y, 0, w - 1 - inset, y, 5, C.beam);
  }
  const cy = u(0.48);
  for (let y = cy - 5; y <= cy + 5; y++) {
    for (let x = c - 5; x <= c + 5; x++) if (Math.hypot(x - c, y - cy) <= 5) g.set(x, y, 4, C.paper);
  }
  g.fillBox(c, cy, 5, c, cy + 4, 5, C.ink); // both hands up: midnight
  g.fillBox(c - 1, cy, 5, c, cy + 3, 5, C.ink);
  g.fillBox(c - 2, cy - 4, 5, c - 1, cy - 3, 5, C.moon, true);
  g.fillBox(c - 2, h - 12, 4, c + 1, h - 10, 5, 0x1c1c28); // the closed cuckoo door
  g.fillBox(c - 1, 0, 2, c - 1, u(0.3), 2, C.brassDark); // chains and pine-cone weights
  g.fillBox(c + 2, 4, 2, c + 2, u(0.3), 2, C.brassDark);
  g.fillBox(c - 2, 0, 1, c, 4, 3, C.brass);
  g.fillBox(c + 1, 4, 1, c + 3, 8, 3, C.brass);
  return g;
}

/** A row of brass hooks with little red caps (wall piece). */
export function capHooks() {
  const w = u(1);
  const g = new VoxelBuilder(w, u(0.35), 7);
  g.fillBox(0, u(0.22), 0, w - 1, u(0.26), 1, C.woodDark);
  for (let k = 0; k < 4; k++) {
    const x = 4 + k * Math.floor((w - 8) / 4);
    g.fillBox(x + 2, u(0.2), 2, x + 2, u(0.24), 3, C.brass);
    for (let y = 0; y < 7; y++) {
      const half = Math.max(0, 3 - Math.floor(y / 2));
      g.fillBox(x + 2 - half, u(0.04) + y, 3, x + 2 + half, u(0.04) + y, 5, RED_CAP);
    }
    g.fillBox(x + 1, u(0.04) - 1, 3, x + 3, u(0.04), 5, 0xf2f2f2);
  }
  return g;
}

/** A framed picture (wall piece): "moon" over rooftops, a "portrait" of the Heinzel, or a "map". */
export function pictureFrame(variant = "moon") {
  const w = u(0.7);
  const h = u(0.5);
  const g = new VoxelBuilder(w, h, 3);
  g.fillBox(0, 0, 0, w - 1, h - 1, 1, C.brassDark);
  const rand = seeded(variant.length * 7);
  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      let colour: number;
      if (variant === "map") colour = (x * 3 + y * 5) % 11 < 6 ? 0xd9c8a0 : 0x8fb4a8;
      else if (variant === "portrait") colour = Math.hypot(x - w / 2, y - h / 2 + 2) < 5 ? 0xe8b4a0 : y > h - 6 ? RED_CAP : 0x3d5288;
      else colour = y < 5 + ((x * 7) % 3) ? 0x1f2848 : Math.hypot(x - w * 0.7, y - h * 0.65) < 3 ? C.moon : rand() < 0.03 ? C.star : C.night;
      g.set(x, y, 2, colour);
    }
  }
  return g;
}

/** A small wall shelf with jars, a candle and two books (wall piece). */
export function wallShelf() {
  const w = u(1.1);
  const g = new VoxelBuilder(w, u(0.45), 10);
  g.fillBox(0, 0, 0, w - 1, 1, 9, C.wood);
  g.fillBox(2, -0, 0, 3, 4, 1, C.woodDark);
  g.fillBox(w - 4, 0, 0, w - 3, 4, 1, C.woodDark);
  [0xbcd6dc, 0xe8b45a, 0x9fe0bf].forEach((colour, i) => {
    const x = 4 + i * 7;
    g.fillBox(x, 2, 3, x + 4, 8, 7, colour);
    g.fillBox(x, 9, 3, x + 4, 9, 7, C.woodDark);
  });
  g.fillBox(u(0.8), 2, 2, u(0.82), u(0.36), 8, 0x2f5d7c);
  g.fillBox(u(0.85), 2, 2, u(0.87), u(0.32), 8, 0x8e3b2f);
  g.fillBox(w - 6, 2, 4, w - 5, 8, 5, C.candle);
  g.set(w - 6, 9, 4, C.flame, true);
  return g;
}

/** A little pile of brass gears and a spring on the floor. */
export function gearPile() {
  const s = u(0.5);
  const g = new VoxelBuilder(s, u(0.2), s);
  smallGear(g, 6, 0, 6, 4, C.brass);
  smallGear(g, s - 7, 1, 7, 3, C.ironLight);
  smallGear(g, 8, 2, s - 7, 3, C.brassLight);
  smallGear(g, s - 6, 0, s - 6, 2, C.brassDark);
  return g;
}

/** The reception bell on a little turned-wood stand, with a red tassel: “找好大壮”. */
export function bellStand() {
  const s = u(0.4);
  const c = Math.floor(s / 2);
  const g = new VoxelBuilder(s, u(1.15), s);
  g.fillCylinderY(c, 0, 1, c, 6, C.woodDark);
  g.fillBox(c - 1, 2, c - 1, c, u(0.82), c, C.wood);
  g.fillCylinderY(c, u(0.8), u(0.84), c, 5, C.woodDark);
  // the bell: a brass dome with a button on top
  for (let y = 0; y < 8; y++) {
    g.fillCylinderY(c, u(0.85) + y, u(0.85) + y, c, 5 - y * 0.55, y === 0 ? C.brassDark : C.brass);
  }
  g.fillBox(c - 1, u(0.85) + 8, c - 1, c, u(0.85) + 10, c, C.brassLight);
  g.fillBox(c + 4, u(0.55), c, c + 4, u(0.8), c, C.red);
  return g;
}

/** The frame of the project board (看板墙): a wooden frame with a header plank, `w` × `h` units; its back is at z = 0. */
export function kanbanFrame(w: number, h: number) {
  const W = u(w) + 6;
  const H = u(h) + 6;
  const g = new VoxelBuilder(W, H + 4, 4);
  g.fillBox(0, 0, 0, W - 1, H - 1, 0, C.woodDark); // backing
  g.fillBox(0, 0, 1, 2, H - 1, 3, C.wood);
  g.fillBox(W - 3, 0, 1, W - 1, H - 1, 3, C.wood);
  g.fillBox(0, 0, 1, W - 1, 2, 3, C.wood);
  g.fillBox(0, H - 3, 1, W - 1, H - 1, 3, C.wood);
  g.fillBox(4, H, 1, W - 5, H + 3, 2, C.beamDark); // header plank above the frame
  for (const x of [3, W - 4]) g.fillBox(x, H - 2, 3, x, H - 2, 3, C.brass); // brass nails
  return g;
}

/** A hanging wooden signboard on two chains, for a zone's name (the label is drawn over it). */
export function signBoard() {
  const w = u(1.3);
  const h = u(0.75);
  const g = new VoxelBuilder(w, h, 4);
  const bh = u(0.36);
  g.fillBox(0, 0, 0, w - 1, bh, 2, C.woodDark);
  g.fillBox(2, 2, 3, w - 3, bh - 2, 3, C.wood);
  for (let x = 2; x < w - 2; x += 8) g.fillBox(x, 2, 3, x, bh - 2, 3, C.woodDark);
  for (const x of [5, w - 6]) for (let y = bh + 1; y < h; y += 2) g.set(x, y, 1, C.iron);
  return g;
}

/** A hanging lantern on a chain, for the ceiling beams (16 voxels per unit: place at scale 2). */
export function hangingLantern(chain = 10) {
  const g = new VoxelBuilder(7, chain + 11, 7);
  g.fillBox(3, 11, 3, 3, chain + 10, 3, C.iron);
  g.fillBox(1, 9, 1, 5, 10, 5, C.brassDark);
  g.fillBox(1, 2, 1, 5, 8, 5, 0xffd890, true);
  for (const [x, z] of [[1, 1], [5, 1], [1, 5], [5, 5]]) g.fillBox(x, 2, z, x, 8, z, C.brassDark);
  g.fillBox(1, 0, 1, 5, 1, 5, C.brassDark);
  return g;
}

/** A ceiling beam stub sticking out of the wall, `length` units long (16 voxels per unit: scale 2). */
export function beamStub(length: number) {
  const L = Math.round(length * 16);
  const g = new VoxelBuilder(4, 4, L);
  g.fillBox(0, 0, 0, 3, 3, L - 1, C.beam);
  g.fillBox(0, 0, L - 2, 3, 3, L - 1, C.beamDark);
  return g;
}
