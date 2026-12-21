import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { colorMap, colorsKey, parsePalette, parseParts, randomColors, readColors, recolor, sanitizeColors } from "@/lib/world/appearance";
import { VISITOR_LOOKS } from "@/lib/world/manifest";

const read = (file: string) => JSON.parse(readFileSync(resolve(process.cwd(), "public/world/appearance", file), "utf8")) as unknown;
const palette = parsePalette(read("palette.json"));

describe("the avatar editor's colours", () => {
  it("reads the swatches and every look's parts from public/world/appearance", () => {
    expect(palette?.hair.length).toBeGreaterThan(3);
    for (const look of VISITOR_LOOKS) {
      const parts = parseParts(read(`${look}.parts.json`));
      expect(parts, look).not.toBeNull();
      for (const spec of Object.values(parts ?? {})) expect(palette?.[spec.swatches], look).toBeTruthy();
    }
  });

  it("maps each base colour of a part to the same step of the chosen swatch, and recolours pixels", () => {
    const parts = parseParts(read("visitor_1.parts.json"));
    if (!parts || !palette) throw new Error("appearance files missing");
    expect(colorMap(parts, palette, null).size).toBe(0);
    // the sheet's own swatch changes nothing
    expect(colorMap(parts, palette, { hair: parts.hair.default }).size).toBe(0);
    const ember = palette.hair.find((s) => s.name === "Ember");
    const map = colorMap(parts, palette, { hair: "Ember" });
    const from = Number.parseInt(parts.hair.base[2].slice(1), 16);
    expect(map.get(from)).toBe(Number.parseInt((ember?.ramp[2] ?? "").slice(1), 16));

    const pixels = new Uint8ClampedArray([(from >> 16) & 255, (from >> 8) & 255, from & 255, 255, 1, 2, 3, 255, (from >> 16) & 255, 0, 0, 0]);
    recolor(pixels, map);
    const to = map.get(from) ?? 0;
    expect([...pixels.slice(0, 3)]).toEqual([(to >> 16) & 255, (to >> 8) & 255, to & 255]);
    expect([...pixels.slice(4, 7)]).toEqual([1, 2, 3]);
  });

  it("checks stored choices and picks random swatches for every part", () => {
    expect(sanitizeColors({ hair: "Ember", "bad key": "x", outfit: "<script>" })).toEqual({ hair: "Ember" });
    expect(sanitizeColors([])).toBeNull();
    expect(readColors('{"hair":"Raven"}')).toEqual({ hair: "Raven" });
    expect(readColors("{broken")).toBeNull();
    const parts = parseParts(read("visitor_2.parts.json"));
    if (!parts || !palette) throw new Error("appearance files missing");
    const random = randomColors(parts, palette, () => 0);
    expect(Object.keys(random).sort()).toEqual(Object.keys(parts).sort());
    expect(colorsKey({ outfit: "River", hair: "Ember" })).toBe("hair=Ember,outfit=River");
  });
});
