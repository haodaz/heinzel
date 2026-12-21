import { describe, expect, it } from "vitest";
import { meshVoxelGrid } from "@/lib/voxel/VoxelMesher";
import { BUILDING_ROOMS, ROOM, WALL_SEGMENTS } from "@/lib/world/layout";
import * as P from "@/lib/world3d/props";
import { HOUSES } from "@/lib/world3d/street";

function vertices(grid: ReturnType<typeof P.wall>): number {
  const { stdBuf, emiBuf } = meshVoxelGrid(grid);
  return (stdBuf.pos.length + emiBuf.pos.length) / 3;
}

// The workshop must stay cheap to draw (60 fps desktop, 30+ on a mid phone): every prop is one merged mesh, and the
// whole building plus the town stays within a vertex budget.
describe("voxel mesh budget", () => {
  it("meshes the building, its furniture and the town within the budget", () => {
    let total = 0;
    for (const room of BUILDING_ROOMS.filter((r) => r.open)) {
      const f = room.footprint;
      total += vertices(P.floorSlab(f.x1 - f.x0, f.z1 - f.z0));
      for (const placed of room.props) total += vertices(placed.build());
    }
    for (const segment of WALL_SEGMENTS) {
      total += vertices(
        segment.kind === "wall"
          ? P.wall(segment.to - segment.from, ROOM.wallHeight)
          : P.archway(segment.to - segment.from, ROOM.wallHeight),
      );
    }
    for (const house of HOUSES) total += vertices(P.house(house.w, house.d, house.h, house.seed));
    expect(total).toBeGreaterThan(10_000);
    expect(total).toBeLessThan(700_000);
  }, 60_000);

  it("gives the finer furniture real detail: a bookshelf is many faces, not one block", () => {
    expect(vertices(P.bookshelf())).toBeGreaterThan(1000);
    expect(vertices(P.kitchenCounter())).toBeGreaterThan(500);
  });
});
