// The entrance at the front of the workshop (the low cut-away front wall, the doorway with the brass mail slot, the
// roofed porch with its posts, lanterns and doormat) and the parts of the small animated creatures (the owl's head,
// the fox on its feet). 32 voxels per world unit; props face +z (toward the camera and the street).
import { VoxelBuilder } from "../voxel/VoxelBuilder";
import { C, VPU, mixC } from "./props";

const u = (n: number) => Math.max(1, Math.round(n * VPU));
const ROOF = 0x8e3b2f;

/** A low wainscot wall, `L` long and `H` tall, with a capping rail: the front wall stays low so it hides nothing. */
export function lowWall(L: number, H: number) {
  const w = u(L);
  const h = u(H);
  const g = new VoxelBuilder(w, h + 2, 5);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      const colour = x % 12 === 0 ? C.woodDark : y < 3 ? C.beamDark : C.wood;
      for (let z = 0; z < 4; z++) g.set(x, y, z, colour);
    }
    for (let z = 0; z < 5; z++) g.set(x, h, z, C.beam);
    g.set(x, h + 1, 2, C.beamDark);
  }
  return g;
}

/** The doorway's parts in world units: the posts, the door opening, the wall panel with the slot, the height. */
export interface EntranceSpec {
  post: number;
  door: number;
  panel: number;
  height: number;
}

/**
 * The front doorway: timber posts and a lintel around the open door, and a plastered panel to its right with the
 * brass mail slot at `slotY` high. Centred like every prop; the opening is `door` wide starting `post` from the left.
 */
export function frontEntrance(spec: EntranceSpec, slotY: number) {
  const post = u(spec.post);
  const door = u(spec.door);
  const panel = u(spec.panel);
  const w = post * 2 + door + panel;
  const h = u(spec.height);
  const g = new VoxelBuilder(w, h + 4, 6);
  // posts and lintel
  for (const x0 of [0, post + door]) g.fillBox(x0, 0, 0, x0 + post - 1, h - 1, 5, C.beamDark);
  g.fillBox(0, h - u(0.22), 0, post * 2 + door - 1, h + 3, 5, C.beam);
  g.fillBox(0, h + 2, 0, w - 1, h + 3, 5, C.beamDark);
  // the wall panel right of the door: plaster above a wooden wainscot, timber edge
  const px = post * 2 + door;
  for (let x = px; x < w; x++) {
    for (let y = 0; y < h + 2; y++) {
      const edge = x >= w - 3;
      const colour = edge ? C.beamDark : y < u(0.55) ? (x % 10 === 0 ? C.woodDark : C.wood) : C.plaster;
      for (let z = 0; z < 4; z++) g.set(x, y, z, colour);
    }
  }
  // the brass mail slot on the panel, facing the street
  const sx = px + Math.round((panel - 3) / 2);
  const sy = u(slotY);
  for (let y = sy - 4; y <= sy + 4; y++) {
    for (let x = sx - 8; x <= sx + 8; x++) {
      const slot = Math.abs(y - sy) < 1 && Math.abs(x - sx) < 6;
      g.set(x, y, 4, slot ? C.ink : C.brass);
      g.set(x, y, 5, slot ? C.ink : y === sy + 4 ? C.brassLight : C.brass);
    }
  }
  // a little brass plate under it: an envelope
  g.fillBox(sx - 3, sy - 9, 5, sx + 3, sy - 6, 5, C.paper);
  g.fillBox(sx - 3, sy - 6, 5, sx + 3, sy - 6, 5, C.brassDark);
  // the stone threshold
  g.fillBox(post, 0, 0, post + door - 1, 0, 5, 0x7a7468);
  return g;
}

