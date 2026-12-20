import { describe, expect, it } from "vitest";
import { formatBytes } from "@/lib/format";

describe("formatBytes", () => {
  it.each([
    [820, "820 B"],
    [14 * 1024, "14 KB"],
    [2.5 * 1024 * 1024, "2.5 MB"],
  ])("formats %i bytes as %s", (bytes, expected) => {
    expect(formatBytes(bytes, "en")).toBe(expected);
  });
});
