import { afterEach, describe, expect, it, vi } from "vitest";
import { readDeviceValue, subscribeToDeviceValues, writeDeviceValue } from "@/lib/deviceStorage";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("deviceStorage", () => {
  it("writes, reads and removes values", () => {
    writeDeviceValue("k", "v");
    expect(readDeviceValue("k")).toBe("v");
    writeDeviceValue("k", null);
    expect(readDeviceValue("k")).toBeNull();
  });

  it("notifies subscribers until they unsubscribe", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeToDeviceValues(listener);
    writeDeviceValue("k", "v");
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    writeDeviceValue("k", "w");
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("does not throw when storage is blocked", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(readDeviceValue("k")).toBeNull();
    expect(() => writeDeviceValue("k", "v")).not.toThrow();
  });
});
