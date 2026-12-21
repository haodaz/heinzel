// The main hall, laid out like a dollhouse office: zones filled from the middle outward, every piece of furniture
// listed in hall.layout.json (placed from the prop catalogue; the owner can rearrange them with ?edit=1).
// Zones: 前台 · 登记与分诊 (reception & triage, by the front door: the triage elf works at the reception desk, the
// pigeonhole cabinet behind her, the brass mail slot and in-tray by the door), 工作台 (the fixer's two benches and
// tool wall), 检查站 (the checker's magnifier stand, checklist board and lab table), 会议桌 (the meeting table in the
// middle with low partition shelves), 分析墙 (cork board, scrolls, star globe), 晨报编辑部 (desk cluster under the
// round moon window, printing press, newspapers), 茶水间 (pantry with the stove and the sleeping baby dragon),
// 休息角 (lounge) and 产品主创办公室 (the Product Creator's desk by the hallway).

import type { RoomModule, ZoneSign } from "../building";
import { layoutBlockers, layoutPlacements, parseLayout } from "../furniture";
import type { Box, Point } from "../layout-types";
import layoutFile from "./hall.layout.json";

export const HALL_FOOTPRINT: Box = { x0: -12, z0: -8, x1: 10, z1: 8 };
/** The front door on the left wall, and the brass mail slot beside it. */
export const FRONT_DOOR_Z = 5;
export const MAIL_SLOT_Z = 3.4;

export const HALL_LAYOUT = parseLayout(layoutFile, HALL_FOOTPRINT);

export type HallHotspot =
  | "INBOX"
  | "TRIAGE"
  | "FIXER"
  | "CHECKER"
  | "ANALYST"
  | "REPORTER"
  | "CREATOR_DESK"
  | "BELL"
  | "BOARD"
  | "PRINTING_PRESS"
  | "ARCHIVE_SHELF"
  | "CORKBOARD"
  | "INSPECTION";

/** The project board (看板墙) on the back wall: its middle, bottom edge and size (the live texture fills it). */
export const BOARD_PLACE = { x: -2, y: 0.9, z: -8, w: 4.4, h: 2.12 } as const;

/** Where each elf works (feet on the floor), facing the camera. The triage elf works at the reception desk. */
export const HALL_CREW_POSTS = {
  triage: { x: -8.6, z: 2.5 },
  fixer: { x: -4.8, z: 3.6 },
  checker: { x: 2.6, z: 3.5 },
  analyst: { x: -7.2, z: -7.2 },
  reporter: { x: 1.6, z: -7.2 },
} satisfies Record<string, Point>;

export const CREATOR_DESK_POST: Point = { x: 8, z: -2.9 };

/** Where each station's cards lie: the top of its desk or tray. */
export const HALL_CARD_SPOTS = {
  inbox: { x: -11.62, y: 0.98, z: MAIL_SLOT_Z },
  triage: { x: -8.05, y: 0.86, z: 3.35 },
  fixer: { x: -4.15, y: 0.92, z: 4.5 },
  checker: { x: 2.91, y: 0.95, z: 4.4 },
  analyst: { x: -7, y: 0.82, z: -6.05 },
  reporter: { x: 2.2, y: 0.8, z: -6.48 },
  creator: { x: 8.45, y: 0.8, z: -2.05 },
};

