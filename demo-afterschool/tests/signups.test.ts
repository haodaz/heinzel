import { describe, expect, it } from "vitest";
import { addSignup, cancelSignup, cleanChildName, parseSignups, sortSignups, type Signup } from "@/lib/signups";

const signup = (id: string, slotId: string, child = "王小明"): Signup => ({
  id,
  slotId,
  child,
  grade: 3,
  at: "2026-12-21T08:00:00.000Z",
});

describe("sign-ups on this device", () => {
  it("reads the stored list and leaves out anything malformed", () => {
    const stored = JSON.stringify([signup("a", "C001-1"), { id: 3 }, null, "x"]);
    expect(parseSignups(stored)).toEqual([signup("a", "C001-1")]);
    expect(parseSignups("{nope")).toEqual([]);
    expect(parseSignups(null)).toEqual([]);
  });

  it("adds a sign-up, but not the same child in the same slot twice", () => {
    const list = addSignup([], signup("a", "C001-1")) ?? [];
    expect(list).toHaveLength(1);
    expect(addSignup(list, signup("b", "C001-1"))).toBeNull();
    expect(addSignup(list, signup("c", "C001-1", "李小红"))).toHaveLength(2);
  });

  it("tidies the child's name", () => {
    expect(cleanChildName("  王   小明 ")).toBe("王 小明");
  });

  it("shows sign-ups by weekday", () => {
    const sorted = sortSignups([signup("late", "C001-1"), signup("unknown", "nope")]);
    expect(sorted.at(-1)?.id).toBe("unknown");
  });

  it("cancels a sign-up", () => {
    expect(cancelSignup([signup("a", "C001-1")], 0)).toEqual([]);
  });
});

describe("addSignup on a full slot (HZ-0012 follow-up)", () => {
  it("refuses a sign-up for a slot with no seats left", () => {
    expect(addSignup([], signup("a", "C007-1"))).toBeNull();
  });
});
