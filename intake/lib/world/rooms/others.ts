// The rooms off the hall: the hallway along the back wall, the Product Creator's bedroom at its end, and two rooms
// reserved for later (closed doors with a "即将开放 / Coming soon" sign on the hallway's back wall). To open one,
// give it furniture and hotspots and set `open: true`; walls, the walk grid and the camera follow.

import type { RoomModule } from "../building";
import { layoutBlockers, layoutPlacements, parseLayout } from "../furniture";
import type { Box } from "../layout-types";
import { ZONE_JOBS } from "../roles";
import bedroomFile from "./bedroom.layout.json";
import hallwayFile from "./hallway.layout.json";

const HALLWAY_FOOTPRINT: Box = { x0: 10, z0: -8, x1: 17, z1: -4 };
const BEDROOM_FOOTPRINT: Box = { x0: 17, z0: -8, x1: 23, z1: -1 };

export const HALLWAY_LAYOUT = parseLayout(hallwayFile, HALLWAY_FOOTPRINT);
export const BEDROOM_LAYOUT = parseLayout(bedroomFile, BEDROOM_FOOTPRINT);

export const HALLWAY: RoomModule = {
  id: "hallway",
  label: { zh: "走廊", en: "Hallway" },
  footprint: HALLWAY_FOOTPRINT,
  open: true,
  door: { space: "hall", wall: "left", at: -6, width: 4 },
  // the closed "即将开放" doors on its back wall: visitors can knock
  hotspots: [
    { id: "PRESS_DOOR", at: { x: 12, z: -7.9 }, stand: { x: 12, z: -6.9 }, hit: { w: 1.2, h: 2.2, d: 0.4, y: 1.1 } },
    { id: "ARCHIVE_DOOR", at: { x: 15, z: -7.9 }, stand: { x: 15, z: -6.9 }, hit: { w: 1.2, h: 2.2, d: 0.4, y: 1.1 } },
  ],
  layout: HALLWAY_LAYOUT.items,
  blockers: layoutBlockers(HALLWAY_LAYOUT.items),
  props: layoutPlacements(HALLWAY_LAYOUT.items),
  beams: [13.5],
};

export type BedroomHotspot = "CREATOR_BED";

export const BEDROOM_BED_POST = { x: 20.5, z: -6.9 };

export const BEDROOM: RoomModule<BedroomHotspot> = {
  id: "bedroom",
  label: { zh: "产品主创的卧室", en: "The Product Creator's bedroom" },
  footprint: BEDROOM_FOOTPRINT,
  open: true,
  door: { space: "hallway", wall: "left", at: -6, width: 4 },
  hotspots: [{ id: "CREATOR_BED", at: { x: 20.5, z: -6.85 }, stand: { x: 19.3, z: -6.2 } }],
  layout: BEDROOM_LAYOUT.items,
  blockers: layoutBlockers(BEDROOM_LAYOUT.items),
  props: layoutPlacements(BEDROOM_LAYOUT.items),
  signs: [
    {
      id: "bedroom",
      label: { zh: "产品主创的卧室", en: "The Product Creator's bedroom" },
      subtitle: ZONE_JOBS.bedroom,
      opens: "CREATOR_BED",
      x: 19.5,
      y: 2.6,
      z: -7.6,
    },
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
