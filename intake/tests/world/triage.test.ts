import { describe, expect, it } from "vitest";
import { KIND_GUIDE, REQUEST_KINDS, classifyRequest, countKinds } from "@/lib/world/triage";

describe("the receptionist's first read", () => {
  it.each([
    ["导出按钮点了没反应，控制台报错", "bug"],
    ["The export button doesn't work on the scores page", "bug"],
    ["想看三年级数学平均分的趋势", "data"],
    ["How many students were absent in October?", "data"],
    ["首页的颜色太暗了，字体也小，想换个风格", "taste"],
    ["The header font looks too heavy", "taste"],
    ["帮我写一份给家长的使用说明", "document"],
    ["Please write up a short guide for new teachers", "document"],
    ["这个看板的出勤率是怎么来的？", "question"],
    ["Why do the two schools have the same name?", "question"],
    ["改一下", "vague"],
    ["随便看看这个页面吧，我也说不清楚具体想要什么", "vague"],
  ] as const)("reads %j as %s", (text, kind) => {
    expect(classifyRequest(text)).toBe(kind);
  });

  it("ignores the demo page line and reads what follows", () => {
    expect(classifyRequest("页面: https://demo.aiyeban.com/query?school=3\n\n这里的平均分算错了")).toBe("bug");
    expect(classifyRequest("Page: https://demo.aiyeban.com/\n\n")).toBe("vague");
  });

  it("sends every kind to someone who asks the follow-up", () => {
    for (const kind of REQUEST_KINDS) expect(KIND_GUIDE[kind]).toBeTruthy();
    expect(KIND_GUIDE.data).toBe("analyst");
    expect(KIND_GUIDE.bug).toBe("fixer");
    // the Product Creator decides taste, but she does not chat in the workshop: the receptionist asks for an example
    expect(KIND_GUIDE.taste).toBe("reception");
  });

  it("counts the kinds for the analyst's themes", () => {
    expect(countKinds(["点保存的时候报错了", "平均分趋势是多少", "x"])).toEqual({
      bug: 1,
      taste: 0,
      data: 1,
      document: 0,
      question: 0,
      vague: 1,
    });
  });
});
