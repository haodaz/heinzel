import { describe, expect, it } from "vitest";
import { DEFAULT_AWAKE, creatorAwakeAt, isCreatorAwake, minutesInZone, parseAwakeHours, parseAwakeUntil } from "@/lib/world/awake";

describe("awake hours", () => {
  it("defaults to 08:00\u201320:00 New York time", () => {
    expect(parseAwakeHours(undefined)).toEqual({ start: 480, end: 1200, timeZone: "America/New_York" });
    expect(parseAwakeHours("  ")).toBe(DEFAULT_AWAKE);
  });

  it("reads a range with an optional time zone", () => {
    expect(parseAwakeHours("09:30-18:00")).toEqual({ start: 570, end: 1080, timeZone: "America/New_York" });
    expect(parseAwakeHours("7:00\u201322:15 Asia/Shanghai")).toEqual({
      start: 420,
      end: 1335,
      timeZone: "Asia/Shanghai",
    });
    expect(parseAwakeHours("20:00-24:00 UTC")).toEqual({ start: 1200, end: 0, timeZone: "UTC" });
  });

  it.each(["8-23", "25:00-23:00", "08:00-23:60", "08:00-23:00 Mars/Olympus", "08:00-12:00-14:00", "a b c"])(
    "falls back to the default for %j",
    (value) => {
      expect(parseAwakeHours(value)).toBe(DEFAULT_AWAKE);
    },
  );

  it("reads the time of day in the zone, across daylight saving", () => {
    expect(minutesInZone(new Date("2026-12-21T13:05:00Z"), "America/New_York")).toBe(8 * 60 + 5); // EST
    expect(minutesInZone(new Date("2026-07-01T12:05:00Z"), "America/New_York")).toBe(8 * 60 + 5); // EDT
    expect(minutesInZone(new Date("2026-12-21T16:00:00Z"), "Asia/Shanghai")).toBe(0);
  });

  it("is awake from the start (inclusive) to the end (exclusive)", () => {
    expect(isCreatorAwake(new Date("2026-12-21T12:59:00Z"))).toBe(false); // 07:59
    expect(isCreatorAwake(new Date("2026-12-21T13:00:00Z"))).toBe(true); // 08:00
    expect(isCreatorAwake(new Date("2026-12-22T00:59:00Z"))).toBe(true); // 19:59
    expect(isCreatorAwake(new Date("2026-12-22T01:00:00Z"))).toBe(false); // 20:00
  });

  it("stays asleep at night unless she woke herself up until a given time", () => {
    const night = new Date("2026-12-22T03:00:00Z"); // 22:00 New York
    expect(creatorAwakeAt(night)).toBe(false);
    const until = parseAwakeUntil("2026-12-22T00:30:00-05:00"); // 00:30 New York
    expect(until?.toISOString()).toBe("2026-12-22T05:30:00.000Z");
    expect(creatorAwakeAt(night, DEFAULT_AWAKE, until)).toBe(true);
    expect(creatorAwakeAt(new Date("2026-12-22T05:30:00Z"), DEFAULT_AWAKE, until)).toBe(false); // ran out
    // a past override does not put her to sleep in her hours
    expect(creatorAwakeAt(new Date("2026-12-22T14:00:00Z"), DEFAULT_AWAKE, until)).toBe(true);
    for (const bad of [undefined, "", "tomorrow", "2026-13-40T99:00", "20:00"]) expect(parseAwakeUntil(bad)).toBeNull();
  });

  it("handles hours past midnight and always-awake ranges", () => {
    const night = parseAwakeHours("20:00-04:00 UTC");
    expect(isCreatorAwake(new Date("2026-12-21T23:00:00Z"), night)).toBe(true);
    expect(isCreatorAwake(new Date("2026-12-21T03:00:00Z"), night)).toBe(true);
    expect(isCreatorAwake(new Date("2026-12-21T12:00:00Z"), night)).toBe(false);
    expect(isCreatorAwake(new Date("2026-12-21T12:00:00Z"), parseAwakeHours("00:00-00:00 UTC"))).toBe(true);
  });
});
