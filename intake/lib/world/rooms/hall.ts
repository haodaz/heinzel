// The main hall: the mail slot by the front door and the five crew stations, each a work corner with its own rug,
// lamp, shelf and plant; a reading nook by the door, a kitchen counter with the teapot, and the baby dragon asleep
// by the stove. Every station keeps the same desk/elf/card relationship as before, spread over a hall about twice
// as big in each direction.

import * as P from "../../world3d/props";
import type { Placement, RoomModule } from "../building";
import type { Box, Point } from "../layout-types";

const Q = Math.PI / 2;

export const HALL_FOOTPRINT: Box = { x0: -12, z0: -8, x1: 10, z1: 8 };
/** The front door on the left wall, and the brass mail slot beside it. */
export const FRONT_DOOR_Z = 5;
export const MAIL_SLOT_Z = 3.4;
/** The round moon window on the back wall, over the reporter's desk. */
export const WINDOW_X = 3;

export type HallHotspot = "INBOX" | "TRIAGE" | "FIXER" | "CHECKER" | "ANALYST" | "REPORTER" | "CREATOR_DESK";

/** Where each elf works (feet on the floor), facing the camera. */
export const HALL_CREW_POSTS = {
  triage: { x: -10.55, z: -3.05 },
  fixer: { x: -5.5, z: -0.35 },
  checker: { x: 0.05, z: 3.5 },
  analyst: { x: -6, z: -6.95 },
  reporter: { x: 3, z: -6.85 },
} satisfies Record<string, Point>;

export const CREATOR_DESK_POST: Point = { x: 7, z: 2 };

/** Where each station's cards lie: the top of its desk or tray. */
export const HALL_CARD_SPOTS = {
  inbox: { x: -11.66, y: 0.98, z: MAIL_SLOT_Z },
  triage: { x: -11.25, y: 0.8, z: -2.35 },
  fixer: { x: -4.85, y: 0.92, z: 0.55 },
  checker: { x: 1.35, y: 0.95, z: 3.5 },
  analyst: { x: -5.4, y: 0.82, z: -7.65 },
  reporter: { x: 3.6, y: 0.8, z: -7.6 },
  creator: { x: 7.45, y: 0.8, z: 2.95 },
};

function square(x: number, z: number, half: number): Box {
  return { x0: x - half, z0: z - half, x1: x + half, z1: z + half };
}

const props: Placement[] = [
  // the middle of the hall
  { build: () => P.rug(4.4, 3), x: -1.2, y: 0, z: -2.2 },
  // inbox: the brass mail slot by the front door
  { build: P.inboxStand, x: -11.7, y: 0, z: MAIL_SLOT_Z, rotY: Q },
  // triage corner
  { build: () => P.rug(2.4, 2.8), x: -10.2, y: 0, z: -3 },
  { build: P.pigeonholeDesk, x: -11.5, y: 0, z: -3, rotY: Q },
  { build: P.plant, x: -11.55, y: 0, z: -4.6 },
  { build: P.bookshelf, x: -11.75, y: 0, z: -6.2, rotY: Q },
  // analyst corner
  { build: () => P.rug(3, 2), x: -6, y: 0, z: -6.4 },
  { build: P.corkBoard, x: -6, y: 1.25, z: -7.78 },
  { build: P.mapChest, x: -6, y: 0, z: -7.575 },
  { build: P.floorLamp, x: -4.5, y: 0, z: -7.5, glow: 1.6 },
  { build: P.plant, x: -7.7, y: 0, z: -7.55 },
  // fixer corner
  { build: () => P.rug(3.4, 2.4), x: -5.5, y: 0, z: 0.6 },
  { build: P.workbench, x: -5.5, y: 0, z: 0.55 },
  { build: P.floorLamp, x: -7.2, y: 0, z: 1.3, glow: 1.6 },
  { build: P.plant, x: -7.1, y: 0, z: -0.2 },
  // checker corner
  { build: () => P.rug(2.6, 2.2), x: 0.8, y: 0, z: 3.6 },
  { build: P.inspectionStand, x: 1.05, y: 0, z: 3.5 },
  { build: P.plant, x: 2.5, y: 0, z: 2.6 },
  // reporter corner, under the round window
  { build: () => P.rug(3, 2), x: 3.2, y: 0, z: -6.4 },
  { build: P.writingDesk, x: 3, y: 0, z: -7.52 },
  { build: P.bookshelf, x: 1, y: 0, z: -7.7 },
  { build: P.plant, x: 5, y: 0, z: -7.55 },
  // the Product Creator's desk
  { build: () => P.rug(2.8, 2.4), x: 7, y: 0, z: 2.9 },
  { build: P.creatorDesk, x: 7, y: 0, z: 3, glow: 1.6 },
  { build: P.plant, x: 7.85, y: 0, z: 4.45 },
  { build: P.floorLamp, x: 8.4, y: 0, z: 2.4, glow: 1.6 },
  // the reading nook by the door
  { build: () => P.rug(2.2, 1.8), x: -10.4, y: 0, z: 6.9 },
  { build: P.bookshelf, x: -11.75, y: 0, z: 7, rotY: Q },
  { build: P.armchair, x: -10.5, y: 0, z: 6.9, rotY: Q },
  { build: P.floorLamp, x: -11.4, y: 0, z: 7.8, glow: 1.6 },
  // the kitchen: counter with the teapot and mugs, the stove, and the baby dragon asleep in front of it
  { build: P.kitchenCounter, x: 7.5, y: 0, z: -7.6 },
  { build: P.stove, x: 9.2, y: 0, z: -7.55, glow: 1.8 },
  { build: P.dragon, x: 9, y: 0, z: -6.7, rotY: -0.4 },
  // fantasy touches
  { build: P.mushrooms, x: -11.5, y: 0, z: -7.4, glow: 1.8 },
  { build: P.crystalCluster, x: -8.6, y: 0, z: -7.5, glow: 1.8 },
  { build: P.owl, x: 4.6, y: 2.96, z: -7.78 },
  { build: P.jadeRabbit, x: 3.5, y: 1.3, z: -7.75, glow: 0.9, scale: 2 },
  // wall lanterns
  ...[-6, -1, 1.5].map((z) => ({ build: P.lantern, x: -11.82, y: 1.6, z, rotY: Q, glow: 1.6, scale: 2 })),
  ...[-9, -3, 0.5, 5.6].map((x) => ({ build: P.lantern, x, y: 1.6, z: -7.82, glow: 1.6, scale: 2 })),
];

