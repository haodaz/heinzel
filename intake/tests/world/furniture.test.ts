import { describe, expect, it } from "vitest";
import { CATALOGUE, PROP_KINDS, isPropKind, variantOf, type CatalogueEntry } from "@/lib/world/catalogue";
import {
  itemAt,
  itemFootprint,
  layoutBlockers,
  layoutPlacements,
  layoutToJson,
  parseLayout,
  snap,
} from "@/lib/world/furniture";
import { labelOpacity, labelScreen, labelText } from "@/lib/world/labels";
import { HALL_FOOTPRINT, HALL_LAYOUT, HALL_SIGNS } from "@/lib/world/rooms/hall";
import { BEDROOM_LAYOUT, HALLWAY_LAYOUT } from "@/lib/world/rooms/others";

const room = { x0: 0, z0: 0, x1: 10, z1: 10 };

describe("prop catalogue", () => {
  it("has a bilingual name, a footprint and a mount for every kind", () => {
    for (const kind of PROP_KINDS) {
      const entry = CATALOGUE[kind];
      expect(entry.label.zh, kind).toBeTruthy();
      expect(entry.label.en, kind).toBeTruthy();
      expect(entry.w, kind).toBeGreaterThan(0);
      expect(entry.d, kind).toBeGreaterThan(0);
      expect(["floor", "wall", "hanging"]).toContain(entry.mount);
    }
  });

  it("builds every kind and variant as a voxel grid", () => {
    for (const kind of PROP_KINDS) {
      const entry: CatalogueEntry = CATALOGUE[kind];
      for (const variant of entry.variants ?? [""]) {
        const grid = entry.build(variant);
        expect(grid.voxels.some((v) => v !== 0), `${kind} ${variant}`).toBe(true);
      }
    }
  });

  it("knows its kinds and falls back to the default variant", () => {
    expect(isPropKind("sofa")).toBe(true);
    expect(isPropKind("toString")).toBe(false);
    expect(variantOf("chair", "blue")).toBe("blue");
    expect(variantOf("chair", "purple")).toBe("red");
    expect(variantOf("sofa", "blue")).toBe("");
  });
});

describe("room layouts", () => {
  it("reads items, dropping bad ones with a reason and fixing bad rotations and variants", () => {
    const { items, problems } = parseLayout(
      {
        items: [
          { kind: "sofa", x: 2, z: 3 },
          { kind: "chair", x: 4, z: 4, rotation: 2, variant: "green" },
          { kind: "chair", x: 5, z: 5, rotation: 7, variant: "purple" },
          { kind: "spaceship", x: 1, z: 1 },
          { kind: "sofa", x: "2", z: 3 },
          { kind: "sofa", x: 20, z: 3 },
          null,
        ],
      },
      room,
    );
    expect(items.map((i) => [i.kind, i.rotation, i.variant])).toEqual([
      ["sofa", 0, ""],
      ["chair", 2, "green"],
      ["chair", 0, "red"],
    ]);
    expect(problems).toHaveLength(6);
    expect(parseLayout("nope").problems).toHaveLength(1);
    expect(parseLayout([{ kind: "plant", x: 1, z: 1 }]).items).toHaveLength(1);
  });

  it("puts wall pieces at their default height and keeps an explicit one", () => {
    const { items } = parseLayout([
      { kind: "cuckooClock", x: 1, z: 0 },
      { kind: "owl", x: 1, z: 0, y: 2.15 },
    ]);
    expect(items[0].y).toBe(CATALOGUE.cuckooClock.y);
    expect(items[1].y).toBe(2.15);
  });

  it("turns footprints with the item and blocks only floor pieces that block", () => {
    const [desk, turned, rug, clock] = parseLayout([
      { kind: "receptionDesk", x: 5, z: 5 },
      { kind: "receptionDesk", x: 5, z: 5, rotation: 1 },
      { kind: "rug", x: 5, z: 5 },
      { kind: "cuckooClock", x: 5, z: 0 },
    ]).items;
    expect(itemFootprint(desk)).toEqual({ x0: 3.8, z0: 4.6, x1: 6.2, z1: 5.4 });
    expect(itemFootprint(turned)).toEqual({ x0: 4.6, z0: 3.8, x1: 5.4, z1: 6.2 });
    expect(layoutBlockers([desk, rug, clock])).toHaveLength(1);
    expect(layoutPlacements([turned])[0].rotY).toBeCloseTo(Math.PI / 2);
  });

  it("finds the topmost item under a point", () => {
    const { items } = parseLayout([
      { kind: "rug", x: 5, z: 5 },
      { kind: "chair", x: 5, z: 5 },
    ]);
    expect(itemAt(items, 5, 5)).toBe(1);
    expect(itemAt(items, 6, 5)).toBe(0);
    expect(itemAt(items, 0, 0)).toBe(-1);
  });

  it("writes the JSON back so it reads the same, on the grid and without defaults", () => {
    const { items } = parseLayout([
      { kind: "chair", x: 1.234, z: 2.01, rotation: 3, variant: "blue" },
      { kind: "sofa", x: 4, z: 4 },
    ]);
    const json = layoutToJson(items);
    expect(json).toContain('{"kind":"chair","x":1.25,"z":2,"rotation":3,"variant":"blue"}');
    expect(json).toContain('{"kind":"sofa","x":4,"z":4}');
    const again = parseLayout(JSON.parse(json));
    expect(again.problems).toEqual([]);
    expect(again.items.map((i) => i.kind)).toEqual(["chair", "sofa"]);
    expect(snap(0.074)).toBeCloseTo(0.05);
  });

  it("ships default layouts that read without a single problem", () => {
    expect(HALL_LAYOUT.problems).toEqual([]);
    expect(HALLWAY_LAYOUT.problems).toEqual([]);
    expect(BEDROOM_LAYOUT.problems).toEqual([]);
    expect(HALL_LAYOUT.items.length).toBeGreaterThan(60);
  });

  it("fills the hall from the middle: the central third has furniture", () => {
    const midX = (HALL_FOOTPRINT.x0 + HALL_FOOTPRINT.x1) / 2;
    const midZ = (HALL_FOOTPRINT.z0 + HALL_FOOTPRINT.z1) / 2;
    const central = HALL_LAYOUT.items.filter(
      (item) => CATALOGUE[item.kind].mount === "floor" && Math.abs(item.x - midX) < 4 && Math.abs(item.z - midZ) < 3,
    );
    expect(central.length).toBeGreaterThanOrEqual(6);
  });
});

