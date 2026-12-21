import { afterEach, describe, expect, it, vi } from "vitest";
import { loadInsightBrief, parseInsightBrief } from "@/lib/insight";

const brief = {
  totalRequests: 7,
  themes: [
    { theme: "Export does nothing", projectId: "edu-dashboard", kind: "bug", count: 3, quotes: ["导出没反应", 5, "点了没用"] },
    { nope: true },
  ],
  signals: ["many parents"],
  insights: ["Parents read on phones", ""],
  recommendations: [{ rank: 1, title: "Fix export", why: "3 people", effort: "S" }, { title: "" }],
};

afterEach(() => vi.unstubAllGlobals());

describe("the crew's insight brief", () => {
  it("reads the well-formed parts and drops the rest", () => {
    expect(parseInsightBrief(brief, "2026-12-21T06:00:00Z")).toEqual({
      createdAt: "2026-12-21T06:00:00Z",
      totalRequests: 7,
      themes: [{ theme: "Export does nothing", projectId: "edu-dashboard", kind: "bug", count: 3, quotes: ["导出没反应", "点了没用"] }],
      insights: ["Parents read on phones"],
      recommendations: [{ rank: 1, title: "Fix export", why: "3 people" }],
    });
  });

  it("is null when nothing usable is in it", () => {
    for (const value of [null, "x", [], {}, { themes: [], insights: [] }]) expect(parseInsightBrief(value)).toBeNull();
  });

  it("loads the latest brief, and null when the server has none or fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ insight: { ...brief, createdAt: "2026-12-21T06:00:00Z" } })));
    expect((await loadInsightBrief())?.themes[0].count).toBe(3);
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ insight: null })));
    expect(await loadInsightBrief()).toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 500 })));
    expect(await loadInsightBrief()).toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("offline"))));
    expect(await loadInsightBrief()).toBeNull();
  });
});
