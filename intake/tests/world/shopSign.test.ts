import { describe, expect, it } from "vitest";
import { SIGN_SIZE, SIGN_WORLD, maskPixels, plankAt, quantizeAlpha } from "@/lib/world3d/shopSign";

describe("the porch's pixel shop sign", () => {
  it("turns anti-aliased letters into hard pixels", () => {
    const data = new Uint8ClampedArray([0, 0, 0, 30, 0, 0, 0, 110, 0, 0, 0, 200, 0, 0, 0, 0]);
    quantizeAlpha(data);
    expect([data[3], data[7], data[11], data[15]]).toEqual([0, 255, 255, 0]);
    expect(maskPixels(data, 2)).toEqual([
      [1, 0],
      [0, 1],
    ]);
  });

  it("draws planks with seams and keeps the face at furniture pixel density", () => {
    expect(plankAt(6).seam).toBe(true);
    expect(plankAt(0).color).not.toBe(plankAt(7).color);
    // about 80 art pixels per world unit, square pixels
    expect(SIGN_SIZE.w / SIGN_WORLD.w).toBeCloseTo(SIGN_SIZE.h / SIGN_WORLD.h, 0);
    expect(SIGN_SIZE.w / SIGN_WORLD.w).toBeGreaterThan(70);
  });
});
