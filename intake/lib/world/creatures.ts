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
      zh: "呼噜……谁呀？我在炉子上给茶壶保温呢……再睡五分钟……",
      en: "Snrk… who's there? I'm keeping the teapot warm on the stove… five more minutes…",
    },
    at: { x: 8.95, z: -7.45 },
    y: 0.97,
    stand: { x: 8.9, z: -6.6 },
  },
  {
    id: "fox",
    name: { zh: "双尾白狐", en: "Two-tailed fox spirit" },
    line: {
      zh: "嘘，我在巡夜。好大壮睡着的时候，我替她守着卧室门。",
      en: "Shh, I'm on night watch. While Hao Dazhuang sleeps, I guard her bedroom door.",
    },
    at: FOX_SPOTS[0],
    y: 0,
    stand: { x: 6.9, z: 6.4 },
  },
  {
    id: "owl",
    name: { zh: "眼镜猫头鹰", en: "Spectacled owl" },
    line: {
      zh: "咕咕。我数过了：今晚每一张卡片都有精灵在管。",
      en: "Hoo-hoo. I've counted: every card tonight has an elf looking after it.",
    },
    at: { x: -5, z: -7.78 },
    y: 2.15,
    stand: { x: -4.4, z: -6.9 },
  },
  {
    id: "rabbit",
    name: { zh: "玉兔", en: "Jade moon rabbit" },
    line: {
      zh: "我从月亮上下来，坐在圆窗上看夜班干活。月光够亮，精灵们能省几根蜡烛。",
      en: "I came down from the moon to watch the night shift from this round window. The moonlight saves the elves a few candles.",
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
