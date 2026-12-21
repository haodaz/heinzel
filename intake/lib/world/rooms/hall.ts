// The main hall, laid out like a dollhouse office: zones filled from the middle outward, every piece of furniture
// listed in hall.layout.json (placed from the prop catalogue; the owner can rearrange them with ?edit=1).
//
// The entrance is at the BOTTOM of the screen: the front wall (z = 8, nearest the camera) is a low cut-away wall with
// the front door in it, and a roofed porch (玄关) juts out of it onto the street: two posts, a step, a lantern on each
// side, a doormat, the hanging shop sign "Heinzel 夜班工坊" and the brass mail slot beside the door. Visitors come up
// the step from the street and walk up into the hall, where the reception desk faces them.
//
// Zones: 前台 · 登记与分诊 (reception right inside the door: the reception elf behind the desk, the pigeonholes
// behind her, the in-tray by the door), 工作台 (the fixer's benches, front left), 检查站 (the checker's magnifier
// stand, checklist board and lab table, front right), 会议桌 (the meeting table in the middle), 分析墙 (cork board,
// scrolls, star globe, back left), 晨报编辑部 (under the round moon window), 茶水间 (the pantry with the stove),
// 休息角 (lounge, front right) and 产品主创办公室 (the Product Creator's desk by the hallway).

import type { RoomModule, ZoneSign } from "../building";
import { layoutBlockers, layoutPlacements, parseLayout } from "../furniture";
import type { Box, Point } from "../layout-types";
import { ROLE_JOBS, ZONE_JOBS } from "../roles";
import layoutFile from "./hall.layout.json";

export const HALL_FOOTPRINT: Box = { x0: -12, z0: -8, x1: 10, z1: 8 };
/** The front door: its centre along the front wall (x) and its width. */
export const FRONT_DOOR_X = -1;
export const FRONT_DOOR_WIDTH = 1.4;
/** The porch in front of the door (its deck), and the step down to the street in front of it. */
export const PORCH: Box = { x0: FRONT_DOOR_X - 1.5, z0: HALL_FOOTPRINT.z1, x1: FRONT_DOOR_X + 1.5, z1: HALL_FOOTPRINT.z1 + 2 };
export const PORCH_STEP: Box = { x0: PORCH.x0 + 0.3, z0: PORCH.z1, x1: PORCH.x1 - 0.3, z1: PORCH.z1 + 0.5 };
/** Where visitors may stand on the porch (clear of its posts and side rail), reaching through the door. */
export const PORCH_WALK: Box = { x0: PORCH.x0 + 0.3, z0: HALL_FOOTPRINT.z1 - 0.5, x1: PORCH.x1 - 0.3, z1: PORCH.z1 - 0.15 };
/** The doorway's parts (world units): a post either side of the door and the wall panel with the mail slot. */
export const ENTRANCE = { post: 0.2, door: FRONT_DOOR_WIDTH, panel: 0.9, height: 1.95 } as const;
/** The brass mail slot, outside on the wall panel right of the door (x along the front wall, height). */
export const MAIL_SLOT = { x: FRONT_DOOR_X + FRONT_DOOR_WIDTH / 2 + ENTRANCE.post + ENTRANCE.panel / 2, y: 1.2 } as const;
/** Height of the cut-away front wall either side of the door (low, so it never hides the hall). */
export const FRONT_WALL_HEIGHT = 0.55;

export const HALL_LAYOUT = parseLayout(layoutFile, HALL_FOOTPRINT);

export type HallHotspot =
  | "INBOX"
  | "TRIAGE"
  | "FIXER"
  | "CHECKER"
  | "ANALYST"
  | "REPORTER"
  | "CREATOR_DESK"
  | "BOARD"
  | "PRINTING_PRESS"
  | "ARCHIVE_SHELF"
  | "CORKBOARD"
  | "INSPECTION";