/** The door leaf swung open into the hall (placed turned a quarter, along the inside of the left post). */
export function doorLeaf(width: number, height: number) {
  const w = u(width);
  const h = u(height);
  const g = new VoxelBuilder(w, h, 3);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      const colour = x % 8 === 0 ? C.woodDark : C.wood;
      g.set(x, y, 0, colour);
      g.set(x, y, 1, colour);
    }
  }
  for (const y of [u(0.5), u(1.75)]) g.fillBox(0, y, 2, w - 1, y + 1, 2, C.iron);
  g.fillBox(w - 7, u(1.05), 2, w - 5, u(1.05) + 2, 2, C.brass);
  return g;
}

/**
 * The porch roof over the step (玄关): two turned posts at the street end, a beam between them, a short pitched roof
 * sloping toward the street with snow on it, and a brass lantern on each post. `W` wide, `D` deep (world units);
 * the back edge (z = 0) meets the front wall.
 */
export function porchRoof(W: number, D: number, H = 2.2) {
  const w = u(W);
  const d = u(D);
  const postTop = u(H);
  const g = new VoxelBuilder(w, u(H + 0.55), d);
  const postZ = d - 6;
  for (const px of [3, w - 7]) {
    g.fillBox(px, 0, postZ, px + 3, postTop, postZ + 3, C.beam);
    g.fillBox(px - 1, 0, postZ - 1, px + 4, 2, postZ + 4, C.beamDark); // foot
    g.fillBox(px - 1, postTop - 3, postZ - 1, px + 4, postTop - 2, postZ + 4, C.beamDark); // capital
    // the lantern on the street face of the post
    const ly = postTop - u(0.75);
    const lz = postZ + 4;
    g.fillBox(px, ly, lz, px + 3, ly, lz + 1, C.brassDark);
    g.fillBox(px, ly + 1, lz, px + 3, ly + 6, lz + 1, 0xffd890, true);
    g.fillBox(px, ly + 7, lz, px + 3, ly + 7, lz + 1, C.brassDark);
  }
  // the beam across the posts and the side beams back to the wall
  g.fillBox(0, postTop, postZ - 1, w - 1, postTop + 3, postZ + 4, C.beamDark);
  for (const bx of [3, w - 7]) g.fillBox(bx, postTop, 0, bx + 3, postTop + 3, postZ, C.beam);
  // the roof, solid: a wooden deck under rows of clay tiles sloping down toward the street, snow on the upper rows
  // and a tile edge left bare along the front
  for (let z = 0; z < d; z++) {
    const y = u(H + 0.45) - Math.round((z / d) * u(0.35));
    const course = Math.floor(z / 3);
    for (let x = 0; x < w; x++) {
      const tile = (x + (course % 2) * 2) % 4 === 0 || z % 3 === 2 ? mixC(ROOF, 0x000000, 0.25) : ROOF;
      g.set(x, y - 2, z, C.beamDark);
      g.set(x, y - 1, z, tile);
      if (z < d - 4) g.set(x, y, z, (x * 7 + z * 3) % 11 === 0 ? 0xbac6da : 0xdfe6f2);
    }
  }
  return g;
}

/** A woven doormat with a darker border. */
export function doormat() {
  const w = u(1.2);
  const d = u(0.7);
  const g = new VoxelBuilder(w, 1, d);
  for (let z = 0; z < d; z++) {
    for (let x = 0; x < w; x++) {
      const edge = x < 2 || z < 2 || x >= w - 2 || z >= d - 2;
      g.set(x, 0, z, edge ? C.beamDark : (x + z) % 4 < 2 ? 0xa0784a : 0x8a6440);
    }
  }
  return g;
}

/** The iron bracket and two chains the hanging shop sign swings from (the sign's face is a canvas texture). */
export function signBracket(span: number) {
  const w = u(span);
  const g = new VoxelBuilder(w, 10, 2);
  g.fillBox(0, 8, 0, w - 1, 9, 1, C.iron);
  for (const x of [u(0.15), w - u(0.15) - 1]) for (let y = 0; y < 8; y += 2) g.set(x, y, 0, C.ironLight);
  return g;
}

// ---------- creature parts ----------

