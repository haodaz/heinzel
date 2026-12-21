// Less text in the world: instead of floating zone titles and prop tags, each zone has a small hanging wooden plaque
// with a pixel icon (quill for the morning report, magnifier for checks, gear for the workbench, envelope for
// reception, chart for analysis, teapot for the pantry, bed for the bedroom, …), hung right beside the zone's NPC;
// hovering it shows the zone's name and one line. NPC names show only on hover or when the visitor is near, right
// above that NPC. Pure, so tested.

import type { PixelIconName } from "../ui/pixelIcons";
import type { ZoneSign } from "./building";
import type { Point } from "./layout-types";

export interface Text {
  zh: string;
  en: string;
}

export const ZONE_ICONS: Readonly<Record<string, PixelIconName>> = {
  reception: "envelope",
  workbench: "gear",
  inspection: "magnifier",
  meeting: "chat",
  analysis: "chart",
  report: "quill",
  pantry: "teapot",
  lounge: "heart",
  creator: "star",
  bedroom: "bed",
};

/** The NPC each zone belongs to: its plaque hangs beside them. */
export const ZONE_NPCS: Readonly<Record<string, NpcId>> = {
  reception: "triage",
  workbench: "fixer",
  inspection: "checker",
  analysis: "analyst",
  report: "reporter",
  creator: "creator",
};

export type NpcId = "triage" | "fixer" | "checker" | "analyst" | "reporter" | "creator";

export const NPC_NAMES: Readonly<Record<NpcId, Text>> = {
  triage: { zh: "前台精灵", en: "Reception elf" },
  fixer: { zh: "修理精灵", en: "Fixer elf" },
  checker: { zh: "检查精灵", en: "Checker elf" },
  analyst: { zh: "分析老法师", en: "Old analyst" },
  reporter: { zh: "晨报精灵", en: "Reporter elf" },
  creator: { zh: "好大壮", en: "Hao Dazhuang" },
};

/** How high plaques hang (their middle), world units. */
export const PLAQUE_HEIGHT = 1.75;

/** The icon of a zone (a door for anything unknown, like the closed rooms). */
export function zoneIcon(id: string): PixelIconName {
  return ZONE_ICONS[id] ?? "door";
}

/**
 * Where a zone's plaque hangs: right beside its NPC (a little to the side and behind, so it never covers them), or
 * where the zone's sign was for zones without one (meeting, pantry, lounge, bedroom).
 */
export function plaqueSpot(sign: Pick<ZoneSign, "id" | "x" | "z">, posts: Readonly<Record<NpcId, Point>>): { x: number; y: number; z: number } {
  const npc = ZONE_NPCS[sign.id];
  if (npc) {
    const post = posts[npc];
    return { x: post.x + 0.75, y: PLAQUE_HEIGHT, z: post.z - 0.35 };
  }
  return { x: sign.x, y: PLAQUE_HEIGHT + 0.2, z: sign.z };
}

/** The tooltip of a plaque: the zone's name and its one line, in the UI language. */
export function plaqueTip(sign: Pick<ZoneSign, "label" | "subtitle">, locale: "zh" | "en"): { title: string; line: string } {
  return { title: sign.label[locale], line: sign.subtitle?.[locale] ?? "" };
}
