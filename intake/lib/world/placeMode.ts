// The owner's place mode (?edit=1): pick a prop from the catalogue and click the floor to place it, click a piece
// to select it, drag to move it, R to rotate, Delete to remove, then copy the room's layout JSON into its layout
// file. A pure reducer, so every step is tested; the panel and the engine only feed it pointer and key events.

import type { RoomModule } from "./building";
import { catalogueEntry, variantOf, type PropKind } from "./catalogue";
import { itemAt, snap, type LayoutItem, type Rotation } from "./furniture";

export interface PlaceState {
  /** Every open room's items, by room id. */
  layouts: Record<string, LayoutItem[]>;
  /** The prop to place on the next click, or null to select and move. */
  tool: PropKind | null;
  selected: { room: string; index: number } | null;
  /** While dragging: where the pointer grabbed the piece, relative to its centre. */
  drag: { dx: number; dz: number } | null;
}

export type PlaceAction =
  | { type: "tool"; kind: PropKind | null }
  | { type: "down"; x: number; z: number }
  | { type: "move"; x: number; z: number }
  | { type: "up" }
  | { type: "rotate" }
  | { type: "remove" }
  | { type: "variant"; variant: string }
  | { type: "deselect" };

type Rooms = readonly Pick<RoomModule, "id" | "footprint" | "open">[];

export function initialPlaceState(rooms: readonly (Pick<RoomModule, "id" | "open"> & { layout?: readonly LayoutItem[] })[]): PlaceState {
  const layouts: Record<string, LayoutItem[]> = {};
  for (const room of rooms) if (room.open) layouts[room.id] = [...(room.layout ?? [])];
  return { layouts, tool: null, selected: null, drag: null };
}

/** The open room whose floor holds a point, or null. */
export function roomAt(rooms: Rooms, x: number, z: number): string | null {
  const found = rooms.find(
    (room) => room.open && x >= room.footprint.x0 && x <= room.footprint.x1 && z >= room.footprint.z0 && z <= room.footprint.z1,
  );
  return found?.id ?? null;
}

function clampInto(rooms: Rooms, room: string, x: number, z: number): { x: number; z: number } {
  const f = rooms.find((candidate) => candidate.id === room)?.footprint;
  if (!f) return { x, z };
  return { x: Math.max(f.x0, Math.min(f.x1, x)), z: Math.max(f.z0, Math.min(f.z1, z)) };
}

function updateSelected(state: PlaceState, change: (item: LayoutItem) => LayoutItem | null): PlaceState {
  const selected = state.selected;
  if (!selected) return state;
  const items = state.layouts[selected.room];
  const item = items?.[selected.index];
  if (!item) return { ...state, selected: null };
  const next = change(item);
  const updated = next === null ? items.filter((_, i) => i !== selected.index) : items.map((it, i) => (i === selected.index ? next : it));
  return {
    ...state,
    layouts: { ...state.layouts, [selected.room]: updated },
    selected: next === null ? null : selected,
  };
}

/** The reducer, given the building's rooms (to know which room a click lands in and keep pieces inside it). */
export function placeReducer(rooms: Rooms) {
  return (state: PlaceState, action: PlaceAction): PlaceState => {
    switch (action.type) {
      case "tool":
        return { ...state, tool: action.kind, drag: null };
      case "deselect":
        return { ...state, selected: null, drag: null };
      case "down": {
        const room = roomAt(rooms, action.x, action.z);
        if (room === null || !state.layouts[room]) return { ...state, selected: null, drag: null };
        if (state.tool !== null) {
          const entry = catalogueEntry(state.tool);
          const item: LayoutItem = {
            kind: state.tool,
            x: snap(action.x),
            z: snap(action.z),
            rotation: 0,
            variant: variantOf(state.tool, undefined),
            y: entry.y ?? 0,
          };
          const items = [...state.layouts[room], item];
          return {
            ...state,
            layouts: { ...state.layouts, [room]: items },
            selected: { room, index: items.length - 1 },
            drag: { dx: 0, dz: 0 },
          };
        }
        const index = itemAt(state.layouts[room], action.x, action.z);
        if (index < 0) return { ...state, selected: null, drag: null };
        const item = state.layouts[room][index];
        return { ...state, selected: { room, index }, drag: { dx: action.x - item.x, dz: action.z - item.z } };
      }
      case "move": {
        const { drag, selected } = state;
        if (!drag || !selected) return state;
        const to = clampInto(rooms, selected.room, action.x - drag.dx, action.z - drag.dz);
        return updateSelected(state, (item) => ({ ...item, x: snap(to.x), z: snap(to.z) }));
      }
      case "up":
        return { ...state, drag: null };
      case "rotate":
        return updateSelected(state, (item) => ({ ...item, rotation: ((item.rotation + 1) % 4) as Rotation }));
      case "remove":
        return updateSelected(state, () => null);
      case "variant":
        return updateSelected(state, (item) => ({ ...item, variant: variantOf(item.kind, action.variant) }));
      default:
        return state;
    }
  };
}

/** The selected item, if any. */
export function selectedItem(state: PlaceState): LayoutItem | null {
  const selected = state.selected;
  return selected ? (state.layouts[selected.room]?.[selected.index] ?? null) : null;
}
