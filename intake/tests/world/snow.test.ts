import { describe, expect, it } from "vitest";
import { BUILDING_ROOMS } from "@/lib/world/layout";
import { apparentFloorPoint, fallStaysOutside, scatterSnow, type ViewSlant } from "@/lib/world/snow";
import { seeded } from "@/lib/world3d/props";

const view: ViewSlant = { toward: { x: Math.sin(0.66), z: Math.cos(0.66) }, slope: Math.tan(0.62) };
const building = BUILDING_ROOMS.filter((room) => room.open).map((room) => room.footprint);

describe("snow mask", () => {
  it("draws a high flake further back across the floor", () => {
    const seen = apparentFloorPoint({ x: 0, z: 10 }, 5, view);
    expect(seen.z).toBeLessThan(10);
    expect(seen.x).toBeLessThan(0);
  });

  it("never lets snow fall inside the building", () => {
    expect(fallStaysOutside({ x: 0, z: 0 }, 1, building, 0.5, view)).toBe(false);
    expect(fallStaysOutside({ x: 20, z: -4 }, 1, building, 0.5, view)).toBe(false);
  });

  it("keeps flakes high in front of the building off the hall, but lets low ones fall there", () => {
    expect(fallStaysOutside({ x: 0, z: 10 }, 8, building, 0.5, view)).toBe(false);
    expect(fallStaysOutside({ x: 0, z: 12 }, 1.5, building, 0.5, view)).toBe(true);
  });

  it("scatters flakes only where their whole fall stays outside", () => {
    const flakes = scatterSnow(300, { x0: -26, z0: -18, x1: 34, z1: 20 }, building, 0.5, view, seeded(3));
    expect(flakes.length).toBeGreaterThan(200);
    for (const flake of flakes) {
      expect(fallStaysOutside(flake, flake.top, building, 0.5, view)).toBe(true);
    }
  });
});
