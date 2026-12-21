import { describe, expect, it } from "vitest";
import { buildNotice, noticeId } from "../src/notify.ts";
import { decideRelease, loadPolicy, parsePolicy, type DecisionInput } from "../src/policy.ts";
import { FakeTools } from "../src/tools.ts";
import type { CrewRequest } from "../src/types.ts";
import { openNight, testConfig } from "./helpers.ts";

const policy = loadPolicy();

const small: DecisionInput = {
  projectId: "edu-dashboard",
  folder: "demo-app",
  kind: "bug",
  copy: false,
  checksPassed: true,
  reviewVerdict: "pass",
  checkerConfident: true,
  diff: { files: 2, changedLines: 30, paths: ["demo-app/lib/scores.ts", "demo-app/tests/scores.test.ts"] },
};

describe("release policy decision", () => {
  it("lets a small, checked bug fix in a demo product go out by itself", () => {
    const d = decideRelease(policy, small);
    expect(d.tier).toBe("auto");
    expect(d.reasons[0]).toMatch(/small bug fix in edu-dashboard/);
  });

  it("treats copy/translation fixes like bug fixes", () => {
    expect(decideRelease(policy, { ...small, kind: "iteration", copy: true }).tier).toBe("auto");
  });

  it.each([
    ["a new feature", { kind: "iteration" as const }, /new feature or change needs approval/],
    ["a taste change", { kind: "taste" as const }, /taste needs approval/],
    ["the workshop itself", { projectId: "heinzel", folder: "intake", diff: { files: 1, changedLines: 3, paths: ["intake/lib/x.ts"] } }, /heinzel always waits/],
    ["more than 3 files", { diff: { files: 4, changedLines: 20, paths: ["demo-app/a", "demo-app/b", "demo-app/c", "demo-app/d"] } }, /4 files changed/],
    ["more than 80 lines", { diff: { files: 1, changedLines: 81, paths: ["demo-app/a.ts"] } }, /81 lines changed/],
    ["a change outside the folder", { diff: { files: 2, changedLines: 4, paths: ["demo-app/a.ts", "crew/src/x.ts"] } }, /outside demo-app\/.*protected/s],
    ["a failed check", { checksPassed: false }, /did not pass/],
    ["an unclear review", { reviewVerdict: "unknown" as const }, /Tirion review: unknown/],
    ["an unsure checker", { checkerConfident: false }, /checker is not sure/],
    ["an empty diff", { diff: { files: 0, changedLines: 0, paths: [] } }, /no change/],
  ])("asks for approval for %s", (_name, change, reason) => {
    const d = decideRelease(policy, { ...small, ...change });
    expect(d.tier).toBe("approve");
    expect(d.reasons.join(" | ")).toMatch(reason);
  });

  it("falls back to approve for a missing or broken policy", () => {
    expect(decideRelease(parsePolicy({}), small).tier).toBe("approve");
    expect(decideRelease(parsePolicy({ ...policy, autoRelease: false }), small).reasons).toContain("automatic releases are switched off in release-policy.json");
    expect(decideRelease(parsePolicy({ ...policy, projects: { "edu-dashboard": { tier: "yes please" } } }), small).tier).toBe("approve");
  });

  it("names the Vercel projects and the team in release-policy.json", () => {
    expect(policy.vercelTeam).toBe("elodie1");
    expect(Object.fromEntries(Object.entries(policy.projects).map(([id, p]) => [id, p.vercelProject]))).toEqual({
      "edu-dashboard": "heinzel-demo",
      notice: "heinzel-notice",
      afterschool: "heinzel-afterschool",
      heinzel: "heinzel",
      other: null,
    });
  });
});

const released = (sonar: "ok" | "error" | "pending") => {
  const tools = new FakeTools({ sonarGate: () => sonar });
  return openNight(testConfig({ sonarWaitMs: 0, sonarPollMs: 0 }), { tools });
};
const byNumber = async (source: { listRequests(): Promise<CrewRequest[]> }, n: number) =>
  (await source.listRequests()).find((r) => r.requestNumber === n) as CrewRequest;

