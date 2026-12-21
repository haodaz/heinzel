// Names for the avatar editor: each look, each swatch in both languages, and the eight turns of the rotate button
// (the sheets have five facings; the other three are side views mirrored).

import type { Locale } from "../i18n/locale";
import type { Facing, VisitorLook } from "./manifest";

export const LOOK_NAMES: Readonly<Record<VisitorLook, Record<Locale, string>>> = {
  visitor_1: { zh: "夜行者", en: "Night walker" },
  visitor_2: { zh: "麦田旅人", en: "Wheat wanderer" },
  visitor_3: { zh: "炉火学徒", en: "Ember apprentice" },
  visitor_4: { zh: "小龙人", en: "Dragonkin" },
};

const SWATCH_NAMES: Readonly<Record<string, string>> = {
  Chestnut: "栗棕",
  Raven: "鸦黑",
  Wheat: "麦金",
  Ember: "余烬红",
  Frost: "霜白",
  Moss: "苔绿",
  Rose: "玫瑰粉",
  Sky: "天蓝",
  Porcelain: "瓷白",
  Peach: "蜜桃",
  Honey: "蜂蜜",
  Tan: "小麦",
  Deep: "深棕",
  Emerald: "翡翠",
  Sapphire: "蓝宝石",
  Crimson: "绯红",
  Gold: "金色",
  Onyx: "玛瑙黑",
  Pearl: "珍珠",
  Forest: "森林绿",
  River: "河蓝",
  Plum: "梅紫",
  Saffron: "藏红",
  Teal: "青绿",
  Ash: "灰烬",
  Sand: "沙色",
};

/** A swatch's name in the UI language (the palette's English name when there is no Chinese one). */
export function swatchName(name: string, locale: Locale): string {
  return locale === "zh" ? (SWATCH_NAMES[name] ?? name) : name;
}

export interface Rotation {
  facing: Facing;
  mirror: boolean;
}

/** The rotate button's eight steps, turning the character all the way round. */
export const ROTATIONS: readonly Rotation[] = [
  { facing: "F", mirror: false },
  { facing: "FS", mirror: false },
  { facing: "S", mirror: false },
  { facing: "BS", mirror: false },
  { facing: "B", mirror: false },
  { facing: "BS", mirror: true },
  { facing: "S", mirror: true },
  { facing: "FS", mirror: true },
];
