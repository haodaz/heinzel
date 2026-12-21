// The prop catalogue: every piece of furniture the dollhouse can place, with its name, its footprint on the floor
// (world units, at rotation 0, facing +z), where it mounts (floor, wall or hanging) and whether people walk around
// it. Room layouts (lib/world/rooms/*.layout.json) list items by kind; the builder places them from here.
// The voxel builders are plain TypeScript (no three.js), so this stays testable.

import type { VoxelBuilder } from "../voxel/VoxelBuilder";
import * as P from "../world3d/props";
import * as Q from "../world3d/props2";
import * as Z from "../world3d/props4";

export type Mount = "floor" | "wall" | "hanging";

export interface CatalogueEntry {
  label: { zh: string; en: string };
  /** Footprint at rotation 0 (x by z), world units. */
  w: number;
  d: number;
  mount: Mount;
  /** Whether characters walk around it (rugs and things on walls do not block). */
  blocks: boolean;
  /** Allowed variants; the first is the default. */
  variants?: readonly string[];
  /** World units per mesher unit: 1 for the fine furniture, 2 for small accents drawn in whole voxels. */
  scale?: number;
  /** Glow strength of its emissive voxels. */
  glow?: number;
  /** Default height for wall and hanging pieces. */
  y?: number;
  build: (variant: string) => VoxelBuilder;
}

const RUGS: Record<string, [number, number]> = {
  medium: [2.6, 2],
  small: [1.8, 1.4],
  large: [3.6, 2.6],
  runner: [5.6, 1.4],
};

/** Each zone's own floor: shape or material, colour and size (world units). */
export const ZONE_FLOORS: Record<string, { kind: Z.FloorKind; colour?: string; w: number; d: number }> = {
  reception: { kind: "round", colour: "red", w: 4.4, d: 3.4 },
  runner: { kind: "runner", colour: "red", w: 1.2, d: 1.8 },
  workshop: { kind: "rect", colour: "ochre", w: 6.4, d: 4.4 },
  inspection: { kind: "oval", colour: "blue", w: 3.8, d: 3.6 },
  meeting: { kind: "herringbone", w: 5, d: 3.6 },
  analysis: { kind: "rect", colour: "plum", w: 5.6, d: 3.4 },
  report: { kind: "rect", colour: "green", w: 5, d: 3.4 },
  pantry: { kind: "tiles", w: 4.2, d: 3.2 },
  creator: { kind: "platform", w: 3.2, d: 2.8 },
  lounge: { kind: "round", colour: "blue", w: 3.8, d: 3.8 },
  bedroom: { kind: "oval", colour: "plum", w: 2.6, d: 2 },
};

const floor = (
  zh: string,
  en: string,
  w: number,
  d: number,
  build: (variant: string) => VoxelBuilder,
  extra: Partial<CatalogueEntry> = {},
): CatalogueEntry => ({ label: { zh, en }, w, d, mount: "floor", blocks: true, build, ...extra });

const onWall = (
  zh: string,
  en: string,
  w: number,
  d: number,
  y: number,
  build: (variant: string) => VoxelBuilder,
  extra: Partial<CatalogueEntry> = {},
): CatalogueEntry => ({ label: { zh, en }, w, d, mount: "wall", blocks: false, y, build, ...extra });