export const HALL: RoomModule<HallHotspot> = {
  id: "hall",
  label: { zh: "工坊大厅", en: "Workshop hall" },
  footprint: HALL_FOOTPRINT,
  open: true,
  door: { space: "hall", wall: "left", at: FRONT_DOOR_Z, width: 1.2 },
  hotspots: [
    { id: "INBOX", at: { x: -11.65, z: MAIL_SLOT_Z }, stand: { x: -10.9, z: MAIL_SLOT_Z } },
    { id: "TRIAGE", at: { x: -11.5, z: -3 }, stand: { x: -10.2, z: -2.5 } },
    { id: "FIXER", at: { x: -5.5, z: 0.55 }, stand: { x: -5.5, z: 1.6 } },
    { id: "CHECKER", at: { x: 1, z: 3.5 }, stand: { x: 1, z: 4.45 } },
    { id: "ANALYST", at: { x: -6, z: -7.7 }, stand: { x: -5, z: -6.6 } },
    { id: "REPORTER", at: { x: 3, z: -7.65 }, stand: { x: 4, z: -6.6 } },
    { id: "CREATOR_DESK", at: { x: 7, z: 3 }, stand: { x: 7, z: 4 } },
  ],
  blockers: [
    { x0: -12, z0: 3, x1: -11.4, z1: 3.8 }, // mail slot shelf and in-tray
    { x0: -12, z0: -3.9, x1: -11, z1: -2.1 }, // pigeonhole sorting desk
    { x0: -7, z0: -8, x1: -5, z1: -7.4 }, // map chest under the cork board
    { x0: -6.6, z0: 0.1, x1: -4.4, z1: 1 }, // workbench
    { x0: 0.5, z0: 3.2, x1: 1.6, z1: 3.8 }, // magnifying-glass stand
    { x0: 2.1, z0: -8, x1: 3.9, z1: -7.3 }, // writing desk under the round window
    { x0: 6.2, z0: 2.6, x1: 7.8, z1: 3.4 }, // the Product Creator's desk
    square(7.85, 4.45, 0.25), // her plant
    square(-11.55, -4.6, 0.35), // plants
    { x0: -8.05, z0: -8, x1: -7.35, z1: -7.2 },
    { x0: 4.65, z0: -8, x1: 5.35, z1: -7.2 },
    square(-7.1, -0.2, 0.35),
    square(2.5, 2.6, 0.35),
    { x0: 0.4, z0: -8, x1: 1.6, z1: -7.5 }, // bookshelves
    { x0: -12, z0: 6.4, x1: -11.5, z1: 7.6 },
    { x0: -12, z0: -6.8, x1: -11.5, z1: -5.6 },
    square(-4.5, -7.5, 0.2), // floor lamps
    square(-7.2, 1.3, 0.2),
    { x0: -11.6, z0: 7.6, x1: -11.2, z1: 8 },
    square(8.4, 2.4, 0.2),
    { x0: -11, z0: 6.45, x1: -10, z1: 7.35 }, // armchair
    { x0: 6.3, z0: -8, x1: 8.7, z1: -7.2 }, // kitchen counter
    { x0: 8.75, z0: -8, x1: 9.65, z1: -7.05 }, // stove
    { x0: 8.6, z0: -7, x1: 9.4, z1: -6.4 }, // the sleeping baby dragon
    { x0: -11.9, z0: -7.8, x1: -11.1, z1: -7 }, // glowing mushrooms
    { x0: -8.9, z0: -7.8, x1: -8.3, z1: -7.2 }, // crystals
  ],
  props,
  wallFeatures: { door: FRONT_DOOR_Z, mailSlot: MAIL_SLOT_Z, window: WINDOW_X },
  lights: [
    { x: -6.5, y: 2.6, z: -2.5, color: 0xffb866, intensity: 8, distance: 13 },
    { x: 4, y: 2.6, z: 0, color: 0xffb866, intensity: 8, distance: 13 },
    { x: 9, y: 1, z: -6.6, color: 0xff9a50, intensity: 2.5, distance: 3.5 },
  ],
};
