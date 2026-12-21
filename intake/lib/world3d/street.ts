// The sleeping old town around the workshop (client only): a starry sky with a soft aurora and the cathedral's
// silhouette painted once on a canvas, snowy cobblestones, dark timber houses, warm street lanterns, a frozen
// fountain on the little square in front of the door, two cats on the roofs, and falling snow. The workshop is the
// only lit building. Cheap on purpose: one sky texture, one ground plane, coarse voxel houses.
import * as THREE from "three";
import { seeded } from "./props";

/** Where the town is: around the building (x -12..23, z -8..8), the square left of the front door. */
export const TOWN = { x0: -36, z0: -28, x1: 44, z1: 24 };
/** The part the default camera shows around the building: the street and the square. */
export const STREET_VIEW = { x0: -21, z0: -17, x1: 28, z1: 13 };

export const FOUNTAIN_AT = { x: -17, z: 5 };

/** Dark houses: behind the building (seen above its back wall), down the left side and back right. */
export const HOUSES: readonly { x: number; z: number; w: number; d: number; h: number; seed: number }[] = [
  { x: -28, z: -17, w: 6, d: 4, h: 3.6, seed: 1 },
  { x: -20.5, z: -16.5, w: 5, d: 4, h: 4.4, seed: 2 },
  { x: -13.5, z: -17, w: 6.5, d: 4.5, h: 3.4, seed: 3 },
  { x: -5.5, z: -16.5, w: 5, d: 4, h: 4.8, seed: 4 },
  { x: 2, z: -17, w: 6, d: 4.5, h: 3.8, seed: 5 },
  { x: 9.5, z: -16.5, w: 5, d: 4, h: 4.2, seed: 6 },
  { x: 17, z: -17, w: 6.5, d: 4.5, h: 3.6, seed: 7 },
  { x: 25, z: -16.5, w: 5.5, d: 4, h: 4.6, seed: 8 },
  { x: 32.5, z: -17, w: 6, d: 4.5, h: 3.4, seed: 9 },
  { x: -28.5, z: -8, w: 5, d: 5, h: 4, seed: 10 },
  { x: -28.5, z: 0, w: 5, d: 5.5, h: 3.4, seed: 11 },
  { x: -28.5, z: 8.5, w: 5, d: 5, h: 4.4, seed: 12 },
  { x: 30, z: -8, w: 6, d: 5, h: 3.8, seed: 13 },
];

/** Cats asleep on two of the roofs (house index, offset along the ridge). */
export const CATS: readonly { house: number; along: number }[] = [
  { house: 3, along: 1.2 },
  { house: 10, along: -0.8 },
];

/** Street lanterns along the front street and around the square. */
export const LANTERNS: readonly { x: number; z: number }[] = [
  { x: -14, z: 10 },
  { x: -21, z: 1 },
  { x: -21, z: 10 },
  { x: -3, z: 10.5 },
  { x: 9, z: 10.5 },
  { x: 20, z: 3 },
  { x: 26, z: -3 },
];