export const CATALOGUE = {
  // reception & triage
  receptionDesk: floor("前台柜台", "Reception desk", 2.4, 0.8, () => Q.receptionDesk(), { glow: 1.6 }),
  inboxStand: floor("收件盘", "In-tray", 0.8, 0.6, () => P.inboxStand()),
  pigeonholes: floor("分拣柜", "Pigeonhole cabinet", 1.8, 1, () => P.pigeonholeDesk()),
  coatStand: floor("衣帽架", "Coat stand", 0.45, 0.45, () => Q.coatStand()),
  bellStand: floor("前台铃", "Reception bell", 0.4, 0.4, () => Q.bellStand()),
  bench: floor("长椅", "Bench", 1.4, 0.45, () => Q.bench()),
  // fixer
  workbench: floor("工作台", "Workbench", 2.2, 0.9, () => P.workbench(), { glow: 1.6 }),
  toolWall: floor("工具墙", "Tool wall", 2.2, 0.25, () => Q.toolWall()),
  crate: floor("零件箱", "Crate of parts", 0.6, 0.6, (v) => Q.crate(v), {
    variants: ["gears", "scrolls", "crystals"],
    glow: 1.6,
  }),
  gearPile: floor("齿轮堆", "Pile of gears", 0.5, 0.5, () => Q.gearPile(), { blocks: false }),
  wheelbarrow: floor("小推车", "Wheelbarrow of parchment", 0.9, 0.5, () => Q.wheelbarrow()),
  ladder: floor("小梯子", "Elf ladder", 0.45, 0.4, () => Q.ladder()),
  // checker
  inspectionStand: floor("放大镜台", "Magnifier stand", 1.1, 0.6, () => P.inspectionStand(), { glow: 1.4 }),
  checklistBoard: floor("清单板", "Checklist board", 0.8, 0.31, () => Q.checklistBoard()),
  labTable: floor("实验桌", "Lab table", 1.2, 0.6, () => Q.labTable(), { glow: 1.8 }),
  // analyst
  corkBoard: onWall("软木板", "Cork board", 2.2, 0.1, 1.15, () => P.corkBoard()),
  scrollDesk: floor("卷轴桌", "Desk of scrolls", 1.6, 0.8, () => Q.scrollDesk(), { glow: 1.6 }),
  starGlobe: floor("星象仪", "Star globe", 0.6, 0.6, () => Q.starGlobe(), { glow: 1.8 }),
  mapChest: floor("地图柜", "Map chest", 2, 0.6, () => P.mapChest()),
  // reporter
  writingDesk: floor("写字台", "Writing desk", 1.8, 0.7, () => P.writingDesk(), { glow: 1.6 }),
  printingPress: floor("印刷机", "Printing press", 1.2, 0.8, () => Q.printingPress()),
  newspapers: floor("报纸堆", "Newspaper stacks", 0.55, 0.4, () => Q.newspaperStack()),
  // meeting
  meetingTable: floor("会议桌", "Meeting table", 3, 1.3, () => Q.meetingTable(), { glow: 1.6 }),
  chair: floor("椅子", "Chair", 0.45, 0.45, (v) => Q.chair(v), { variants: ["red", "blue", "green"] }),
  partitionShelf: floor("矮隔断书架", "Low partition shelf", 2, 0.35, () => Q.partitionShelf()),
  // pantry
  kitchenCounter: floor("茶水台", "Kitchen counter", 2.4, 0.6, () => P.kitchenCounter()),
  stove: floor("小火炉", "Stove", 0.9, 0.7, () => P.stove(), { glow: 1.8 }),
  dragon: floor("小龙", "Sleeping baby dragon", 0.8, 0.55, () => P.dragon()),
  // lounge
  sofa: floor("沙发", "Sofa", 1.8, 0.8, () => Q.sofa()),
  coffeeTable: floor("茶几", "Coffee table", 0.8, 0.8, () => Q.coffeeTable()),
  armchair: floor("扶手椅", "Armchair", 0.9, 0.85, () => P.armchair()),
  bookshelf: floor("书架", "Bookshelf", 1.2, 0.4, () => P.bookshelf()),
  floorLamp: floor("落地灯", "Floor lamp", 0.4, 0.4, () => P.floorLamp(), { glow: 1.6 }),
  plant: floor("盆栽", "Potted plant", 0.7, 0.7, () => P.plant()),
  rug: floor("地毯", "Rug", 2.6, 2, (v) => P.rug(...(RUGS[v] ?? RUGS.medium)), {
    blocks: false,
    variants: Object.keys(RUGS),
  }),
  // zoning: each zone's floor, dividers and details (lib/world3d/props4.ts)
  zoneFloor: floor("区域地面", "Zone floor", 4, 3, (variantName) => {
    const spec = ZONE_FLOORS[variantName] ?? ZONE_FLOORS.reception;
    return Z.floorPatch(spec.kind, spec.w, spec.d, spec.colour);
  }, { blocks: false, scale: 2, variants: Object.keys(ZONE_FLOORS) }),
  halfWall2: floor("矮墙花槽 2", "Half wall with plants, 2", 2, 0.3, () => Z.halfWall(2), { scale: 2 }),
  halfWall3: floor("矮墙花槽 3", "Half wall with plants, 3", 3, 0.3, () => Z.halfWall(3), { scale: 2 }),
  glassPartition2: floor("玻璃隔断 2", "Glass partition, 2", 2, 0.12, () => Z.glassPartition(2), { scale: 2 }),
  glassPartition3: floor("玻璃隔断 3", "Glass partition, 3", 3, 0.12, () => Z.glassPartition(3), { scale: 2 }),
  railing2: floor("木栏杆 2", "Railing, 2", 2, 0.12, () => Z.railing(2), { scale: 2 }),
  railing3: floor("木栏杆 3", "Railing, 3", 3, 0.12, () => Z.railing(3), { scale: 2 }),
  archFrame: floor("拱门", "Archway", 2, 0.25, () => Z.archFrame(2), { scale: 2, blocks: false, glow: 1.5 }),
  umbrellaStand: floor("伞桶", "Umbrella stand", 0.4, 0.4, () => Z.umbrellaStand(), { scale: 2 }),
  vise: onWall("台钳", "Bench vise", 0.5, 0.4, 0.92, () => Z.vise(), { scale: 2 }),
  kettleAndMugs: onWall("水壶和杯子", "Kettle and mugs", 0.75, 0.4, 0.95, () => Z.kettleAndMugs(), { scale: 2 }),
  breadBasket: onWall("面包篮", "Bread basket", 0.5, 0.4, 0.95, () => Z.breadBasket(), { scale: 2 }),
  scrollRack: floor("卷轴架", "Scroll rack", 0.9, 0.4, () => Z.scrollRack(), { scale: 2 }),
  mugRack: onWall("杯架", "Mug rack", 0.9, 0.2, 1.45, () => Z.mugRack(), { scale: 2 }),
  pendantLamp: {
    label: { zh: "吊灯", en: "Pendant lamp" },
    w: 0.56,
    d: 0.56,
    mount: "hanging",
    blocks: false,
    scale: 2,
    glow: 2,
    y: 1.9,
    build: () => Z.pendantLamp(18),
  },
  lanternCluster: {
    label: { zh: "灯笼串", en: "Lantern cluster" },
    w: 0.94,
    d: 0.44,
    mount: "hanging",
    blocks: false,
    scale: 2,
    glow: 1.9,
    y: 1.95,
    build: () => Z.lanternCluster(),
  },
  // the Product Creator
  creatorDesk: floor("主创书桌", "The Product Creator's desk", 1.6, 0.8, () => P.creatorDesk(), { glow: 1.6 }),
  bed: floor("床", "Patchwork bed", 1.4, 2.2, () => P.bed()),
  bedsideTable: floor("床头柜", "Bedside table", 0.55, 0.5, () => P.bedsideTable()),
  fox: floor("小狐狸", "Sleeping fox", 0.7, 0.55, () => P.fox(), { blocks: false }),
  // fantasy touches
  mushrooms: floor("发光蘑菇", "Glowing mushrooms", 0.8, 0.8, () => P.mushrooms(), { glow: 1.8 }),
  crystals: floor("水晶簇", "Crystal cluster", 0.6, 0.6, () => P.crystalCluster(), { glow: 1.8 }),
  // on the walls
  hangingHerbs: onWall("干草药", "Hanging herbs", 0.9, 0.13, 1.75, () => Q.hangingHerbs()),
  cuckooClock: onWall("布谷鸟钟", "Cuckoo clock", 0.5, 0.19, 1.6, () => Q.cuckooClock(), { glow: 1.4 }),
  capHooks: onWall("小红帽挂钩", "Hooks with red caps", 1, 0.22, 1.25, () => Q.capHooks()),
  pictureFrame: onWall("画框", "Picture frame", 0.7, 0.1, 1.9, (v) => Q.pictureFrame(v), {
    variants: ["moon", "portrait", "map"],
  }),
  wallShelf: onWall("墙架", "Wall shelf", 1.1, 0.31, 1.7, () => Q.wallShelf(), { glow: 1.4 }),
  lantern: onWall("壁灯", "Wall lantern", 0.375, 0.31, 1.75, () => P.lantern(), { scale: 2, glow: 1.6 }),
  owl: onWall("猫头鹰", "Owl", 0.5, 0.45, 2.3, () => P.owl()),
  jadeRabbit: onWall("玉兔", "Jade rabbit", 0.44, 0.38, 1.3, () => P.jadeRabbit(), { scale: 2, glow: 0.9 }),
  // hanging from the beams
  hangingLantern: {
    label: { zh: "吊灯", en: "Hanging lantern" },
    w: 0.44,
    d: 0.44,
    mount: "hanging",
    blocks: false,
    scale: 2,
    glow: 1.8,
    y: 2,
    build: () => Q.hangingLantern(14),
  },
  hangingStar: {
    label: { zh: "小星星", en: "Hanging star" },
    w: 0.31,
    d: 0.06,
    mount: "hanging",
    blocks: false,
    scale: 2,
    glow: 1.8,
    y: 2.2,
    variants: ["10", "6", "12", "8"],
    build: (v: string) => P.hangingStar(Number(v) || 8),
  },
} satisfies Record<string, CatalogueEntry>;

export type PropKind = keyof typeof CATALOGUE;

export const PROP_KINDS = Object.keys(CATALOGUE) as PropKind[];

export function isPropKind(value: unknown): value is PropKind {
  return typeof value === "string" && Object.hasOwn(CATALOGUE, value);
}

export function catalogueEntry(kind: PropKind): CatalogueEntry {
  return CATALOGUE[kind];
}

/** A kind's variant, or its default when none (or an unknown one) is asked for. */
export function variantOf(kind: PropKind, variant: string | undefined): string {
  const variants = catalogueEntry(kind).variants;
  if (!variants || variants.length === 0) return "";
  return variant !== undefined && variants.includes(variant) ? variant : variants[0];
}
