import { describe, expect, it } from "vitest";
import { loadReturnSpot, parseReturnSpot, RETURN_SPOT_KEY, saveReturnSpot, serializeReturnSpot, type ReturnSpot } from "@/lib/world/returnSpot";

const SPOT: ReturnSpot = { x: 4.12345, z: -3.5, facing: "BS", flip: true, zoom: 0.75, focus: { x: 1.25, y: -0.5 } };

function memoryStore() {
  const values = new Map<string, string>();
  return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => void values.set(key, value), values };
}

describe("return spot", () => {
  it("round-trips position, facing and camera (rounded to a millimetre)", () => {
    expect(parseReturnSpot(serializeReturnSpot(SPOT))).toEqual({ ...SPOT, x: 4.123 });
  });

  it("starts at the door when nothing usable is stored", () => {
    for (const raw of [null, "", "not json", "null", "[]", '{"x":1}', '{"x":1,"z":2,"facing":"Q","zoom":1}', '{"x":1,"z":2,"facing":"F","zoom":0}']) {
      expect(parseReturnSpot(raw), String(raw)).toBeNull();
    }
  });

  it("keeps a spot without a camera focus, and reads a missing flip as facing right", () => {
    expect(parseReturnSpot('{"x":1,"z":2,"facing":"S","zoom":1.2,"focus":{"x":"a"}}')).toEqual({
      x: 1,
      z: 2,
      facing: "S",
      flip: false,
      zoom: 1.2,
      focus: null,
    });
  });

  it("saves to and loads from the tab's session storage, and never throws when storage is blocked", () => {
    const store = memoryStore();
    expect(loadReturnSpot(store)).toBeNull();
    saveReturnSpot(SPOT, store);
    expect(store.values.has(RETURN_SPOT_KEY)).toBe(true);
    expect(loadReturnSpot(store)?.facing).toBe("BS");
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(() => saveReturnSpot(SPOT, blocked)).not.toThrow();
    expect(loadReturnSpot(blocked)).toBeNull();
  });
});
