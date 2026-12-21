// Every art file the 3D workshop uses, in one place: swapping placeholder art for the final art is one change here.
//
// Sprite sheets use Life RPG's format: <id>.png plus <id>.json with `frames` (in order) and `meta.frameTags`
// named Idle_<dir> / Run_<dir> for the facings F, FS, S, BS, B (left-facing views are the side views mirrored).
// Portraits are half-body cut-outs shown in the dialogue box.

/** The crew at the five working stations. */
export const CREW_IDS = ["triage", "fixer", "checker", "analyst", "reporter"] as const;
export type CrewId = (typeof CREW_IDS)[number];

/** The looks a visitor can pick; the choice is remembered on the device. */
export const VISITOR_LOOKS = ["visitor_1", "visitor_2", "visitor_3", "visitor_4"] as const;
export type VisitorLook = (typeof VISITOR_LOOKS)[number];

/** The owner's own walking sheet: 好大壮 in person, used for her account instead of a visitor look. */
export const OWNER_SHEET = "haodazhuang" as const;

/** What the visitor walks as: a visitor look, or 好大壮 herself for the owner's account. */
export type AvatarSheet = VisitorLook | typeof OWNER_SHEET;

export const CHARACTER_IDS = [...CREW_IDS, "creator", ...VISITOR_LOOKS, OWNER_SHEET] as const;
export type CharacterId = (typeof CHARACTER_IDS)[number];

/** Who has a portrait in the dialogue box. */
export const PORTRAIT_ROLES = [...CREW_IDS, "creator"] as const;
export type PortraitRole = (typeof PORTRAIT_ROLES)[number];

/** Where the art lives under public/ (the art contract). */
export const SPRITE_DIR = "/world/sprites";
export const PORTRAIT_DIR = "/world/portraits";
/** The request card: one parchment card per request, drawn on the cards in the room. */
export const CARD_URL = "/world/card.png";

/** A sheet's base URL without extension: add ".png" and ".json". */
export function sheetBase(id: CharacterId): string {
  return `${SPRITE_DIR}/${id}`;
}

/** The 需求精灵 (Requirements elf), who runs the request desk (/desk): her portrait on the header and her chat bubbles. */
export const REQUIREMENTS_PORTRAIT_URL = `${PORTRAIT_DIR}/requirements.png`;

/** The half-body portrait shown in the dialogue box. */
export function portraitUrl(role: PortraitRole): string {
  return `${PORTRAIT_DIR}/${role}.png`;
}

/** The portrait for a speaker; 好大壮's follows her state (asleep, or working at her laptop). */
export function portraitFor(role: PortraitRole, creatorAwake: boolean): string {
  return role === "creator" ? creatorPortraitUrl(creatorAwake) : portraitUrl(role);
}

/** 好大壮's portrait for her state: asleep, or working at her laptop. */
export function creatorPortraitUrl(awake: boolean): string {
  return `${PORTRAIT_DIR}/creator-${awake ? "working" : "asleep"}.png`;
}

/** Her own world sheets: seated at her desk typing (Idle_Work / Run_Work) and asleep under the quilt (Idle_Sleep / Run_Sleep). */
export const CREATOR_SHEETS = { work: `${SPRITE_DIR}/creator_work`, sleep: `${SPRITE_DIR}/creator_sleep` } as const;

/** The pixel creatures (Life RPG sheets with Idle_Loop / Run_Loop), see public/world/creatures/manifest.json. */
export const CREATURE_DIR = "/world/creatures";
export const CREATURE_SHEETS = { dragon: "dragon", fox: "fox-idle", owl: "owl", rabbit: "rabbit" } as const;
export type CreatureSheetId = keyof typeof CREATURE_SHEETS;

export function creatureSheetBase(id: CreatureSheetId): string {
  return `${CREATURE_DIR}/${CREATURE_SHEETS[id]}`;
}

export function isVisitorLook(value: unknown): value is VisitorLook {
  return typeof value === "string" && (VISITOR_LOOKS as readonly string[]).includes(value);
}

/** The five facings of a sheet; left is the side views mirrored. */
export const FACINGS = ["F", "FS", "S", "BS", "B"] as const;
export type Facing = (typeof FACINGS)[number];

export interface SheetFrame {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SheetData {
  frames: SheetFrame[];
  tags: Map<string, [number, number]>;
  width: number;
  height: number;
}

/** Reads a sheet's JSON (frames in file order, frameTags by name); returns null when it is not a sheet. */
export function parseSheet(json: unknown): SheetData | null {
  if (typeof json !== "object" || json === null) {
    return null;
  }
  const { frames, meta } = json as { frames?: unknown; meta?: unknown };
  if (typeof frames !== "object" || frames === null || typeof meta !== "object" || meta === null) {
    return null;
  }
  const rects: SheetFrame[] = [];
  for (const entry of Object.values(frames as Record<string, unknown>)) {
    const frame = (entry as { frame?: Partial<SheetFrame> } | null)?.frame;
    if (!frame || ![frame.x, frame.y, frame.w, frame.h].every((n) => typeof n === "number" && Number.isFinite(n))) {
      return null;
    }
    rects.push({ x: frame.x as number, y: frame.y as number, w: frame.w as number, h: frame.h as number });
  }
  const { size, frameTags } = meta as { size?: { w?: unknown; h?: unknown }; frameTags?: unknown };
  if (rects.length === 0 || typeof size?.w !== "number" || typeof size?.h !== "number") {
    return null;
  }
  const tags = new Map<string, [number, number]>();
  if (Array.isArray(frameTags)) {
    for (const tag of frameTags as { name?: unknown; from?: unknown; to?: unknown }[]) {
      if (typeof tag?.name === "string" && typeof tag.from === "number" && typeof tag.to === "number") {
        const from = Math.max(0, Math.min(rects.length - 1, tag.from));
        tags.set(tag.name, [from, Math.max(from, Math.min(rects.length - 1, tag.to))]);
      }
    }
  }
  return { frames: rects, tags, width: size.w, height: size.h };
}

/** The frame range for a clip, falling back to the idle of that facing, then the front idle, then frame 0. */
export function clipRange(sheet: SheetData, running: boolean, facing: Facing): [number, number] {
  return (
    sheet.tags.get(`${running ? "Run" : "Idle"}_${facing}`) ??
    sheet.tags.get(`Idle_${facing}`) ??
    sheet.tags.get("Idle_F") ?? [0, 0]
  );
}
