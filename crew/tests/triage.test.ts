import { describe, expect, it } from "vitest";
import { Crew, extractJson } from "../src/agents.ts";
import { classifyText } from "../src/fakeBrain.ts";
import { createCrewModel } from "../src/model.ts";
import { FakeTools } from "../src/tools.ts";
import { openNight, testConfig } from "./helpers.ts";

describe("triage classification (fake model rules)", () => {
  it.each([
    ["成绩查询里三年级数学的及格率算错了，显示 85%。", "bug"],
    ["提交后显示报错 500，无法报名。", "bug"],
    ["The export button is broken on the notices page", "bug"],
    ["成绩趋势图的平均分在切换学期以后不更新", "bug"],
    ["学校对比页面能不能加一个按出勤率排序？", "iteration"],
    ["Please add a filter by grade to the course list", "iteration"],
    ["通知页面颜色太暗了，不好看", "taste"],
    ["it's weird", "vague"],
    ["这个", "vague"],
    ["How do I export the read receipts of a notice?", "question"],
    ["怎么修改已经发出的通知", "question"],
    ["好大壮，辛苦了，谢谢你们这周的工作！", "message"],
  ])("%s -> %s", (text, kind) => {
    expect(classifyText(text).kind).toBe(kind);
  });

  it("marks big changes as not small", () => {
    expect(classifyText("整个看板重做一下，加一个新模块").small).toBe(false);
    expect(classifyText("加一个导出按钮").small).toBe(true);
  });

  it("ignores the page line and the product note", () => {
    expect(classifyText("页面: https://demo.aiyeban.com/x\n嗯\n\n—— 产品 / Product: notice (guessed)").kind).toBe("vague");
  });
});

describe("the triage agent on Omega", () => {
  const crew = () => new Crew(createCrewModel(testConfig(), { fake: true }), new FakeTools());

  it("hands a bug to the dispatcher with omega_handoff", async () => {
    const call = await crew().triage({ hz: "HZ-0001", request: { text: "按钮点了没反应，报错" }, text: "按钮点了没反应，报错", suggestedProject: "notice", projects: ["notice", "other"] });
    expect(call.value).toMatchObject({ kind: "bug", projectId: "notice" });
    expect(call.handoff).toMatchObject({ toAgentId: "dispatcher" });
    expect(call.costUsd).toBeGreaterThan(0);
  });

  it("asks a vague request where, what and when it is done, and does not hand off", async () => {
    const call = await crew().triage({ hz: "HZ-0002", request: { text: "it's weird", language: "en" }, text: "it's weird", suggestedProject: "other", projects: ["other"] });
    expect(call.value.kind).toBe("vague");
    expect(call.value.question).toMatch(/Where.*instead.*done/s);
    expect(call.handoff).toBeNull();
  });

  it("reads JSON out of a chatty answer", () => {
    expect(extractJson('Sure! {"kind":"bug","small":true} hope that helps')).toEqual({ kind: "bug", small: true });
    expect(extractJson("no json")).toBeNull();
  });
});

describe("triage in the night", () => {
  it("sets statuses, posts follow-up questions as 'triage' and leaves messages for the owner", async () => {
    const { night, requests } = openNight(testConfig());
    await night.start(1);
    await night.cycle();
    const byNumber = new Map((await requests.listRequests()).map((r) => [r.requestNumber, r]));
    expect(byNumber.get(104)?.status).toBe("triaged");
    expect(byNumber.get(104)?.messages[0]).toMatchObject({ askedBy: "triage" });
    expect(byNumber.get(103)?.status).toBe("needs_you");
    expect(byNumber.get(103)?.messages[0].body).toMatch(/好大壮/);
    expect(byNumber.get(106)?.status).toBe("needs_you");
    expect(byNumber.get(106)?.messages).toHaveLength(0);
    expect(byNumber.get(108)?.status).toBe("needs_you");
    expect(byNumber.get(101)?.status).toBe("done");
  });

  it("triages a vague request again once the requester answers", async () => {
    const config = testConfig();
    const first = openNight(config);
    await first.night.start(1);
    await first.night.cycle();
    await first.night.finish();
    const vague = (await first.requests.listRequests()).find((r) => r.requestNumber === 104);
    expect(vague?.status).toBe("triaged");
    const second = openNight(config);
    const data = (await second.requests.listRequests()).find((r) => r.requestNumber === 104);
    if (!data) throw new Error("missing");
    // The requester answers in the thread (as the intake writes it).
    await second.requests.postMessage(data.id, { askedBy: "triage", author: "Tom", question: "where?", body: "On the scores page the pass rate shows the wrong number, it crashes" });
    await second.night.start(1);
    await second.night.cycle();
    const steps = (await second.state.listSteps()).filter((s) => s.requestId === data.id && s.step === "triage");
    expect(steps.map((s) => s.attempt)).toEqual([1, 2]);
  });
});
