// The magic of the original painting: small creatures living in the workshop, each with an idle loop in the engine
// and one line when clicked. Pure data (positions, lines in both languages), so their spots are tested to stay out
// of the walk paths.

import type { Box, Point } from "./layout-types";

export const CREATURE_IDS = ["dragon", "fox", "owl", "rabbit"] as const;
export type CreatureId = (typeof CREATURE_IDS)[number];

export interface Text {
  zh: string;
  en: string;
}

export interface Creature {
  id: CreatureId;
  name: Text;
  /** What it says when clicked. */
  line: Text;
  /** Where it is (the fox: where it starts, curled up in the lounge). */
  at: Point;
  /** Height of its feet above the floor (on the stove, the shelf, the window sill). */
  y: number;
  /** Where the visitor stands to hear it. */
  stand: Point;
}

/** The fox spirit's two favourite spots: it trots between them and curls up at each. */
export const FOX_SPOTS: readonly Point[] = [
  { x: 6.9, z: 7.2 },
  { x: 16.3, z: -4.6 },
];

export const CREATURES: readonly Creature[] = [
  {
    id: "dragon",
    name: { zh: "小火龙", en: "Baby dragon" },
    line: {
      zh: "呼……噗。（小火龙在炉子上睡得正香）",
      en: "Snore... puff. (The baby dragon is sound asleep on the stove.)",
    },
    at: { x: 8.95, z: -7.45 },
    y: 0.97,
    stand: { x: 8.9, z: -6.6 },
  },
  {
    id: "fox",
    name: { zh: "双尾白狐", en: "Two-tailed fox spirit" },
    line: {
      zh: "双尾狐狸甩了甩尾巴，又闭上了眼睛。",
      en: "The two-tailed fox swishes its tails and closes its eyes again.",
    },
    at: FOX_SPOTS[0],
    y: 0,
    stand: { x: 6.9, z: 6.4 },
  },
  {
    id: "owl",
    name: { zh: "眼镜猫头鹰", en: "Spectacled owl" },
    line: {
      zh: "咕——（戴眼镜的猫头鹰正盯着分析墙）",
      en: "Hoo — (the bespectacled owl is studying the analysis wall)",
    },
    at: { x: -5, z: -7.78 },
    y: 2.15,
    stand: { x: -4.4, z: -6.9 },
  },
  {
    id: "rabbit",
    name: { zh: "玉兔", en: "Jade moon rabbit" },
    line: {
      zh: "玉兔抬头看着月亮。",
      en: "The jade rabbit looks up at the moon.",
    },
    at: { x: 2.35, z: -7.82 },
    y: 1.22,
    stand: { x: 2.9, z: -7.25 },
  },
];

export function creature(id: CreatureId): Creature {
  const found = CREATURES.find((c) => c.id === id);
  if (!found) throw new Error(`Unknown creature ${id}`);
  return found;
}

export function isCreatureId(value: unknown): value is CreatureId {
  return typeof value === "string" && (CREATURE_IDS as readonly string[]).includes(value);
}

/** The glowing touches (no line, no walking): blue mushrooms by the porch, crystals, sparkles by the analysis wall. */
export const MUSHROOM_SPOTS: readonly Point[] = [
  { x: -3.1, z: 10.3 },
  { x: 1.1, z: 10.3 },
];
export const CRYSTAL_SPOTS: readonly { x: number; z: number; y: number }[] = [
  { x: -11.4, z: -2.9, y: 0 },
  { x: 9.55, z: 1.2, y: 0 },
];
export const SPARKLES_AT = { x: -7.2, y: 1.9, z: -7.4 } as const;

/** Floor footprints of the glowing touches inside the hall, so nobody walks through them. */
export const FANTASY_BLOCKERS: readonly Box[] = CRYSTAL_SPOTS.map((spot) => ({
  x0: spot.x - 0.3,
  z0: spot.z - 0.3,
  x1: spot.x + 0.3,
  z1: spot.z + 0.3,
}));
