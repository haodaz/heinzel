import { describe, expect, it } from "vitest";
import { formatBytes, formatDateTime } from "@/lib/format";

describe("formatDateTime", () => {
  it("formats in English and Chinese", () => {
    const iso = "2026-12-20T10:05:00Z";
    expect(formatDateTime(iso, "en", "UTC")).toMatch(/Dec 20, 2026.*10:05/);
    expect(formatDateTime(iso, "zh-CN", "UTC")).toMatch(/2026年12月20日.*10:05/);
  });
});

describe("formatBytes", () => {
  it.each([
    [820, "820 B"],
    [14 * 1024, "14 KB"],
    [2.5 * 1024 * 1024, "2.5 MB"],
  ])("formats %i bytes as %s", (bytes, expected) => {
    expect(formatBytes(bytes, "en")).toBe(expected);
  });
});