describe("auto release and SonarQube as the final gate", () => {
  it("merges an auto fix into main, checks Sonar on the merge commit and keeps it when the gate is OK", async () => {
    const { night, requests, tools, state } = released("ok");
    await night.start(1);
    await night.loop({ once: true });
    const r = await byNumber(requests, 101);
    expect(r.status).toBe("done");
    expect(r.release).toMatchObject({ tier: "auto", state: "released", liveUrl: "https://demo.aiyeban.com", revertSha: null });
    expect(r.release?.mergeSha).toMatch(/^merge-heinzel\/HZ-0101-/);
    expect(r.release?.sonar).toMatch(/quality gate OK/);
    expect(tools.calls.filter((c) => c.action === "sonar-gate" && c.key.includes("HZ-0101"))).toHaveLength(1);
    expect(tools.count("revert")).toBe(0);
    const decide = (await state.listSteps()).find((s) => s.requestId === r.id && s.step === "decide");
    expect(decide?.summary).toMatch(/release decision: AUTO/);
    expect(decide?.output).toMatchObject({ decision: { tier: "auto" } });
  });

  it("reverts the merge when the gate on main fails, and gives the request to the owner with Sonar's reason", async () => {
    const { night, requests, tools, log } = released("error");
    await night.start(1);
    const report = await night.loop({ once: true });
    const r = await byNumber(requests, 101);
    expect(r.status).toBe("needs_you");
    expect(r.statusNote).toMatch(/SonarQube.*new_duplicated_lines_density/);
    expect(r.release).toMatchObject({ state: "reverted", revertSha: expect.stringMatching(/^revert-merge-/) });
    expect(tools.calls.filter((c) => c.action === "revert").map((c) => c.key)).toContain(r.release?.mergeSha);
    expect(log.lines.some((l) => l.includes("HZ-0101") && l.includes("REVERTED the release on main"))).toBe(true);
    expect(report.summary.reverted).toBe(4);
    expect(report.details.find((d) => d.hz === "HZ-0101")).toMatchObject({ outcome: "reverted" });
    expect(requests.notifications().filter((n) => n.requestId === r.id).map((n) => n.kind)).toEqual(["fixing", "released", "reverted"]);
  });

  it("keeps an unverified release when Sonar never reports, after three looks", async () => {
    const { night, requests, tools } = released("pending");
    await night.start(1);
    await night.loop({ once: true });
    const r = await byNumber(requests, 101);
    expect(r.release?.state).toBe("released");
    expect(r.release?.sonar).toMatch(/did not report .* after 3 looks/);
    expect(tools.calls.filter((c) => c.action === "sonar-gate" && c.key.includes("HZ-0101"))).toHaveLength(3);
    expect(tools.count("revert")).toBe(0);
  });

  it("leaves an approve-tier fix on its branch with the preview, and never merges it", async () => {
    const { night, requests, tools } = released("ok");
    await night.start(1);
    await night.loop({ once: true });
    const r = await byNumber(requests, 111);
    expect(r.status).toBe("needs_you");
    expect(r.release).toMatchObject({ tier: "approve", state: "awaiting_approval", mergeSha: null });
    expect(r.release?.previewUrl).toMatch(/^https:\/\/heinzel-git-heinzel-hz-0111-/);
    expect(r.statusNote).toMatch(/\u7b49\u597d\u5927\u58ee\u770b\u8fc7\u518d\u4e0a\u7ebf/);
    expect(tools.calls.some((c) => c.action === "release" && c.key.includes("HZ-0111"))).toBe(false);
  });

  it("sends a merge that fails to the owner instead of releasing", async () => {
    const tools = new FakeTools({ mergeWorks: false });
    const { night, requests } = openNight(testConfig(), { tools });
    await night.start(1);
    await night.loop({ once: true });
    const r = await byNumber(requests, 101);
    expect(r.status).toBe("needs_you");
    expect(r.release?.state).toBe("release_failed");
    expect(tools.count("sonar-gate")).toBe(0);
  });
});

describe("notifications for requesters", () => {
  it("writes one row per event a requester cares about, with links, bilingual", async () => {
    const { night, requests } = released("ok");
    await night.start(1);
    await night.loop({ once: true });
    const all = requests.notifications();
    const of = async (n: number) => {
      const id = (await byNumber(requests, n)).id;
      return all.filter((x) => x.requestId === id);
    };
    expect((await of(101)).map((n) => n.kind)).toEqual(["fixing", "released"]);
    expect((await of(101))[1]).toMatchObject({ titleZh: "HZ-0101 \u5df2\u7ecf\u4e0a\u7ebf", titleEn: "HZ-0101 is live", link: "https://demo.aiyeban.com" });
    expect((await of(102)).map((n) => n.kind)).toEqual(["fixing", "preview"]);
    expect((await of(102))[1].link).toMatch(/^https:\/\/heinzel-demo-git-heinzel-hz-0102-/);
    expect((await of(102))[1].bodyZh).toMatch(/\u7b49\u597d\u5927\u58ee\u770b\u8fc7\u518d\u4e0a\u7ebf/);
    expect((await of(104)).map((n) => n.kind)).toEqual(["question"]);
    expect((await of(106)).map((n) => n.kind)).toEqual(["needs_owner"]);
    for (const n of all) expect(n.titleZh && n.titleEn && n.bodyZh && n.bodyEn).toBeTruthy();
  });

  it("writes a failed notification when the checks fail twice", async () => {
    const { night, requests } = openNight(testConfig(), { tools: new FakeTools({ checksPass: [false, false] }) });
    await night.start(1);
    await night.loop({ once: true });
    const id = (await byNumber(requests, 101)).id;
    const failed = requests.notifications().find((n) => n.requestId === id && n.kind === "failed");
    expect(failed?.bodyEn).toMatch(/tried twice/);
  });

  it("passes an answer from the owner on to the requester once", async () => {
    const config = testConfig();
    const first = openNight(config);
    await first.night.start(1);
    await first.night.loop({ once: true });
    const second = openNight(config);
    const message = await byNumber(second.requests, 106);
    await second.requests.postMessage(message.id, { askedBy: "owner", author: "\u597d\u5927\u58ee", question: null, body: "\u8c22\u8c22\u5218\u6821\u957f\uff01" });
    await second.night.start(1);
    await second.night.loop({ once: true });
    const third = openNight(config);
    await third.night.start(1);
    await third.night.loop({ once: true });
    const answered = third.requests.notifications().filter((n) => n.requestId === message.id && n.kind === "answered");
    expect(answered).toHaveLength(1);
    expect(answered[0].bodyZh).toBe("\u8c22\u8c22\u5218\u6821\u957f\uff01");
  });

  it("derives stable UUIDs, so a repeated write is the same row", () => {
    expect(noticeId("a:released")).toBe(noticeId("a:released"));
    expect(noticeId("a:released")).not.toBe(noticeId("a:fixing"));
    expect(noticeId("x")).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    const request = { id: "r", requestNumber: 7, userId: "u1" } as CrewRequest;
    expect(buildNotice("released", request, { key: "released", link: "javascript:alert(1)" })).toMatchObject({ userId: "u1", link: null });
  });
});
