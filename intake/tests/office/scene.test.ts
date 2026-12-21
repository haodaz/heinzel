import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  BACKGROUND_URL,
  CARD_URL,
  DEFAULT_SCENE,
  SCENE,
  bubbleAlign,
  cardAnchor,
  elfSpriteUrl,
  parseScene,
  pixelScale,
} from "@/lib/office/scene";
import { ELF_ROLES, STATION_IDS } from "@/lib/office/stations";

const shipped: unknown = JSON.parse(readFileSync(join(process.cwd(), "public/office/scene.json"), "utf8"));

describe("parseScene", () => {
  it("reads every station of the shipped scene.json as written", () => {
    const scene = parseScene(shipped);
    const raw = shipped as { stations: Record<string, unknown>; elfHeightPct: number };
    for (const id of STATION_IDS) {
      expect(scene.stations[id], id).toEqual(raw.stations[id]);
    }
    expect(scene.elfHeightPct).toBe(raw.elfHeightPct);
  });

  it("reads a scene from the artist's contract (no cardOffset)", () => {
    const stations = Object.fromEntries(STATION_IDS.map((id, index) => [id, { x: index * 10, y: 50 + index }]));
    const scene = parseScene({ stations, elfHeightPct: 20 });
    expect(scene.stations.checker).toEqual({ x: 30, y: 53 });
    expect(scene.elfHeightPct).toBe(20);
    expect(scene.cardOffset).toEqual(DEFAULT_SCENE.cardOffset);
  });

  it("falls back per field for missing or bad values", () => {
    const scene = parseScene({
      stations: { triage: { x: 12, y: 34 }, fixer: { x: 150, y: 10 }, checker: { x: "1", y: 2 }, analyst: null },
      elfHeightPct: -3,
      cardOffset: { x: 2 },
    });
    expect(scene.stations.triage).toEqual({ x: 12, y: 34 });
    expect(scene.stations.fixer).toEqual(DEFAULT_SCENE.stations.fixer);
    expect(scene.stations.checker).toEqual(DEFAULT_SCENE.stations.checker);
    expect(scene.stations.analyst).toEqual(DEFAULT_SCENE.stations.analyst);
    expect(scene.stations.inbox).toEqual(DEFAULT_SCENE.stations.inbox);
    expect(scene.elfHeightPct).toBe(DEFAULT_SCENE.elfHeightPct);
    expect(scene.cardOffset).toEqual(DEFAULT_SCENE.cardOffset);
  });

  it.each([null, undefined, 42, "scene", [], { stations: "nope" }])("uses the default layout for %j", (value) => {
    expect(parseScene(value)).toEqual(DEFAULT_SCENE);
  });
});

describe("SCENE", () => {
  it("is public/office/scene.json, read through parseScene", () => {
    expect(SCENE).toEqual(parseScene(shipped));
  });

  it("serves the art from the app itself, never a CDN", () => {
    for (const url of [BACKGROUND_URL, CARD_URL, elfSpriteUrl("triage", true)]) {
      expect(url.startsWith("/office/"), url).toBe(true);
    }
  });
});

describe("scene helpers", () => {
  it("names the sprite files by role and state", () => {
    expect(ELF_ROLES.map((role) => elfSpriteUrl(role, false))).toContain("/office/elves/triage-idle.png");
    expect(elfSpriteUrl("fixer", true)).toBe("/office/elves/fixer-work.png");
  });

  it("puts cards beside the elf at working stations and on the spot elsewhere", () => {
    const scene = { ...DEFAULT_SCENE, cardOffset: { x: 5, y: -4 } };
    expect(cardAnchor(scene, "fixer")).toEqual({ x: scene.stations.fixer.x + 5, y: scene.stations.fixer.y - 4 });
    expect(cardAnchor(scene, "inbox")).toEqual(scene.stations.inbox);
    expect(cardAnchor(scene, "creator")).toEqual(scene.stations.creator);
    const edge = { ...scene, stations: { ...scene.stations, reporter: { x: 98, y: 2 } } };
    expect(cardAnchor(edge, "reporter")).toEqual({ x: 100, y: 0 });
  });

  it("scales the 1x pixel art by a whole number, never below 1x", () => {
    expect(pixelScale(619, 16, 32)).toBe(3);
    expect(pixelScale(619, 16, 24)).toBe(4);
    expect(pixelScale(211, 16, 32)).toBe(1);
    expect(pixelScale(100, 5, 32)).toBe(1);
    expect(pixelScale(0, 16, 32)).toBe(1);
    expect(pixelScale(619, 16, 0)).toBe(1);
  });

  it("keeps bubbles inside the scene", () => {
    expect(bubbleAlign(10)).toBe("start");
    expect(bubbleAlign(50)).toBe("center");
    expect(bubbleAlign(90)).toBe("end");
  });
});