/** The project board (看板墙) on the back wall: its middle, bottom edge and size (the live texture fills it). */
export const BOARD_PLACE = { x: -2, y: 0.9, z: -8, w: 4.4, h: 2.12 } as const;

/** Where each elf works (feet on the floor), facing the camera. The reception elf works behind the reception desk. */
export const HALL_CREW_POSTS = {
  triage: { x: FRONT_DOOR_X, z: 2.75 },
  fixer: { x: -9.2, z: 3.6 },
  checker: { x: 3.8, z: 3.5 },
  analyst: { x: -7.2, z: -7.2 },
  reporter: { x: 1.6, z: -7.2 },
} satisfies Record<string, Point>;

export const CREATOR_DESK_POST: Point = { x: 8, z: -2.9 };
/** The floor her seated sprite's desk covers, on her platform (nobody walks through it). */
export const CREATOR_DESK_BLOCK: Box = { x0: 7.2, z0: -2.7, x1: 8.8, z1: -1.7 };

/** Where each station's cards lie: the top of its desk or tray (the in-tray stands just inside the door). */
export const HALL_CARD_SPOTS = {
  inbox: { x: 0.6, y: 0.98, z: 7.3 },
  triage: { x: FRONT_DOOR_X + 0.55, y: 0.86, z: 3.35 },
  fixer: { x: -8.55, y: 0.92, z: 4.5 },
  checker: { x: 4.11, y: 0.95, z: 4.4 },
  analyst: { x: -7, y: 0.82, z: -6.05 },
  reporter: { x: 2.2, y: 0.8, z: -6.48 },
  creator: { x: 8.45, y: 0.8, z: -2.05 },
};

/** The signboards over each zone (bottom edge of the board at y), each with its one-line job and what it opens. */
export const HALL_SIGNS: readonly ZoneSign[] = [
  { id: "reception", label: { zh: "前台 · 登记与分诊", en: "Reception & triage" }, subtitle: ROLE_JOBS.reception, opens: "TRIAGE", x: FRONT_DOOR_X, y: 2.25, z: 1.1 },
  { id: "workbench", label: { zh: "工作台", en: "Workbench" }, subtitle: ROLE_JOBS.fixer, opens: "FIXER", x: -8, y: 2.2, z: 2.9 },
  { id: "inspection", label: { zh: "检查站", en: "Inspection" }, subtitle: ROLE_JOBS.checker, opens: "CHECKER", x: 3.6, y: 2.2, z: 3.2 },
  { id: "meeting", label: { zh: "会议桌", en: "Meeting table" }, subtitle: ZONE_JOBS.meeting, x: -3, y: 2.3, z: -2.6 },
  { id: "analysis", label: { zh: "分析墙", en: "Analysis wall" }, subtitle: ROLE_JOBS.analyst, opens: "CORKBOARD", x: -7.2, y: 2.65, z: -7.6 },
  { id: "report", label: { zh: "晨报编辑部", en: "Morning report" }, subtitle: ROLE_JOBS.reporter, opens: "REPORTER", x: 4, y: 2.4, z: -7.5 },
  { id: "pantry", label: { zh: "茶水间", en: "Pantry" }, subtitle: ZONE_JOBS.pantry, x: 7, y: 2.5, z: -7.5 },
  { id: "lounge", label: { zh: "休息角", en: "Lounge" }, subtitle: ZONE_JOBS.lounge, x: 8, y: 2.2, z: 3.4 },
  { id: "creator", label: { zh: "产品主创办公室", en: "Product Creator's office" }, subtitle: ROLE_JOBS.creator, opens: "CREATOR_DESK", x: 8, y: 2.3, z: -3.4 },
];

