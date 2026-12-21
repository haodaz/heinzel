// Every model in the workshop is built in code, voxel by voxel (Life RPG's "art is code" rule).
// 16 voxels per world unit; the engine scales meshes by MODEL_SCALE so 1 voxel = 1/16 unit.
// Props face +z (toward the camera); the engine turns left-wall props by a quarter turn.
import { VoxelBuilder } from "../voxel/VoxelBuilder";

export const VPU = 16;
export const MODEL_SCALE = 32 / VPU; // the mesher emits 1/32 units per voxel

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
  if ((along * 13 + y * 7) % 23 === 0) return C.plasterShade;
  if ((along * 3 + y * 17) % 37 === 0) return C.plasterLight;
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

/**
 * The main room: honey plank floor, the back wall (−z) with the round moon window, and the left wall (−x) with
 * the front door and the brass mail slot. Width, depth and height in world units.
 */
export function workshopShell(W: number, D: number, H: number, doorZ: number, windowX: number) {
  const w = u(W);
  const d = u(D);
  const h = u(H);
  const g = new VoxelBuilder(w, h, d);
  planks(g, w, d);
  for (let y = 1; y < h; y++) {
    for (let x = 0; x < w; x++) for (let z = 0; z < 2; z++) g.set(x, y, z, wallColour(x, y, h));
    for (let z = 0; z < d; z++) for (let x = 0; x < 2; x++) g.set(x, y, z, wallColour(z, y, h));
  }
  for (let post = u(2.5); post < w - u(1); post += u(5)) brace(post, h, (a, y, c) => g.set(a, y, 1, c));
  for (let post = 0; post < d - u(1); post += u(5)) brace(post, h, (a, y, c) => g.set(1, y, a, c));

  // the front door on the left wall, a brass knob, and the frame standing out a voxel
  const dz = u(doorZ);
  const half = u(0.6);
  for (let y = 1; y < u(2.35); y++) {
    for (let z = dz - half - 2; z < dz + half + 2; z++) {
      const frame = z < dz - half || z >= dz + half || y >= u(2.35) - 2;
      if (frame) {
        g.set(0, y, z, C.beamDark);
        g.set(1, y, z, C.beamDark);
        g.set(2, y, z, C.beamDark);
      } else {
        const colour = (z - dz) % 5 === 0 ? C.woodDark : C.wood;
        g.set(0, y, z, colour);
        g.set(1, y, z, colour);
      }
    }
  }
  for (const y of [u(0.6), u(1.7)]) for (let z = dz - half; z < dz + half; z++) g.set(1, y, z, C.woodDark);
  g.set(2, u(1.05), dz - half + 3, C.brass);
  g.set(2, u(1.05) + 1, dz - half + 3, C.brassLight);

  // the brass mail slot beside the door (world z = 1 → local doorZ-1.6)
  const sz = u(doorZ - 1.6);
  for (let y = u(1.15); y < u(1.4); y++) {
    for (let z = sz - u(0.25); z < sz + u(0.25); z++) {
      const slot = y === u(1.27) && Math.abs(z - sz) < u(0.18);
      g.set(2, y, z, slot ? C.ink : C.brass);
    }
  }
  for (let z = sz - u(0.25); z < sz + u(0.25); z++) g.set(2, u(1.4) - 1, z, C.brassLight);

  // the round window on the back wall: night sky, rooftops, the moon and a few stars, timber mullions
  const cx = u(windowX);
  const cy = u(2.2);
  const r = u(0.72);
  const sky = seeded(7);
  for (let y = cy - r - 2; y <= cy + r + 2; y++) {
    for (let x = cx - r - 2; x <= cx + r + 2; x++) {
      const dist = Math.hypot(x - cx, y - cy);
      if (dist > r + 2) continue;
      if (dist > r - 1) {
        for (let z = 0; z < 3; z++) g.set(x, y, z, C.beamDark);
        continue;
      }
      const mullion = Math.abs(x - cx) < 1 || Math.abs(y - cy) < 1;
      const roofLine = cy - r + 5 + Math.abs(((x - cx + 40) % 9) - 4);
      let colour = y > cy ? C.nightLight : C.night;
      let glow = false;
      if (y < roofLine) colour = C.roofs;
      if (y < roofLine && (x * 7 + y * 3) % 17 === 0) {
        colour = C.bulb;
        glow = true;
      }
      if (Math.hypot(x - (cx + 5), y - (cy + 5)) < 3.2) {
        colour = C.moon;
        glow = true;
      } else if (y > cy + 1 && sky() < 0.05) {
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
  g.fillBox(cx - u(0.6), cy - r - 2, 2, cx + u(0.6), cy - r - 1, 5, C.woodDark); // sill

  stringLights(w, h, (a, y, c, glow) => g.set(a, y, 3, c, glow));
  stringLights(d, h, (a, y, c, glow) => g.set(3, y, a, c, glow));
  return g;
}

/** The little bedroom: a back wall painted as a starry night sky, a plank floor and a round rug. */
export function bedroomShell(W: number, D: number, H: number) {
  const w = u(W);
  const d = u(D);
  const h = u(H);
  const g = new VoxelBuilder(w, h, d);
  planks(g, w, d);
  const stars = seeded(11);
  for (let y = 1; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let colour: number;
      let glow = false;
      if (y > h - 4) colour = C.beam;
      else if (y < u(0.9)) colour = x % 10 === 0 ? C.woodDark : C.wood;
      else if (y < u(1)) colour = C.beamDark;
      else if (y < u(1.5)) colour = C.plaster;
      else {
        colour = y > u(2.6) ? C.navy : C.navyLight;
        if (stars() < 0.045) {
          colour = C.star;
          glow = true;
        }
        if (Math.hypot(x - u(W * 0.7), y - u(2.9)) < 5 && Math.hypot(x - u(W * 0.7) - 2, y - u(2.9) - 1) > 4) {
          colour = C.moon;
          glow = true;
        }
      }
      g.set(x, y, 0, colour, glow);
      g.set(x, y, 1, colour, glow);
    }
  }
  const rcx = u(W * 0.45);
  const rcz = u(D * 0.72);
  for (let z = 0; z < d; z++) {
    for (let x = 0; x < w; x++) {
      const dist = Math.hypot(x - rcx, (z - rcz) * 1.3);
      if (dist < u(0.9)) g.set(x, 1, z, dist > u(0.8) ? C.rugGold : mixC(C.notePink, C.paper, (dist % 6) / 8));
    }
  }
  return g;
}

/** The thick base the rooms stand on, so the workshop reads as a diorama. */
export function plinth(w: number, d: number, h: number) {
  const W = u(w);
  const D = u(d);
  const H = u(h);
  const g = new VoxelBuilder(W, H, D);
  for (let y = 0; y < H; y++) {
    for (let z = 0; z < D; z++) {
      for (let x = 0; x < W; x++) {
        const edge = x === 0 || z === 0 || x === W - 1 || z === D - 1;
        if (!edge && y < H - 1) continue;
        let colour = y % 6 === 0 ? C.beam : C.wood;
        if (y >= H - 2) colour = C.beamDark;
        else if (y < H * 0.45) colour = ((x + z) >> 2) % 2 ? 0xc9c0b3 : 0xe0d9cf;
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