/** The spectacled owl's body on the shelf (its head is a separate part so it can turn). */
export function owlBody() {
  const g = new VoxelBuilder(u(0.5), u(0.36), u(0.45));
  const cx = u(0.25);
  for (let y = 0; y < u(0.36); y++) {
    const r = y < 3 ? 2.5 : 3.6;
    g.fillCylinderY(cx, y, y, 7, r, y > u(0.22) ? C.owl : C.owlLight);
  }
  for (const dx of [-4, 4]) g.fillBox(cx + dx, 3, 4, cx + dx, u(0.3), 9, mixC(C.owl, 0x000000, 0.2)); // wings
  g.fillBox(cx - 2, 0, 9, cx + 2, 0, 11, C.brassDark); // feet
  return g;
}

/** The owl's head with its round spectacles; `blink` draws the eyes shut. */
export function owlHead(blink = false) {
  const g = new VoxelBuilder(u(0.4), u(0.3), u(0.36));
  const cx = u(0.2);
  const cz = u(0.18);
  for (let y = 0; y < u(0.24); y++) g.fillCylinderY(cx, y, y, cz, 4, C.owl);
  g.set(cx - 3, u(0.24), cz, C.owl); // ear tufts
  g.set(cx + 3, u(0.24), cz, C.owl);
  g.set(cx - 3, u(0.24) + 1, cz, C.owl);
  g.set(cx + 3, u(0.24) + 1, cz, C.owl);
  const front = cz + 4;
  const ey = 4;
  for (const ex of [cx - 2, cx + 2]) {
    if (blink) {
      g.fillBox(ex - 1, ey, front, ex + 1, ey, front, C.owlLight);
    } else {
      g.fillBox(ex - 1, ey - 1, front, ex + 1, ey + 1, front, 0xffffff);
      g.set(ex, ey, front + 1, C.ink);
    }
    for (const [dx, dy] of [[-2, 0], [2, 0], [0, 2], [0, -2], [-1, 2], [1, 2], [-1, -2], [1, -2]]) g.set(ex + dx, ey + dy, front + 1, C.brass);
  }
  g.set(cx, ey - 2, front + 1, C.brass); // beak
  return g;
}

/** The two-tailed white fox spirit on its feet, trotting (it lies down as the curled-up fox). */
export function foxStanding() {
  const g = new VoxelBuilder(u(0.7), u(0.42), u(0.3));
  const cz = u(0.15);
  g.fillBox(5, 4, cz - 3, 15, 8, cz + 3, C.fox); // body
  g.fillBox(5, 4, cz - 3, 15, 4, cz + 3, C.foxShade);
  for (const [x, z] of [[6, cz - 2], [6, cz + 2], [13, cz - 2], [13, cz + 2]]) g.fillBox(x, 0, z, x, 3, z, C.foxShade);
  g.fillBox(15, 7, cz - 3, 20, 11, cz + 3, C.fox); // head
  g.fillBox(20, 7, cz - 1, 22, 9, cz + 1, C.fox); // snout
  g.set(22, 9, cz, C.ink);
  g.set(19, 10, cz - 2, C.ink);
  g.set(19, 10, cz + 2, C.ink);
  for (const z of [cz - 2, cz + 2]) g.fillBox(16, 12, z, 17, 13, z, C.fox); // ears
  // two tails swept up behind
  for (let k = 0; k < 7; k++) {
    g.set(4 - (k >> 1), 7 + k, cz - 2, k > 4 ? C.notePink : C.fox);
    g.set(4 - (k >> 1), 7 + k, cz + 2, k > 4 ? C.notePink : C.fox);
    g.set(3 - (k >> 1), 7 + k, cz - 2, C.fox);
    g.set(3 - (k >> 1), 7 + k, cz + 2, C.fox);
  }
  return g;
}

/** A small puff of smoke (the dragon's snores; placed at scale 2 and faded by the engine). */
export function smokePuff() {
  const g = new VoxelBuilder(4, 3, 4);
  g.fillBox(1, 0, 1, 2, 2, 2, 0xd8d4e0);
  g.fillBox(0, 1, 1, 3, 1, 2, 0xc8c4d4);
  return g;
}
