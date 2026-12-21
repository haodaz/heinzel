import { describe, expect, it } from "vitest";
import { ZONE_FLOORS, catalogueEntry } from "@/lib/world/catalogue";
import { HALL_LAYOUT } from "@/lib/world/rooms/hall";
import { FLOOR_KINDS, floorPatch } from "@/lib/world3d/props4";

const items = HALL_LAYOUT.items;
const near = (x: number, z: number, r: number) => items.filter((item) => Math.hypot(item.x - x, item.z - z) <= r);

/** Each zone's middle: its floor is there, a light hangs over it, and its dividers stand around it. */
const ZONES: Record<string, { x: number; z: number }> = {
  reception: { x: -1, z: 4.4 },
  workshop: { x: -8.4, z: 5.2 },
  inspection: { x: 3.9, z: 4.6 },
  meeting: { x: -3, z: -1.2 },
  analysis: { x: -8.6, z: -6.1 },
  report: { x: 2.4, z: -6.1 },
  pantry: { x: 7.8, z: -6.3 },
  creator: { x: 8.2, z: -2.2 },
  lounge: { x: 8.1, z: 5.2 },
};

describe("the zoned hall", () => {
  it("lays out without dropped items and no plain rugs left", () => {
    expect(HALL_LAYOUT.problems).toEqual([]);
    expect(items.some((item) => item.kind === "rug")).toBe(false);
  });

  it.each(Object.entries(ZONES))("gives %s its own floor and its own light", (zone, at) => {
    expect(items.filter((item) => item.kind === "zoneFloor" && item.variant === zone).map((item) => [item.x, item.z])).toEqual([[at.x, at.z]]);
    const lights = near(at.x, at.z, 3).filter((item) => item.kind === "pendantLamp" || item.kind === "lanternCluster");
    expect(lights.length, zone).toBeGreaterThan(0);
  });

  it("separates zones with real dividers and keeps a runner from the door", () => {
    const dividers = items.filter((item) => /^(halfWall|glassPartition|railing|archFrame)/.test(item.kind) || (item.kind === "bookshelf" && item.z === -3.7));
    expect(dividers.length).toBeGreaterThanOrEqual(10);
    expect(items.some((item) => item.kind === "archFrame")).toBe(true);
    expect(items.some((item) => item.kind === "zoneFloor" && item.variant === "runner")).toBe(true);
  });

  it("has a different floor material or colour for every zone", () => {
    const looks = Object.keys(ZONES).map((zone) => `${ZONE_FLOORS[zone].kind}:${ZONE_FLOORS[zone].colour ?? ""}`);
    expect(new Set(looks).size).toBeGreaterThanOrEqual(7);
    expect(ZONE_FLOORS.pantry.kind).toBe("tiles");
    expect(ZONE_FLOORS.meeting.kind).toBe("herringbone");
    expect(ZONE_FLOORS.creator.kind).toBe("platform");
  });

  it("builds every floor kind, the platform raised", () => {
    for (const kind of FLOOR_KINDS) expect(floorPatch(kind, 2, 1.5).width).toBe(32);
    expect(floorPatch("platform", 2, 1.5).height).toBe(3);
    expect(catalogueEntry("zoneFloor").blocks).toBe(false);
    expect(catalogueEntry("halfWall3").blocks).toBe(true);
  });
});
