import { describe, expect, it } from "vitest";
import { SAMPLE_DRAFT } from "@/lib/sampleDraft";
import { plainWords, scoreSentence, splitSentences, tidyDraft, translatePhrase } from "@/lib/tidy";

describe("tidy up: the summary", () => {
  const result = tidyDraft(SAMPLE_DRAFT.body, SAMPLE_DRAFT.title);

  it("keeps the three sentences with the most facts, in their order, without greetings and asides", () => {
    expect(result.summary).toEqual([
      "本学期的秋季运动会将于12月26日（周五）上午8:30在学校操场举行。",
      "请孩子当天穿校服和运动鞋，带水杯和帽子，不要带零食。",
      "参加项目的同学请在12月24日（周三）前把报名表交给班主任。",
    ]);
  });

  it("scores dates, places, things to bring and deadlines above thank-yous", () => {
    expect(scoreSentence("谢谢大家的配合")).toBeLessThan(0);
    expect(scoreSentence("天气不错")).toBe(0);
    expect(scoreSentence("请在12月24日前交报名表")).toBeGreaterThan(scoreSentence("请带水杯"));
  });

  it("splits Chinese and English sentences, and keeps times such as 8:30 whole", () => {
    expect(splitSentences("第一句。第二句！8:30 集合\nThird one. Fourth?")).toEqual([
      "第一句",
      "第二句",
      "8:30 集合",
      "Third one",
      "Fourth",
    ]);
  });

  it("returns nothing to show for an empty draft", () => {
    const empty = tidyDraft("   ");
    expect(empty.summary).toEqual([]);
    expect(empty.facts).toEqual([]);
  });
});

describe("tidy up: key facts and the big-type version", () => {
  const result = tidyDraft(SAMPLE_DRAFT.body, SAMPLE_DRAFT.title);

  it("pulls out what, when, where, what to bring, the deadline and the cost", () => {
    expect(result.facts.map((fact) => [fact.kind, fact.zh])).toEqual([
      ["what", "秋季运动会"],
      ["when", "12月26日（周五）上午8:30"],
      ["where", "学校操场"],
      ["bring", "穿校服和运动鞋，带水杯和帽子，不要带零食"],
      ["deadline", "12月24日（周三）前把报名表交给班主任"],
      ["money", "午餐费用每人15元"],
    ]);
  });

  it("writes the facts first with plain labels, then the other points in short plain sentences", () => {
    expect(result.bigType.slice(0, 3)).toEqual([
      { label: "什么事", text: "秋季运动会" },
      { label: "时间", text: "12月26日（周五）上午8:30" },
      { label: "地点", text: "学校操场" },
    ]);
    expect(result.bigType.filter((line) => line.label === null).map((line) => line.text)).toContain("如果下雨。");
    expect(plainWords("届时请务必携带雨具")).toBe("到时候请一定要带雨具");
  });
});

describe("tidy up: the English version", () => {
  it("fills the template with translated facts", () => {
    const { lines, keptInChinese } = tidyDraft(SAMPLE_DRAFT.body, SAMPLE_DRAFT.title).english;
    expect(lines[0]).toBe("Dear parents,");
    expect(lines).toContain("What: Autumn sports day");
    expect(lines).toContain("When: Friday 26 December, 8:30 am");
    expect(lines).toContain("Where: school playground");
    expect(lines).toContain("Deadline: hand in the sign-up form to the class teacher by Wednesday 24 December");
    expect(lines).toContain("Also: If it rains, sports day moves to next Monday.");
    expect(lines.at(-1)).toMatch(/^Thank you/);
    expect(keptInChinese).toEqual([]);
  });

  it("translates dates, weekdays, times and amounts", () => {
    expect(translatePhrase("12月3日（星期四）下午3点半").text).toBe("Thursday 3 December, 3:30 pm");
    expect(translatePhrase("明天上午10:00").text).toBe("tomorrow, 10:00 am");
    expect(translatePhrase("每人20元").text).toBe("per person 20 yuan");
    expect(translatePhrase("请联系李老师")).toEqual({ text: "please contact Teacher Li", complete: true });
  });

  it("keeps words outside the glossary in Chinese instead of guessing", () => {
    expect(translatePhrase("请家长检查孩子的指甲").complete).toBe(false);
    const result = tidyDraft("周五下午3点开家长会。请提前了解孩子的近况和心理变化。");
    expect(result.english.lines).toContain("When: Friday, 3:00 pm");
    expect(result.english.keptInChinese).toEqual(["请提前了解孩子的近况和心理变化。"]);
  });

  it("marks a fact it cannot translate as Chinese and keeps the amount", () => {
    const money = tidyDraft("材料费每人30元。").facts.find((fact) => fact.kind === "money");
    expect(money).toEqual({ kind: "money", zh: "材料费每人30元", en: "30 yuan (in Chinese)" });
  });
});
