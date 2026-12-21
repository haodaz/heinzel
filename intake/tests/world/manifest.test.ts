import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CHARACTER_IDS,
  FACINGS,
  PORTRAIT_ROLES,
  clipRange,
  isVisitorLook,
  parseSheet,
  CARD_URL,
  portraitUrl,
  sheetBase,
} from "@/lib/world/manifest";

// Tests run from the intake directory (vitest's root); jsdom gives import.meta.url an http scheme.
const publicDir = resolve(process.cwd(), "public");

describe("art manifest", () => {
  it("has eleven characters: five crew, the Product Creator, four visitor looks and 好大壮 walking in person", () => {
    expect(CHARACTER_IDS).toEqual([
      "triage",
      "fixer",
      "checker",
      "analyst",
      "reporter",
      "creator",
      "visitor_1",
      "visitor_2",
      "visitor_3",
      "visitor_4",
      "haodazhuang",
    ]);
  });

  it("points at the art-contract paths", () => {
    expect(sheetBase("triage")).toBe("/world/sprites/triage");
    expect(sheetBase("visitor_3")).toBe("/world/sprites/visitor_3");
    expect(portraitUrl("analyst")).toBe("/world/portraits/analyst.png");
    expect(CARD_URL).toBe("/world/card.png");
  });

  it("ships every sheet it points at, each a valid sheet of 128 × 104 frames with all ten clips", () => {
    for (const base of CHARACTER_IDS.map((id) => sheetBase(id))) {
      expect(existsSync(`${publicDir}${base}.png`)).toBe(true);
      const sheet = parseSheet(JSON.parse(readFileSync(`${publicDir}${base}.json`, "utf8")));
      expect(sheet).not.toBeNull();
      expect(sheet?.frames.every((frame) => frame.w === 128 && frame.h === 104)).toBe(true);
      for (const facing of FACINGS) {
        expect(sheet?.tags.has(`Idle_${facing}`)).toBe(true);
        expect(sheet?.tags.has(`Run_${facing}`)).toBe(true);
      }
    }
  });

  it("ships every portrait and the card it points at", () => {
    for (const url of [...PORTRAIT_ROLES.map((role) => portraitUrl(role)), CARD_URL]) {
      expect(existsSync(`${publicDir}${url}`)).toBe(true);
    }
  });

  it("recognises visitor looks", () => {
    expect(isVisitorLook("visitor_2")).toBe(true);
    expect(isVisitorLook("triage")).toBe(false);
    expect(isVisitorLook(null)).toBe(false);
  });
});

describe("sheet reading", () => {
  const json = {
    frames: {
      a: { frame: { x: 0, y: 0, w: 10, h: 12 } },
      b: { frame: { x: 10, y: 0, w: 10, h: 12 } },
      c: { frame: { x: 20, y: 0, w: 10, h: 12 } },
    },
    meta: {
      size: { w: 30, h: 12 },
      frameTags: [
        { name: "Idle_F", from: 0, to: 1 },
        { name: "Run_S", from: 2, to: 9 },
      ],
    },
  };

  it("keeps frames in file order and clamps tags to the frames there are", () => {
    const sheet = parseSheet(json);
    expect(sheet?.frames[2]).toEqual({ x: 20, y: 0, w: 10, h: 12 });
    expect(sheet?.tags.get("Run_S")).toEqual([2, 2]);
    expect(sheet?.width).toBe(30);
  });

  it("falls back from a missing clip to that facing's idle, then the front idle", () => {
    const sheet = parseSheet(json);
    if (!sheet) throw new Error("sheet");
    expect(clipRange(sheet, true, "S")).toEqual([2, 2]);
    expect(clipRange(sheet, true, "B")).toEqual([0, 1]);
    expect(clipRange(sheet, false, "FS")).toEqual([0, 1]);
  });

  it.each([null, 3, {}, { frames: {}, meta: { size: { w: 1, h: 1 } } }, { frames: { a: { frame: { x: 0 } } }, meta: {} }])(
    "rejects %j",
    (value) => {
      expect(parseSheet(value)).toBeNull();
    },
  );
});
