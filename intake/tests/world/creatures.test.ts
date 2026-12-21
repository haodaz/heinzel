import { describe, expect, it } from "vitest";
import { CREATURES, FOX_SPOTS, MUSHROOM_SPOTS, creature, isCreatureId } from "@/lib/world/creatures";
import { buildGrid, findPath, isWalkable } from "@/lib/world/grid";
import { BLOCKERS, CELL, CREW_POSTS, HOTSPOTS, ROOM, WALK_AREAS, WALK_MARGIN } from "@/lib/world/layout";

const grid = buildGrid(ROOM.bounds, BLOCKERS, CELL, WALK_MARGIN, WALK_AREAS);

describe("the workshop's creatures", () => {
  it("has the four creatures of the painting, each with one line in both languages", () => {
    expect(CREATURES.map((c) => c.id)).toEqual(["dragon", "fox", "owl", "rabbit"]);
    for (const c of CREATURES) {
      expect(c.name.zh && c.name.en && c.line.zh && c.line.en, c.id).toBeTruthy();
    }
    expect(creature("owl").name.zh).toBe("眼镜猫头鹰");
    expect(isCreatureId("fox")).toBe(true);
    expect(isCreatureId("cat")).toBe(false);
  });

  it("lets the visitor walk up to every creature from the porch", () => {
    for (const c of CREATURES) {
      expect(isWalkable(grid, c.stand), c.id).toBe(true);
      expect(findPath(grid, ROOM.spawn, c.stand), c.id).not.toBeNull();
      expect(Math.hypot(c.at.x - c.stand.x, c.at.z - c.stand.z), c.id).toBeLessThanOrEqual(1.5);
    }
  });

  it("keeps them out of the walk paths: up on the stove, the shelf and the sill, the fox in quiet corners", () => {
    for (const id of ["dragon", "owl", "rabbit"] as const) expect(creature(id).y, id).toBeGreaterThan(0.9);
    const busy = [...HOTSPOTS.map((spot) => spot.stand), ...Object.values(CREW_POSTS), ROOM.spawn];
    for (const spot of FOX_SPOTS) {
      for (const point of busy) expect(Math.hypot(spot.x - point.x, spot.z - point.z)).toBeGreaterThan(0.8);
      expect(findPath(grid, FOX_SPOTS[0], spot)).not.toBeNull();
    }
    // the mushrooms grow on the street beside the porch, not on it
    for (const spot of MUSHROOM_SPOTS) {
      expect(spot.x < ROOM.porch.x0 || spot.x > ROOM.porch.x1).toBe(true);
    }
  });
});
