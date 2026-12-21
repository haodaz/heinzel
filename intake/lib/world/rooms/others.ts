// The rooms off the hall: the hallway along the back wall, the Product Creator's bedroom at its end, and two rooms
// reserved for later (closed doors with a "即将开放 / Coming soon" sign on the hallway's back wall). To open one,
// give it furniture and hotspots and set `open: true`; walls, the walk grid and the camera follow.

import * as P from "../../world3d/props";
import type { RoomModule } from "../building";

const Q = Math.PI / 2;

export const HALLWAY: RoomModule = {
  id: "hallway",
  label: { zh: "走廊", en: "Hallway" },
  footprint: { x0: 10, z0: -8, x1: 17, z1: -4 },
  open: true,
  door: { space: "hall", wall: "left", at: -6, width: 4 },
  hotspots: [],
  blockers: [{ x0: 16.05, z0: -8, x1: 16.75, z1: -7.25 }],
  props: [
    { build: () => P.rug(5.6, 1.4), x: 13.5, y: 0, z: -5.9 },
    { build: P.plant, x: 16.4, y: 0, z: -7.6 },
    { build: P.lantern, x: 13.5, y: 1.9, z: -7.82, glow: 1.6, scale: 2 },
  ],
};

export type BedroomHotspot = "CREATOR_BED";

export const BEDROOM_BED_POST = { x: 20.5, z: -6.9 };

export const BEDROOM: RoomModule<BedroomHotspot> = {
  id: "bedroom",
  label: { zh: "产品主创的卧室", en: "The Product Creator's bedroom" },
  footprint: { x0: 17, z0: -8, x1: 23, z1: -1 },
  open: true,
  door: { space: "hallway", wall: "left", at: -6, width: 4 },
  hotspots: [{ id: "CREATOR_BED", at: { x: 20.5, z: -6.85 }, stand: { x: 19.3, z: -6.2 } }],
  blockers: [
    { x0: 19.8, z0: -8, x1: 21.2, z1: -5.8 }, // patchwork bed
    { x0: 21.2, z0: -8, x1: 21.8, z1: -7.4 }, // bedside table
    { x0: 22.05, z0: -1.95, x1: 22.75, z1: -1.25 }, // plant
  ],
  props: [
    { build: () => P.rug(1.9, 1.5), x: 19.6, y: 0, z: -3.3 },
    { build: P.bed, x: 20.5, y: 0, z: -6.88 },
    { build: P.bedsideTable, x: 21.45, y: 0, z: -7.6 },
    { build: P.fox, x: 20.75, y: 0.63, z: -6.3, rotY: -0.3 },
    { build: P.plant, x: 22.4, y: 0, z: -1.6 },
    ...(
      [
        [17.9, -7.2, 10],
        [19, -4.5, 6],
        [21.5, -3.8, 12],
        [22.2, -2.2, 8],
      ] as const
    ).map(([x, z, thread]) => ({
      build: () => P.hangingStar(thread),
      x,
      y: 2.95 - (thread + 5) / 16,
      z,
      rotY: 0.4,
      glow: 1.8,
      scale: 2,
    })),
    { build: P.lantern, x: 17.18, y: 1.6, z: -2.5, rotY: Q, glow: 1.6, scale: 2 },
  ],
  wallFeatures: { starry: true },
  lights: [{ x: 22, y: 1.6, z: -6.5, color: 0xffc98a, intensity: 3.5, distance: 6 }],
};

/** 晨报印刷所: the morning-report press, behind the first closed door. */
export const PRESS: RoomModule = {
  id: "press",
  label: { zh: "晨报印刷所", en: "Morning-report press" },
  footprint: { x0: 10.6, z0: -12, x1: 13.4, z1: -8 },
  open: false,
  door: { space: "hallway", wall: "back", at: 12, width: 1.1 },
  hotspots: [],
  blockers: [],
  props: [],
};

/** 档案馆: the archive, behind the second closed door. */
export const ARCHIVE: RoomModule = {
  id: "archive",
  label: { zh: "档案馆", en: "Archive" },
  footprint: { x0: 13.6, z0: -12, x1: 16.4, z1: -8 },
  open: false,
  door: { space: "hallway", wall: "back", at: 15, width: 1.1 },
  hotspots: [],
  blockers: [],
  props: [],
};
