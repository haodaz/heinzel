// The pull-the-plug test, in miniature: kill the night at every checkpoint of every step, start it again,
// and check it resumes at the same request and step, repeats nothing finished, and ends where an unbroken night ends.

import { describe, expect, it } from "vitest";
import { SimulatedKill, type Checkpoint } from "../src/night.ts";
import { FakeTools } from "../src/tools.ts";
import type { StepRow } from "../src/types.ts";
import { openNight, testConfig } from "./helpers.ts";

// Every fix fails its first check, so the second try (fix 2, push 2, check 2) is covered too. HZ-0105's auto release
// fails SonarQube on main, so the revert is covered as well.
const toolOptions = { checksPass: [false, true], sonarGate: (sha: string) => (sha.includes("HZ-0105") ? ("error" as const) : ("ok" as const)) };

async function wholeNight(config = testConfig(), onCheckpoint?: (point: Checkpoint, step: { id: string }) => void, tools = new FakeTools(toolOptions)) {
  const p = openNight(config, { tools, ...(onCheckpoint ? { onCheckpoint } : {}) });
  await p.night.start(1);
  await p.night.loop({ once: true });
  return p;
}

async function outcome(p: Awaited<ReturnType<typeof wholeNight>>) {
  const requests = await p.requests.listRequests();
  const steps = await p.state.listSteps();
  return {
    statuses: requests.map((r) => `${r.requestNumber}:${r.status}`),
    // Night-level steps carry the run id, which holds the start second: compare them without it.
    steps: steps.map((s) => `${s.requestId ? s.id : `run:${s.step}:${s.attempt}`}:${s.status}`).sort(),
    messages: requests.map((r) => r.messages.length),
    releases: requests.map((r) => `${r.requestNumber}:${r.release?.tier ?? "-"}:${r.release?.state ?? "-"}`),
    // Notification ids are derived from (request, event), so a repeat after a restart cannot add one.
    notifications: p.requests.notifications().map((n) => n.id).sort(),
  };
}

describe("resume after a kill", async () => {
  // The unbroken night, and every checkpoint it passes.
  // A step's key without the run id (night-level step ids hold the run's start second).
  const keyOf = (row: { id: string }) => {
    const s = row as StepRow;
    return `${s.requestId ?? "run"}:${s.step}:${s.attempt}`;
  };
  const points: { point: Checkpoint; stepId: string; step: string }[] = [];
  const baseline = await wholeNight(testConfig(), (point, step) => points.push({ point, stepId: keyOf(step), step: (step as StepRow).step }));
  const expected = await outcome(baseline);
  const baselineCalls = baseline.tools.calls.length;

  it("passes checkpoints for every kind of step", () => {
    expect(new Set(points.map((p) => p.step))).toEqual(
      new Set(["triage", "brief", "worktree", "fix", "push", "check", "decide", "release", "sonar", "revert", "analyst", "report"]),
    );
    expect(expected.statuses).toContain("101:done");
    expect(expected.releases).toContain("105:auto:reverted");
  });

  it.each(points.map((p, i) => [i, p.step, p.point, p.stepId] as const))("kill #%i at %s/%s (%s)", async (_i, step, point, stepId) => {
    const config = testConfig();
    const tools = new FakeTools(toolOptions);
    let killed = false;
    await expect(
      wholeNight(
        config,
        (at, row) => {
          if (!killed && at === point && keyOf(row) === stepId) {
            killed = true;
            throw new SimulatedKill(`${step}/${point}`);
          }
        },
        tools,
      ),
    ).rejects.toThrow(SimulatedKill);

    const callsBefore = tools.calls.length;
    const restarted = await wholeNight(config, undefined, tools);
    // Same end state as the unbroken night.
    expect(await outcome(restarted)).toEqual(expected);
    // It resumed at the same request and step when the kill left it unfinished.
    if (point !== "done") expect(restarted.log.lines.some((l) => l.includes(`resuming ${step}`))).toBe(true);
    expect(restarted.log.lines[0]).toMatch(/resuming run/);
    // Nothing finished was repeated: at most the one unfinished step's tool action runs twice.
    const extra = tools.calls.length - baselineCalls;
    expect(extra).toBeLessThanOrEqual(point === "after-work" ? 3 : 0);
    expect(callsBefore).toBeLessThanOrEqual(baselineCalls);
  });
});
