import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  ABOUT_MAX,
  ALL_KINDS_GROUPED,
  DEFAULT_PREFS,
  achievementsFor,
  cleanAbout,
  filterNotifications,
  memberLabel,
  readStoredProfile,
  sanitizePrefs,
  wantsNotification,
} from "@/lib/profile";
import type { IntakeRequest } from "@/lib/types";

function request(n: number, extra: Partial<IntakeRequest> = {}): IntakeRequest {
  return {
    id: `r${n}`,
    requestNumber: n,
    createdAt: "2026-12-21T03:00:00Z", // 11:00 in Shanghai
    updatedAt: "2026-12-21T03:00:00Z",
    sender: "Ada",
    text: `request ${n}`,
    language: "zh",
    status: "new",
    attachments: [],
    ...extra,
  };
}

describe("profile fields", () => {
  it("keeps about you to 120 characters, counting Chinese characters as one", () => {
    expect(cleanAbout("  我教初一数学  ")).toBe("我教初一数学");
    expect([...cleanAbout("字".repeat(200))]).toHaveLength(ABOUT_MAX);
    expect(cleanAbout(42)).toBe("");
  });

  it("puts odd preferences back to their defaults", () => {
    expect(sanitizePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(sanitizePrefs({ notify: { released: false, progress: "no" }, locale: "en" })).toEqual({
      notify: { ...DEFAULT_PREFS.notify, released: false },
      locale: "en",
    });
    expect(readStoredProfile("{not json")).toEqual({ about: "", prefs: DEFAULT_PREFS });
  });

  it("filters notifications by the groups switched off, with every kind in a group", () => {
    expect(ALL_KINDS_GROUPED).toBe(true);
    const prefs = sanitizePrefs({ notify: { progress: false } });
    expect(wantsNotification(prefs, "fixing")).toBe(false);
    expect(wantsNotification(prefs, "released")).toBe(true);
    const list = [
      { kind: "fixing" as const, readAt: null },
      { kind: "released" as const, readAt: null },
    ];
    expect(filterNotifications(list, prefs)).toEqual([{ kind: "released", readAt: null }]);
  });

  it("writes the member number with four digits", () => {
    expect(memberLabel(1)).toBe("0001");
    expect(memberLabel(null)).toBeNull();
    expect(memberLabel(0)).toBeNull();
  });
});

describe("achievements", () => {
  it("has none before the first request", () => {
    expect(achievementsFor([]).filter((a) => a.earned)).toEqual([]);
  });

  it("earns badges from the visitor's requests, leaving out messages", () => {
    const earned = (list: IntakeRequest[]) =>
      achievementsFor(list)
        .filter((a) => a.earned)
        .map((a) => a.id);
    expect(earned([request(1, { kind: "message" })])).toEqual([]);
    expect(earned([request(1)])).toEqual(["first_request"]);
    const many = [1, 2, 3, 4, 5].map((n) => request(n));
    expect(earned(many)).toContain("five_requests");
    expect(earned([request(1, { status: "done" })])).toContain("first_release");
    expect(earned([request(1, { text: "按钮颜色太丑了，换成这种风格 https://example.com/ref.png" })])).toContain("taste_reference");
    expect(earned([request(1, { projectId: "notice" }), request(2, { projectId: "afterschool" })])).toContain("two_products");
    expect(earned([request(1, { createdAt: "2026-12-21T15:30:00Z" })])).toContain("night_owl"); // 23:30 in Shanghai
    expect(achievementsFor([request(1), request(2)]).find((a) => a.id === "five_requests")?.progress).toEqual({ have: 2, need: 5 });
  });
});

describe("migration 0009", () => {
  it("adds about (at most 120) and prefs to users, in one transaction", () => {
    const sql = readFileSync("supabase/migrations/0009_profile.sql", "utf8");
    expect(sql).toMatch(/begin;[\s\S]*alter table public\.users[\s\S]*about text[\s\S]*<= 120[\s\S]*prefs jsonb[\s\S]*commit;/);
    expect(sql).toContain("NOT RUN YET");
  });
});
