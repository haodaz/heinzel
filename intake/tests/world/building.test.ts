import { describe, expect, it } from "vitest";
import { buildGrid, findPath, isWalkable } from "@/lib/world/grid";
import {
  BEAM_STUB_LENGTH,
  beamStubs,
  buildingBounds,
  inBox,
  walkAreas,
  wallSegments,
  type RoomModule,
} from "@/lib/world/building";
import { BUILDING_ROOMS, CELL, ROOM, WALK_MARGIN, WALL_SEGMENTS } from "@/lib/world/layout";

function room(id: string, footprint: RoomModule["footprint"], open = true): RoomModule {
  return {
    id,
    label: { zh: id, en: id },
    footprint,
    open,
    door: { space: id, wall: "left", at: 0, width: 1 },
    hotspots: [],
    blockers: [],
    props: [],
  };
}

describe("the workshop building", () => {
  it("is one big hall with a hallway, the bedroom and two closed rooms for later", () => {
    expect(BUILDING_ROOMS.map((r) => [r.id, r.open])).toEqual([
      ["hall", true],
      ["hallway", true],
      ["bedroom", true],
      ["press", false],
      ["archive", false],
    ]);
    expect(BUILDING_ROOMS.filter((r) => !r.open).map((r) => r.label.zh)).toEqual(["晨报印刷所", "档案馆"]);
  });

  it("is big next to a character: the hall's long side is about 25 characters", () => {
    const hall = BUILDING_ROOMS[0].footprint;
    const characterHeight = 0.9;
    expect((hall.x1 - hall.x0) / characterHeight).toBeGreaterThanOrEqual(24);
    expect((hall.x1 - hall.x0) / characterHeight).toBeLessThanOrEqual(31);
  });

  it("keeps every room's hotspots and furniture inside its own floor", () => {
    for (const r of BUILDING_ROOMS) {
      for (const spot of r.hotspots) {
        expect(inBox(r.footprint, spot.at), `${r.id} ${spot.id}`).toBe(true);
        // the mail slot is used from the porch outside the front door
        const standsOn = spot.id === "INBOX" ? ROOM.porch : r.footprint;
        expect(inBox(standsOn, spot.stand), `${r.id} ${spot.id}`).toBe(true);
      }
      for (const placed of r.props) {
        expect(inBox(r.footprint, placed), `${r.id} prop at ${placed.x},${placed.z}`).toBe(true);
      }
    }
  });

  it("puts each closed room's door on the hallway's back wall", () => {
    const hallway = BUILDING_ROOMS.find((r) => r.id === "hallway");
    for (const closed of BUILDING_ROOMS.filter((r) => !r.open)) {
      expect(closed.door.space).toBe("hallway");
      expect(closed.door.wall).toBe("back");
      expect(closed.door.at).toBeGreaterThan(hallway?.footprint.x0 ?? 0);
      expect(closed.door.at).toBeLessThan(hallway?.footprint.x1 ?? 0);
      expect(closed.footprint.z1).toBe(hallway?.footprint.z0);
    }
  });

  it("opens the walls between rooms that touch and keeps the rest solid", () => {
    const of = (space: string, wall: string) =>
      WALL_SEGMENTS.filter((s) => s.space === space && s.wall === wall).map((s) => [s.from, s.to, s.kind]);
    expect(of("hall", "back")).toEqual([[-12, 10, "wall"]]);
    expect(of("hall", "left")).toEqual([[-8, 8, "wall"]]);
    expect(of("hallway", "left")).toEqual([[-8, -4, "opening"]]);
    expect(of("bedroom", "left")).toEqual([
      [-8, -4, "opening"],
      [-4, -1, "wall"],
    ]);
    // closed rooms have no walls of their own yet
    expect(WALL_SEGMENTS.some((s) => s.space === "press")).toBe(false);
  });

  it("adapts walls, walking and bounds when a new room is attached", () => {
    const hall = room("a", { x0: 0, z0: 0, x1: 6, z1: 4 });
    const side = room("b", { x0: 6, z0: 0, x1: 9, z1: 2 });
    const later = room("c", { x0: 9, z0: 0, x1: 12, z1: 2 }, false);
    expect(buildingBounds([hall, side, later])).toEqual({ x0: 0, z0: 0, x1: 9, z1: 4 });

    const segments = wallSegments([hall, side]);
    expect(segments.filter((s) => s.space === "b" && s.wall === "left").map((s) => s.kind)).toEqual(["opening"]);

    const areas = walkAreas([hall, side], 0.2);
    const grid = buildGrid(buildingBounds([hall, side]), [], 0.25, 0.2, areas);
    expect(findPath(grid, { x: 1, z: 1 }, { x: 8, z: 1 })).not.toBeNull();
    expect(isWalkable(grid, { x: 8, z: 3.5 })).toBe(false);

    const opened = { ...later, open: true };
    const wider = buildGrid(buildingBounds([hall, side, opened]), [], 0.25, 0.2, walkAreas([hall, side, opened], 0.2));
    expect(findPath(wider, { x: 1, z: 1 }, { x: 11, z: 1 })).not.toBeNull();
  });

  it("draws ceiling beams only as short stubs along the back wall, never across the room", () => {
    for (const r of BUILDING_ROOMS.filter((room) => room.open)) {
      for (const stub of beamStubs(r)) {
        expect(stub.length).toBeLessThanOrEqual(BEAM_STUB_LENGTH);
        expect(stub.z - stub.length / 2).toBeCloseTo(r.footprint.z0);
      }
    }
    expect(beamStubs(BUILDING_ROOMS[0]).length).toBeGreaterThan(0);
  });

  it("puts the entrance at the bottom of the screen: the front door and porch in the front wall, nearest the camera", () => {
    const hall = BUILDING_ROOMS[0];
    expect(hall.door.wall).toBe("front");
    expect(ROOM.door.z).toBe(hall.footprint.z1);
    expect(ROOM.porch.z0).toBe(hall.footprint.z1);
    expect(ROOM.porch.z1).toBeGreaterThan(hall.footprint.z1);
    expect(ROOM.porch.x0).toBeLessThan(ROOM.door.x);
    expect(ROOM.porch.x1).toBeGreaterThan(ROOM.door.x);
    // visitors arrive on the porch, outside the hall, and walk up into it
    expect(ROOM.spawn.z).toBeGreaterThan(hall.footprint.z1);
    // the old door in the left wall is gone
    expect(WALL_SEGMENTS.filter((s) => s.space === "hall" && s.wall === "left").map((s) => s.kind)).toEqual(["wall"]);
  });

  it("lets nobody stand in the wall: the walk areas stay inside the rooms", () => {
    const grid = buildGrid(ROOM.bounds, [], CELL, WALK_MARGIN, walkAreas(BUILDING_ROOMS, WALK_MARGIN));
    expect(isWalkable(grid, { x: -11.9, z: 0 })).toBe(false);
    expect(isWalkable(grid, { x: 0, z: -7.9 })).toBe(false);
    expect(isWalkable(grid, { x: 10, z: -6 })).toBe(true);
  });
});