export const HALL: RoomModule<HallHotspot> = {
  id: "hall",
  label: { zh: "工坊大厅", en: "Workshop hall" },
  footprint: HALL_FOOTPRINT,
  open: true,
  door: { space: "hall", wall: "front", at: FRONT_DOOR_X, width: FRONT_DOOR_WIDTH },
  hotspots: [
    {
      id: "INBOX",
      at: { x: MAIL_SLOT.x, z: HALL_FOOTPRINT.z1 },
      stand: { x: FRONT_DOOR_X + 1.05, z: HALL_FOOTPRINT.z1 + 0.85 },
      hit: { w: 0.7, h: 0.7, d: 0.4, y: MAIL_SLOT.y },
    },
    { id: "TRIAGE", at: { x: FRONT_DOOR_X, z: 3.8 }, stand: { x: FRONT_DOOR_X, z: 4.9 } },
    { id: "FIXER", at: { x: -9.2, z: 4.5 }, stand: { x: -9.2, z: 5.4 } },
    { id: "CHECKER", at: { x: 3.8, z: 4.4 }, stand: { x: 3.8, z: 5.3 } },
    { id: "ANALYST", at: { x: -7.2, z: -6.3 }, stand: { x: -7.2, z: -5.3 } },
    { id: "REPORTER", at: { x: 1.6, z: -6.4 }, stand: { x: 2.85, z: -5.9 } },
    { id: "CREATOR_DESK", at: { x: 8, z: -2 }, stand: { x: 8, z: -1.1 } },
    {
      id: "BOARD",
      at: { x: BOARD_PLACE.x, z: -7.6 },
      stand: { x: BOARD_PLACE.x, z: -6.7 },
      hit: { w: BOARD_PLACE.w, h: BOARD_PLACE.h, d: 0.4, y: BOARD_PLACE.y + BOARD_PLACE.h / 2 },
    },
    { id: "PRINTING_PRESS", at: { x: 4, z: -6.9 }, stand: { x: 4, z: -6 } },
    { id: "ARCHIVE_SHELF", at: { x: -11.6, z: -5.6 }, stand: { x: -10.8, z: -5.6 } },
    {
      // the cork board, the sign over it and the label under it all open the analysis wall
      id: "CORKBOARD",
      at: { x: -7.9, z: -7.8 },
      stand: { x: -8.6, z: -7.1 },
      hit: { w: 2.6, h: 2.4, d: 0.5, y: 1.9 },
    },
    { id: "INSPECTION", at: { x: 2.4, z: 3.4 }, stand: { x: 2.4, z: 4.3 } },
  ],
  layout: HALL_LAYOUT.items,
  blockers: [
    ...layoutBlockers(HALL_LAYOUT.items),
    // 好大壮's desk is part of her seated sprite (public/world/sprites/creator_work), not a placed prop
    CREATOR_DESK_BLOCK,
    // the low front wall either side of the door
    { x0: HALL_FOOTPRINT.x0, z0: HALL_FOOTPRINT.z1 - 0.12, x1: FRONT_DOOR_X - FRONT_DOOR_WIDTH / 2, z1: HALL_FOOTPRINT.z1 + 0.12 },
    { x0: FRONT_DOOR_X + FRONT_DOOR_WIDTH / 2, z0: HALL_FOOTPRINT.z1 - 0.12, x1: HALL_FOOTPRINT.x1, z1: HALL_FOOTPRINT.z1 + 0.12 },
  ],
  props: layoutPlacements(HALL_LAYOUT.items),
  signs: HALL_SIGNS,
  beams: [-8.6, -3.3, 2.4, 8],
  wallFeatures: { frontDoor: FRONT_DOOR_X, windows: [-10, 2], sideWindows: [-4.4, -1, 4] },
  lights: [
    { x: -6.5, y: 3, z: 0.5, color: 0xffb866, intensity: 9, distance: 14 },
    { x: 4, y: 3, z: 0, color: 0xffb866, intensity: 9, distance: 14 },
    { x: 8.9, y: 1, z: -6.6, color: 0xff9a50, intensity: 2.5, distance: 3.5 },
    { x: FRONT_DOOR_X, y: 2, z: 9.2, color: 0xffc070, intensity: 3, distance: 6 },
  ],
};
