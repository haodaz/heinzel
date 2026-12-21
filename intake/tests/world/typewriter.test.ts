import { describe, expect, it } from "vitest";
import { TYPE_SPEED, lineLength, typedText } from "@/lib/world/typewriter";

describe("dialogue typewriter", () => {
  it("shows nothing at the start and grows with time", () => {
    expect(typedText("Hello there", 0)).toBe("");
    expect(typedText("Hello there", 100, 50)).toBe("Hello");
    expect(typedText("Hello there", 220, 50)).toBe("Hello there");
  });

  it("never shows more than the line, even after a long time or when skipped", () => {
    expect(typedText("Hi", 60_000)).toBe("Hi");
    expect(typedText("Hi", Infinity)).toBe("Hi");
  });

  it("counts whole characters: Chinese and emoji are never cut in half", () => {
    const line = "收件箱📬里有 3 封";
    expect(lineLength(line)).toBe(10);
    expect(typedText(line, 80, 50)).toBe("收件箱📬");
  });

  it("is quick: a 45-character line takes about a second", () => {
    const line = "x".repeat(45);
    expect(typedText(line, 1000)).toBe(line);
    expect(TYPE_SPEED).toBeGreaterThanOrEqual(30);
  });

  it.each([Number.NaN, -5])("shows nothing for a broken time %s", (elapsed) => {
    expect(typedText("abc", elapsed)).toBe("");
  });
});
