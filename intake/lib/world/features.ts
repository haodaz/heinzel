// The things in the workshop that do something: walking up and pressing E, or clicking them, opens what they are
// for. One clear way in: anything new (a request, a message for 好大壮, a progress question) goes to the reception
// elf, who opens the request desk (/desk); the mail slot is only a labelled shortcut to her. Every other prop does
// exactly one distinct thing, says it in its hover hint and uses the verb that fits (查看, 看晨报, 看往期, 看检查记录).
// Their spots (where they stand, where the visitor stands, their click box) are hotspots of the hall
// (lib/world/rooms/hall.ts).

import type { HotspotId } from "./layout";
import { MAIL_SLOT } from "./rooms/hall";

/** What a feature opens: the request desk (a page), or a panel over the room. */
export const FEATURE_PANELS = ["desk", "board", "report", "archive", "themes", "checks"] as const;
export type FeaturePanel = (typeof FEATURE_PANELS)[number];

/** The verbs a feature can show (lib/world/verbs.ts has the words). */
export type FeatureVerb = "drop" | "view" | "readReport" | "past" | "checkLog";

export interface Feature {
  spot: HotspotId;
  panel: FeaturePanel;
  icon: string;
  label: { zh: string; en: string };
  hint: { zh: string; en: string };
  verb: FeatureVerb;
  /** Where its label floats in the room. */
  labelAt: { x: number; y: number; z: number };
}

export const FEATURES: readonly Feature[] = [
  {
    spot: "INBOX",
    panel: "desk",
    icon: "✉",
    label: { zh: "投递 → 前台", en: "Drop → reception" },
    hint: {
      zh: "投递 → 前台：去前台精灵那里的捷径。需求、给好大壮的留言、问进度，都在前台说。",
      en: "Drop → reception: a shortcut to the reception elf. Requests, messages for Hao Dazhuang and progress questions all go to her.",
    },
    verb: "drop",
    labelAt: { x: MAIL_SLOT.x, y: MAIL_SLOT.y + 0.55, z: 8.2 },
  },
  {
    spot: "BOARD",
    panel: "board",
    icon: "📌",
    label: { zh: "项目看板", en: "Project board" },
    hint: {
      zh: "查看项目看板：每个产品的每件需求走到了哪一步。",
      en: "View the project board: how far every request of every product has got.",
    },
    verb: "view",
    labelAt: { x: -2, y: 3.2, z: -7.7 },
  },
  {
    spot: "PRINTING_PRESS",
    panel: "report",
    icon: "📰",
    label: { zh: "印刷机", en: "Printing press" },
    hint: { zh: "看晨报：印刷机上是最新一期晨报。", en: "Read the report: the latest morning report is on the press." },
    verb: "readReport",
    labelAt: { x: 4, y: 1.6, z: -6.9 },
  },
  {
    spot: "ARCHIVE_SHELF",
    panel: "archive",
    icon: "📚",
    label: { zh: "档案架", en: "Archive shelf" },
    hint: {
      zh: "看往期：以前的晨报和做完的需求，可以搜索。",
      en: "See past issues: earlier morning reports and finished requests, searchable.",
    },
    verb: "past",
    labelAt: { x: -11.6, y: 2.1, z: -5.6 },
  },
  {
    spot: "CORKBOARD",
    panel: "themes",
    icon: "🧵",
    label: { zh: "分析墙", en: "Analysis wall" },
    hint: {
      zh: "查看分析墙：大家反馈的主题（按类型和产品），附原话和最新的洞察简报。",
      en: "View the analysis wall: the themes of everyone's feedback by kind and product, with quotes and the latest insight brief.",
    },
    verb: "view",
    labelAt: { x: -7.9, y: 1, z: -7.7 },
  },
  {
    spot: "INSPECTION",
    panel: "checks",
    icon: "🔍",
    label: { zh: "检查架", en: "Check rack" },
    hint: { zh: "看检查记录：最近每一处改动的检查结果。", en: "See the check log: the results of the latest checks on every change." },
    verb: "checkLog",
    labelAt: { x: 2.4, y: 1.6, z: 3.4 },
  },
];

/** The feature standing at a hotspot, or null for people and their desks. */
export function featureForSpot(spot: HotspotId): Feature | null {
  return FEATURES.find((feature) => feature.spot === spot) ?? null;
}

/** A feature's label line in the current UI language: icon and name. */
export function featureLabel(feature: Feature, locale: "zh" | "en"): string {
  return `${feature.icon} ${feature.label[locale]}`;
}