describe("zone signs and their labels", () => {
  it("names every work zone in both languages, inside the hall", () => {
    expect(HALL_SIGNS.map((s) => s.label.zh)).toContain("前台 · 登记与分诊");
    for (const sign of HALL_SIGNS) {
      expect(sign.x).toBeGreaterThan(HALL_FOOTPRINT.x0);
      expect(sign.x).toBeLessThan(HALL_FOOTPRINT.x1);
      expect(sign.y).toBeGreaterThan(1.8);
    }
    // one language: the current UI language, not both
    expect(labelText({ zh: "前台 · 登记与分诊", en: "Reception & triage" }, "zh")).toBe("前台 · 登记与分诊");
    expect(labelText({ zh: "前台 · 登记与分诊", en: "Reception & triage" }, "en")).toBe("Reception & triage");
  });

  it("gives every station's sign a plain one-line job in both languages", () => {
    for (const sign of HALL_SIGNS) {
      expect(sign.subtitle?.zh, sign.id).toBeTruthy();
      expect(sign.subtitle?.en, sign.id).toBeTruthy();
    }
    expect(HALL_SIGNS.find((s) => s.id === "workbench")?.subtitle?.zh).toBe("改代码：修 bug、做小改动，开分支出预览");
    expect(HALL_SIGNS.find((s) => s.id === "analysis")?.opens).toBe("CORKBOARD");
  });

  it("places a label at its projected point and hides it off screen or behind the camera", () => {
    const size = { w: 1000, h: 500 };
    expect(labelScreen({ x: 0, y: 0, z: 0 }, size)).toEqual({ x: 500, y: 250, visible: true });
    expect(labelScreen({ x: 1, y: 1, z: 0 }, size)).toEqual({ x: 1000, y: 0, visible: true });
    expect(labelScreen({ x: 1.5, y: 0, z: 0 }, size).visible).toBe(false);
    expect(labelScreen({ x: 0, y: 0, z: 1.2 }, size).visible).toBe(false);
    expect(labelScreen({ x: Number.NaN, y: 0, z: 0 }, size).visible).toBe(false);
  });

  it("keeps labels clear at the default zoom and fades them a little when zoomed far out", () => {
    expect(labelOpacity(1, 4)).toBe(1);
    expect(labelOpacity(1.5, 4)).toBe(1);
    expect(labelOpacity(4, 4)).toBeCloseTo(0.5);
    expect(labelOpacity(2.75, 4)).toBeCloseTo(0.75);
    expect(labelOpacity(Number.NaN, 4)).toBe(1);
  });
});