/** The night sky behind everything: deep blue, stars, a soft green aurora and the cathedral far away. */
export function skyTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const c = canvas.getContext("2d");
  if (c) {
    const sky = c.createLinearGradient(0, 0, 0, 512);
    sky.addColorStop(0, "#070a1c");
    sky.addColorStop(0.55, "#141634");
    sky.addColorStop(1, "#2a2342");
    c.fillStyle = sky;
    c.fillRect(0, 0, 1024, 512);
    // aurora: a few soft bands
    for (const [y, hue, alpha] of [
      [120, 150, 0.16],
      [150, 170, 0.12],
      [95, 190, 0.08],
    ] as const) {
      c.beginPath();
      c.moveTo(0, y);
      for (let x = 0; x <= 1024; x += 32) c.lineTo(x, y + Math.sin(x / 140 + y) * 34 + Math.sin(x / 53) * 9);
      c.lineWidth = 70;
      c.strokeStyle = `hsla(${hue}, 80%, 60%, ${alpha})`;
      c.filter = "blur(18px)";
      c.stroke();
    }
    c.filter = "none";
    const rand = seeded(42);
    for (let i = 0; i < 260; i++) {
      const x = rand() * 1024;
      const y = rand() * 380;
      const size = rand() < 0.08 ? 2 : 1;
      c.fillStyle = `rgba(255, 246, 210, ${0.35 + rand() * 0.6})`;
      c.fillRect(x, y, size, size);
    }
    // far rooftops and the cathedral, as flat dark silhouettes along the horizon
    c.fillStyle = "#0f0f22";
    c.beginPath();
    c.moveTo(0, 512);
    for (let x = 0; x <= 1024; x += 40) {
      const h = 420 + Math.round(rand() * 30);
      c.lineTo(x, h);
      c.lineTo(x + 20, h - 18);
      c.lineTo(x + 40, h);
    }
    c.lineTo(1024, 512);
    c.fill();
    c.fillStyle = "#0b0b1c";
    const cx = 690;
    c.fillRect(cx - 70, 330, 140, 182); // nave
    c.beginPath();
    c.moveTo(cx - 80, 330);
    c.lineTo(cx, 280);
    c.lineTo(cx + 80, 330);
    c.fill();
    for (const tx of [cx - 95, cx + 65]) {
      c.fillRect(tx, 230, 30, 282); // towers
      c.beginPath();
      c.moveTo(tx - 4, 230);
      c.lineTo(tx + 15, 150);
      c.lineTo(tx + 34, 230);
      c.fill();
    }
    c.fillStyle = "rgba(255, 210, 122, 0.55)";
    c.beginPath();
    c.arc(cx, 360, 12, 0, Math.PI * 2); // the rose window, faintly lit
    c.fill();
    // the moon
    c.fillStyle = "#fff1c0";
    c.beginPath();
    c.arc(220, 90, 26, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#0b0e24";
    c.beginPath();
    c.arc(232, 82, 24, 0, Math.PI * 2);
    c.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Snowy cobblestones, tiled over the town. */
export function groundMesh(): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial> {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const c = canvas.getContext("2d");
  if (c) {
    c.fillStyle = "#2b2d3d";
    c.fillRect(0, 0, 256, 256);
    const rand = seeded(5);
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const x = col * 32 + (row % 2) * 16 + rand() * 4;
        const y = row * 32 + rand() * 4;
        const shade = 70 + Math.round(rand() * 22);
        c.fillStyle = `rgb(${shade - 6}, ${shade - 2}, ${shade + 14})`;
        c.beginPath();
        c.roundRect(x - 13, y + 3, 27, 26, 7);
        c.fill();
        // snow caught on the stones
        if (rand() < 0.55) {
          c.fillStyle = `rgba(226, 233, 245, ${0.45 + rand() * 0.4})`;
          c.beginPath();
          c.roundRect(x - 9 + rand() * 6, y + 6, 12 + rand() * 8, 8 + rand() * 8, 5);
          c.fill();
        }
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  const w = TOWN.x1 - TOWN.x0;
  const d = TOWN.z1 - TOWN.z0;
  texture.repeat.set(w / 3, d / 3);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: texture, roughness: 0.95 }),
  );
  mesh.position.set((TOWN.x0 + TOWN.x1) / 2, -0.3, (TOWN.z0 + TOWN.z1) / 2);
  mesh.receiveShadow = true;
  return mesh;
}

/** A small bilingual wooden sign, always facing the screen ("晨报印刷所 · 即将开放 / Press · Coming soon"). */
export function makeSign(lines: readonly string[]): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 96;
  const c = canvas.getContext("2d");
  if (c) {
    c.fillStyle = "#6b4430";
    c.beginPath();
    c.roundRect(4, 4, 248, 88, 10);
    c.fill();
    c.strokeStyle = "#d9a43a";
    c.lineWidth = 3;
    c.stroke();
    c.fillStyle = "#fff3d6";
    c.textAlign = "center";
    c.textBaseline = "middle";
    lines.forEach((line, i) => {
      c.font = `${i === 0 ? "bold 28px" : "22px"} -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif`;
      c.fillText(line, 128, 30 + i * 34);
    });
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true }));
  sprite.scale.set(1.5, 0.56, 1);
  sprite.renderOrder = 4;
  return sprite;
}
