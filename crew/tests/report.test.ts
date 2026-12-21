import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FakeTools } from "../src/tools.ts";
import { openNight, testConfig } from "./helpers.ts";

describe("morning report", () => {
  it("puts the insight brief first, then the work summary, then one detail per request", async () => {
    const config = testConfig();
    const { night, state } = openNight(config, { tools: new FakeTools({ checksPass: [false, false] }) });
    await night.start(1);
    const report = await night.loop({ once: true });

    expect(Object.keys(report)).toEqual(["runId", "night", "generatedAt", "headline", "insight", "summary", "details"]);
    expect(report.headline.zh).toBeTruthy();
    expect(report.headline.en).toBeTruthy();
    expect(report.insight.totalRequests).toBe(11);
    expect(report.insight.themes[0]).toMatchObject({ count: 2 });
    expect(report.insight.themes.reduce((n, t) => n + t.count, 0)).toBe(11);
    expect(report.insight.recommendations.length).toBeGreaterThanOrEqual(1);
    expect(report.insight.recommendations[0]).toEqual(expect.objectContaining({ rank: 1, title: expect.any(String), evidence: expect.any(Array), effort: expect.any(String) }));

    // Checks fail twice: the six fixable requests fail and wait for the owner, with reasons; nothing is released.
    expect(report.summary).toMatchObject({ done: 0, awaitingApproval: 0, reverted: 0, failed: 6, needsYou: 4, waiting: 1 });
    expect(report.summary.failures[0].why).toMatch(/checks failed twice/);
    expect(report.details).toHaveLength(11);
    const failed = report.details.find((d) => d.hz === "HZ-0101");
    expect(failed).toMatchObject({ outcome: "failed", tries: 2, status: "needs_you" });
    expect(failed?.branch).toMatch(/^heinzel\/HZ-0101-/);
    expect(failed?.compareUrl).toMatch(/^https:\/\/github\.com\/haodaz\/heinzel\/compare\/main\.\.\.heinzel\/HZ-0101-/);
    expect(failed?.previewUrl).toMatch(/^https:\/\/heinzel-demo-git-heinzel-hz-0101-.*elodie1\.vercel\.app$/);
    expect(failed?.release).toBeNull();

    const md = readFileSync(join(config.logsDir, `${report.night}-report.md`), "utf8");
    const order = ["洞察简报 / Insight brief", "工作总结 / Work summary", "每个需求 / Each request"].map((h) => md.indexOf(h));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(md).toContain("### HZ-0101");
    expect(md).toContain("Sonar on main after merge is the final gate");

    const saved = await state.latestReport();
    expect(saved?.markdown).toBe(md);
    expect(existsSync(join(config.logsDir, `${report.night}-report.md`))).toBe(true);
  });

  it("ships a request that passes on the second try and reports its links", async () => {
    const { night } = openNight(testConfig(), { tools: new FakeTools({ checksPass: [false, true] }) });
    await night.start(1);
    const report = await night.loop({ once: true });
    // Released by the crew: the small bug and copy fixes in demo products. Waiting: the feature and the intake fix.
    expect(report.summary).toMatchObject({ done: 4, awaitingApproval: 2, reverted: 0 });
    expect(report.details.find((d) => d.hz === "HZ-0105")).toMatchObject({ outcome: "released", tries: 2, status: "done" });
    expect(report.details.find((d) => d.hz === "HZ-0111")).toMatchObject({ outcome: "awaiting_approval", status: "needs_you" });
  });

  it("writes every release decision and its reasons into the report", async () => {
    const config = testConfig();
    const { night } = openNight(config);
    await night.start(1);
    const report = await night.loop({ once: true });
    const md = readFileSync(join(config.logsDir, `${report.night}-report.md`), "utf8");
    expect(md).toMatch(/HZ-0101[\s\S]*发布决定 \/ Release decision: \*\*直接上线 \/ auto\*\* — small bug fix in edu-dashboard/);
    expect(md).toMatch(/HZ-0102[\s\S]*Release decision: \*\*等批准 \/ approve\*\* — a new feature or change needs approval/);
    expect(md).toContain("线上 / Live: https://demo.aiyeban.com");
  });
});