/** The signboards over each zone (bottom edge of the board at y). */
export const HALL_SIGNS: readonly ZoneSign[] = [
  { id: "reception", label: { zh: "前台 · 登记与分诊", en: "Reception & triage" }, x: -8.6, y: 2.25, z: 1.3 },
  { id: "workbench", label: { zh: "工作台", en: "Workbench" }, x: -3.6, y: 2.2, z: 2.9 },
  { id: "inspection", label: { zh: "检查站", en: "Inspection" }, x: 2.6, y: 2.2, z: 3.4 },
  { id: "meeting", label: { zh: "会议桌", en: "Meeting table" }, x: -3, y: 2.3, z: -2.6 },
  { id: "analysis", label: { zh: "分析墙", en: "Analysis wall" }, x: -7.2, y: 2.65, z: -7.6 },
  { id: "report", label: { zh: "晨报编辑部", en: "Morning report" }, x: 4, y: 2.4, z: -7.5 },
  { id: "pantry", label: { zh: "茶水间", en: "Pantry" }, x: 7, y: 2.5, z: -7.5 },
  { id: "lounge", label: { zh: "休息角", en: "Lounge" }, x: 8, y: 2.2, z: 3.4 },
  { id: "creator", label: { zh: "产品主创办公室", en: "Product Creator's office" }, x: 8, y: 2.3, z: -3.4 },
];

export const HALL: RoomModule<HallHotspot> = {
  id: "hall",
  label: { zh: "工坊大厅", en: "Workshop hall" },
  footprint: HALL_FOOTPRINT,
  open: true,
  door: { space: "hall", wall: "left", at: FRONT_DOOR_Z, width: 1.2 },
  hotspots: [
    { id: "INBOX", at: { x: -11.6, z: MAIL_SLOT_Z }, stand: { x: -10.6, z: MAIL_SLOT_Z } },
    { id: "TRIAGE", at: { x: -8.6, z: 3.6 }, stand: { x: -8.6, z: 4.5 } },
    { id: "FIXER", at: { x: -4.8, z: 4.5 }, stand: { x: -4.8, z: 5.4 } },
    { id: "CHECKER", at: { x: 2.6, z: 4.4 }, stand: { x: 2.6, z: 5.3 } },
    { id: "ANALYST", at: { x: -7.2, z: -6.3 }, stand: { x: -7.2, z: -5.3 } },
    { id: "REPORTER", at: { x: 1.6, z: -6.4 }, stand: { x: 2.85, z: -5.9 } },
    { id: "CREATOR_DESK", at: { x: 8, z: -2 }, stand: { x: 8, z: -1.1 } },
    { id: "BELL", at: { x: -7.3, z: 4.4 }, stand: { x: -7.3, z: 5.2 } },
    {
      id: "BOARD",
      at: { x: BOARD_PLACE.x, z: -7.6 },
      stand: { x: BOARD_PLACE.x, z: -6.7 },
      hit: { w: BOARD_PLACE.w, h: BOARD_PLACE.h, d: 0.4, y: BOARD_PLACE.y + BOARD_PLACE.h / 2 },
    },
    { id: "PRINTING_PRESS", at: { x: 4, z: -6.9 }, stand: { x: 4, z: -6 } },
    { id: "ARCHIVE_SHELF", at: { x: -11.6, z: -5.6 }, stand: { x: -10.8, z: -5.6 } },
    {
      id: "CORKBOARD",
      at: { x: -7.9, z: -7.8 },
      stand: { x: -8.6, z: -7.1 },
      hit: { w: 2.2, h: 1.1, d: 0.4, y: 1.7 },
    },
    { id: "INSPECTION", at: { x: 1.2, z: 3.4 }, stand: { x: 1.2, z: 4.3 } },
  ],
  layout: HALL_LAYOUT.items,
  blockers: layoutBlockers(HALL_LAYOUT.items),
  props: layoutPlacements(HALL_LAYOUT.items),
  signs: HALL_SIGNS,
  beams: [-8.6, -3.3, 2.4, 8],
  wallFeatures: { door: FRONT_DOOR_Z, mailSlot: MAIL_SLOT_Z, windows: [-10, 2], sideWindows: [-4.4, -1] },
  lights: [
    { x: -6.5, y: 3, z: 0.5, color: 0xffb866, intensity: 9, distance: 14 },
    { x: 4, y: 3, z: 0, color: 0xffb866, intensity: 9, distance: 14 },
    { x: 8.9, y: 1, z: -6.6, color: 0xff9a50, intensity: 2.5, distance: 3.5 },
  ],
};
