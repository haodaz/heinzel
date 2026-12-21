// The things in the workshop that do something (每件家具都是一个功能入口): walking up and pressing E, or clicking
// them, opens what they are for. Each has a bilingual name (a small label over it in the room) and a hint shown
// when the pointer rests on it, so a first-time visitor understands what it is. Their spots (where they stand,
// where the visitor stands, their click box) are hotspots of the hall (lib/world/rooms/hall.ts).

import type { HotspotId } from "./layout";

/** What a feature opens: a panel over the room, or (the mail slot) its conversation with the request form. */
export const FEATURE_PANELS = ["message", "mailslot", "board", "report", "archive", "themes", "checks"] as const;
export type FeaturePanel = (typeof FEATURE_PANELS)[number];

export interface Feature {
  spot: HotspotId;
  panel: FeaturePanel;
  icon: string;
  label: { zh: string; en: string };
  hint: { zh: string; en: string };
  /** Where its label floats in the room. */
  labelAt: { x: number; y: number; z: number };
}

export const FEATURES: readonly Feature[] = [
  {
    spot: "BELL",
    panel: "message",
    icon: "🔔",
    label: { zh: "前台铃 · 找好大壮", en: "Reception bell" },
    hint: {
      zh: "找好大壮：给产品主创留言。新想法、问题、“请处理一下……”都行，不必属于哪个产品。",
      en: "Ring for Hao Dazhuang: leave the Product Creator a message. A new idea, a question, “please handle X”; it need not be about a product.",
    },
    labelAt: { x: -7.3, y: 1.45, z: 4.4 },
  },
  {
    spot: "INBOX",
    panel: "mailslot",
    icon: "✉",
    label: { zh: "信槽 · 投递需求", en: "Mail slot" },
    hint: { zh: "投递需求：写下要夜班做的事。", en: "Drop a request: write down what the night crew should do." },
    labelAt: { x: -11.7, y: 1.75, z: 3.4 },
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
    labelAt: { x: -2, y: 3.2, z: -7.7 },
  },
  {
    spot: "PRINTING_PRESS",
    panel: "report",
    icon: "📰",
    label: { zh: "印刷机 · 晨报", en: "Printing press" },
    hint: { zh: "印刷机：最新一期晨报。", en: "The printing press: the latest morning report." },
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
    labelAt: { x: -11.6, y: 2.1, z: -5.6 },
  },
  {
    spot: "CORKBOARD",
    panel: "themes",
    icon: "🧵",
    label: { zh: "软木板 · 主题", en: "Cork board" },
    hint: {
      zh: "老法师的软木板：到目前为止的主题，按类型和产品计数。",
      en: "The old analyst's cork board: the themes so far, counted by kind and product.",
    },
    labelAt: { x: -7.9, y: 1, z: -7.7 },
  },
  {
    spot: "INSPECTION",
    panel: "checks",
    icon: "🔍",
    label: { zh: "检查记录", en: "Check log" },
    hint: { zh: "检查站的记录板：最近的检查记录。", en: "The inspection log: the latest checks." },
    labelAt: { x: 1.2, y: 1.6, z: 3.4 },
  },
];

/** The feature standing at a hotspot, or null for people and their desks. */
export function featureForSpot(spot: HotspotId): Feature | null {
  return FEATURES.find((feature) => feature.spot === spot) ?? null;
}

/** A feature's label line: icon, Chinese name, English name. */
export function featureLabel(feature: Feature): string {
  return `${feature.icon} ${feature.label.zh} · ${feature.label.en}`;
}
