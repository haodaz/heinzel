import { OmegaSpendBudgetExceededError } from "@future-agi/omega-core";
import { describe, expect, it } from "vitest";
import { Crew } from "../src/agents.ts";
import { createCrewModel } from "../src/model.ts";
import { FakeTools } from "../src/tools.ts";
import { openNight, testConfig } from "./helpers.ts";

describe("budget cap", () => {
  it("refuses a model call that would cross the budget, before it is sent", async () => {
    const config = testConfig({ budgetUsd: 0.05 });
    const model = createCrewModel(config, { fake: true, spentSoFarUsd: 0.049 });
    const crew = new Crew(model, new FakeTools());
    await expect(crew.triage({ hz: "HZ-1", request: {}, text: "报错了", suggestedProject: "other", projects: ["other"] })).rejects.toBeInstanceOf(
      OmegaSpendBudgetExceededError,
    );
    expect(model.spentUsd()).toBeCloseTo(0.049, 6);
  });

  it("stops model work when the budget is reached, leaves the rest untouched and still writes the report", async () => {
    const config = testConfig({ budgetUsd: 0.012 });
    const { night, requests, state, log } = openNight(config);
    await night.start(1);
    const report = await night.loop({ once: true });
    expect(night.budgetStopped).toBe(true);
    const statuses = (await requests.listRequests()).map((r) => r.status);
    expect(statuses).toContain("new");
    const steps = await state.listSteps();
    const total = steps.reduce((sum, s) => sum + s.costUsd, 0);
    expect(total).toBeLessThanOrEqual(0.012 + 1e-9);
    expect(steps.some((s) => s.status === "started" && s.summary?.startsWith("stopped: budget"))).toBe(true);
    expect(report.summary.budgetStopped).toBe(true);
    expect(log.lines.some((l) => l.includes("budget of $0.012 reached"))).toBe(true);
  });

  it("carries the night's spend over a restart, so a second run cannot spend the budget again", async () => {
    const config = testConfig({ budgetUsd: 0.012 });
    const first = openNight(config);
    await first.night.start(1);
    await first.night.loop({ once: true });
    const second = openNight(config);
    await second.night.start(1);
    await second.night.loop({ once: true });
    const total = (await second.state.listSteps()).reduce((sum, s) => sum + s.costUsd, 0);
    expect(total).toBeLessThanOrEqual(0.012 + 1e-9);
    expect(second.night.budgetStopped).toBe(true);
  });
});
