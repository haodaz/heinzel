// The things in the workshop that do something (每件家具都是一个功能入口): walking up and pressing E, or clicking
// them, opens what they are for. Each has a name in both languages (a small label over it in the room, shown in the
// current UI language), a hint shown when the pointer rests on it, and the verb of the floating prompt ("投递 E").
// Their spots (where they stand, where the visitor stands, their click box) are hotspots of the hall
// (lib/world/rooms/hall.ts).

import type { HotspotId } from "./layout";
import { MAIL_SLOT } from "./rooms/hall";

/** What a feature opens: a panel over the room, or (the mail slot) its conversation with the request form. */
export const FEATURE_PANELS = ["message", "mailslot", "board", "report", "archive", "themes", "checks"] as const;
export type FeaturePanel = (typeof FEATURE_PANELS)[number];

/** The verbs a feature can show (lib/world/verbs.ts has the words). */
export type FeatureVerb = "drop" | "ring" | "view" | "readReport" | "checkLog";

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
    spot: "BELL",
    panel: "message",
    icon: "🔔",
    label: { zh: "前台铃", en: "Reception bell" },
    hint: {
      zh: "摇铃找好大壮：给产品主创留言。新想法、问题、“请处理一下……”都行，不必属于哪个产品。她醒来会看到。",
      en: "Ring for Hao Dazhuang: leave the Product Creator a message. A new idea, a question, “please handle X”; it need not be about a product. She sees it when she wakes.",
    },
    verb: "ring",
    labelAt: { x: 0.6, y: 1.45, z: 4.2 },
  },
  {
    spot: "INBOX",
    panel: "mailslot",
    icon: "✉",
    label: { zh: "信槽", en: "Mail slot" },
    hint: { zh: "投递需求：写下要夜班做的事。", en: "Drop a request: write down what the night crew should do." },
    verb: "drop",
    labelAt: { x: MAIL_SLOT.x, y: MAIL_SLOT.y + 0.55, z: 8.2 },
  },
  {
    spot: "BOARD",
    panel: "board",
    icon: "📌",
    label: { zh: "看板墙", en: "Project board" },
    hint: {
      zh: "看板墙：每个产品的每件需求走到了哪一步。",
      en: "The project board: how far every request of every product has got.",
    },
    verb: "view",
    labelAt: { x: -2, y: 3.2, z: -7.7 },
  },
  {
    spot: "PRINTING_PRESS",
    panel: "report",
    icon: "📰",
    label: { zh: "印刷机 · 晨报", en: "Printing press" },
    hint: { zh: "印刷机：最新一期晨报。", en: "The printing press: the latest morning report." },
    verb: "readReport",
    labelAt: { x: 4, y: 1.6, z: -6.9 },
  },
  {
    spot: "ARCHIVE_SHELF",
    panel: "archive",
    icon: "📚",
    label: { zh: "档案架", en: "Archive shelf" },
    hint: {
      zh: "档案架：往期晨报和已完成的需求，可以搜索。",
      en: "The archive shelf: past morning reports and finished requests, searchable.",
    },
    verb: "view",
    labelAt: { x: -11.6, y: 2.1, z: -5.6 },
  },
  {
    spot: "CORKBOARD",
    panel: "themes",
    icon: "🧵",
    label: { zh: "分析墙 · 主题", en: "Analysis wall" },
    hint: {
      zh: "分析墙：老法师把大家的反馈按类型和产品归成主题，附上原话和最新的洞察简报。",
      en: "The analysis wall: the old analyst's themes of everyone's feedback by kind and product, with quotes and the latest insight brief.",
    },
    verb: "view",
    labelAt: { x: -7.9, y: 1, z: -7.7 },
  },
  {
    spot: "INSPECTION",
    panel: "checks",
    icon: "🔍",
    label: { zh: "检查记录", en: "Check log" },
    hint: { zh: "检查站的记录板：最近的检查记录。", en: "The inspection log: the latest checks." },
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
