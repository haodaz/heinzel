import { describe, expect, it } from "vitest";
import { layoutToJson } from "@/lib/world/furniture";
import { BUILDING_ROOMS } from "@/lib/world/layout";
import { initialPlaceState, placeReducer, roomAt, selectedItem, type PlaceAction, type PlaceState } from "@/lib/world/placeMode";

const rooms = [
  { id: "a", footprint: { x0: 0, z0: 0, x1: 10, z1: 10 }, open: true },
  { id: "b", footprint: { x0: 10, z0: 0, x1: 14, z1: 4 }, open: true },
  { id: "c", footprint: { x0: 14, z0: 0, x1: 18, z1: 4 }, open: false },
];
const reduce = placeReducer(rooms);

function run(actions: PlaceAction[], start = initialPlaceState(rooms)): PlaceState {
  return actions.reduce(reduce, start);
}

describe("place mode", () => {
  it("starts from every open room's layout", () => {
    const state = initialPlaceState(BUILDING_ROOMS);
    expect(Object.keys(state.layouts)).toEqual(["hall", "hallway", "bedroom"]);
    expect(state.layouts.hall.length).toBeGreaterThan(60);
    expect(state.tool).toBeNull();
  });

  it("finds the open room under a point", () => {
    expect(roomAt(rooms, 5, 5)).toBe("a");
    expect(roomAt(rooms, 12, 2)).toBe("b");
    expect(roomAt(rooms, 16, 2)).toBeNull();
    expect(roomAt(rooms, -1, 2)).toBeNull();
  });

  it("places the picked prop where the floor is clicked, on the grid, and selects it", () => {
    const state = run([{ type: "tool", kind: "sofa" }, { type: "down", x: 3.02, z: 4.99 }, { type: "up" }]);
    expect(state.layouts.a).toHaveLength(1);
    expect(selectedItem(state)).toMatchObject({ kind: "sofa", x: 3, z: 5, rotation: 0 });
    expect(state.drag).toBeNull();
  });

  it("selects a piece by clicking it, drags it keeping the grab point, and keeps it inside its room", () => {
    const placed = run([{ type: "tool", kind: "sofa" }, { type: "down", x: 3, z: 5 }, { type: "up" }, { type: "tool", kind: null }]);
    const moved = run([{ type: "down", x: 3.5, z: 5.1 }, { type: "move", x: 6.5, z: 2.1 }, { type: "up" }], placed);
    expect(selectedItem(moved)).toMatchObject({ x: 6, z: 2 });
    const pushed = run([{ type: "down", x: 6, z: 2 }, { type: "move", x: 40, z: -9 }], moved);
    expect(selectedItem(pushed)).toMatchObject({ x: 10, z: 0 });
  });

  it("rotates a quarter turn with R, changes variant, and removes with Delete", () => {
    const placed = run([{ type: "tool", kind: "chair" }, { type: "down", x: 2, z: 2 }, { type: "up" }]);
    const turned = run([{ type: "rotate" }, { type: "rotate" }, { type: "rotate" }, { type: "rotate" }, { type: "rotate" }], placed);
    expect(selectedItem(turned)?.rotation).toBe(1);
    expect(selectedItem(run([{ type: "variant", variant: "blue" }], turned))?.variant).toBe("blue");
    expect(selectedItem(run([{ type: "variant", variant: "purple" }], turned))?.variant).toBe("red");
    const removed = run([{ type: "remove" }], turned);
    expect(removed.layouts.a).toEqual([]);
    expect(removed.selected).toBeNull();
  });

  it("deselects on empty floor or outside the building, and ignores keys with nothing selected", () => {
    const placed = run([{ type: "tool", kind: "plant" }, { type: "down", x: 2, z: 2 }, { type: "up" }, { type: "tool", kind: null }]);
    expect(run([{ type: "down", x: 8, z: 8 }], placed).selected).toBeNull();
    expect(run([{ type: "down", x: 16, z: 2 }], placed).selected).toBeNull();
    const none = run([{ type: "deselect" }, { type: "rotate" }, { type: "remove" }, { type: "move", x: 1, z: 1 }], placed);
    expect(none.layouts.a).toEqual(placed.layouts.a);
  });

  it("copies a room's layout as JSON that the room reads back", () => {
    const state = run([{ type: "tool", kind: "wallShelf" }, { type: "down", x: 1, z: 0.1 }, { type: "up" }, { type: "rotate" }]);
    expect(layoutToJson(state.layouts.a)).toContain('{"kind":"wallShelf","x":1,"z":0.1,"rotation":1}');
  });
});
