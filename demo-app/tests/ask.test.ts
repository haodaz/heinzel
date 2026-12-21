import { describe, expect, it } from "vitest";
import { answerQuestion, EXAMPLE_QUESTIONS, measure, parseQuestion, queryLinkFor, suggestFollowUps } from "@/lib/ask";
import { loadDataset } from "@/lib/data";

const dataset = loadDataset();

function ask(text: string) {
  return answerQuestion(dataset, parseQuestion(text, dataset));
}

describe("parseQuestion", () => {
  it("reads a change question in Chinese", () => {
    const parsed = parseQuestion("哪所学校数学进步最大？", dataset);
    expect(parsed.subject?.code).toBe("math");
    expect(parsed.intent).toBe("change");
    expect(parsed.direction).toBe("high");
    expect(parsed.metric).toBe("average");
    expect(parsed.school).toBeUndefined();
    expect(parsed.understood).toBe(true);
  });

  it("reads grade, subject and metric", () => {
    const parsed = parseQuestion("三年级英语及格率", dataset);
    expect(parsed.grade).toBe(3);
    expect(parsed.subject?.code).toBe("english");
    expect(parsed.metric).toBe("passRate");
    expect(parsed.intent).toBe("value");
  });

  it("finds schools by full name, short name and nickname", () => {
    expect(parseQuestion("云溪湖畔小学的平均分", dataset).school?.code).toBe("P04");
    expect(parseQuestion("湖畔各科平均分", dataset).school?.code).toBe("P04");
    expect(parseQuestion("实验中学英语", dataset).school?.code).toBe("J02");
    expect(parseQuestion("实验小学英语", dataset).school?.code).toBe("P01");
    expect(parseQuestion("二中出勤率", dataset).school?.code).toBe("J01");
    expect(parseQuestion("Nanhu Junior High science", dataset).school?.code).toBe("J03");
  });

  it("does not mistake 第一学期 for a school", () => {
    expect(parseQuestion("2025—2026学年第一学期数学", dataset).school).toBeUndefined();
    expect(parseQuestion("2025—2026学年第一学期数学", dataset).term?.code).toBe("2025-2026-1");
  });

  it("reads junior grade names and terms", () => {
    const parsed = parseQuestion("初二 2025秋 出勤率", dataset);
    expect(parsed.grade).toBe(8);
    expect(parsed.term?.code).toBe("2025-2026-1");
    expect(parsed.metric).toBe("attendance");
    expect(parseQuestion("上学期语文", dataset).term?.code).toBe("2025-2026-1");
  });

  it("reads English questions", () => {
    const parsed = parseQuestion("Which school has the lowest Grade 5 science pass rate in fall 2024?", dataset);
    expect(parsed.intent).toBe("rank");
    expect(parsed.direction).toBe("low");
    expect(parsed.grade).toBe(5);
    expect(parsed.subject?.code).toBe("science");
    expect(parsed.metric).toBe("passRate");
    expect(parsed.term?.code).toBe("2024-2025-1");
    expect(parseQuestion("maths trend", dataset).intent).toBe("trend");
  });

  it("says when it understood nothing", () => {
    expect(parseQuestion("今天天气怎么样", dataset).understood).toBe(false);
    expect(parseQuestion("", dataset).understood).toBe(false);
  });
});

describe("answerQuestion", () => {
  it("ranks schools by their gain since the previous term", () => {
    const answer = ask("哪所学校数学进步最大？");
    expect(answer.term?.code).toBe("2025-2026-2");
    expect(answer.previousTerm?.code).toBe("2025-2026-1");
    expect(answer.breakdown).toBe("school");
    expect(answer.groups).toHaveLength(8);
    const values = answer.groups.map((group) => group.value);
    expect(values).toEqual([...values].sort((a, b) => b - a));
    const top = answer.groups[0];
    const school = top?.key ?? "";
    const now = measure(dataset, "average", { school, subject: "math", term: answer.term });
    const before = measure(dataset, "average", { school, subject: "math", term: answer.previousTerm });
    expect(top?.value).toBeCloseTo((now ?? 0) - (before ?? 0), 6);
  });

  it("answers a value question for the whole district, broken down by school", () => {
    const answer = ask("三年级英语及格率");
    expect(answer.overall).toBeGreaterThan(0);
    expect(answer.overall).toBeLessThanOrEqual(1);
    // Grade 3 is taught at the five primary schools only.
    expect(answer.groups.map((group) => group.key).sort((a, b) => a.localeCompare(b))).toEqual(["P01", "P02", "P03", "P04", "P05"]);
    expect(answer.matchCount).toBeGreaterThan(0);
  });

  it("breaks one school down by subject, or by grade for attendance", () => {
    expect(ask("湖畔小学平均分").breakdown).toBe("subject");
    const attendance = ask("湖畔小学出勤率");
    expect(attendance.breakdown).toBe("grade");
    expect(attendance.groups).toHaveLength(6);
    expect(attendance.matchCount).toBe(0);
  });

  it("puts the lowest first for low rank questions", () => {
    const answer = ask("哪所学校科学平均分最低？");
    const values = answer.groups.map((group) => group.value);
    expect(values).toEqual([...values].sort((a, b) => a - b));
  });

  it("follows a trend over every term, one series per subject", () => {
    const answer = ask("全区平均分趋势");
    expect(answer.breakdown).toBe("term");
    expect(answer.terms).toHaveLength(4);
    expect(answer.series.map((line) => line.key)).toEqual(["chinese", "math", "english", "science"]);
    expect(ask("初二出勤率的变化趋势").series).toHaveLength(1);
  });

  it("finds no data for grades without exams", () => {
    const answer = ask("一年级数学平均分");
    expect(answer.groups).toEqual([]);
    expect(answer.overall).toBeNull();
  });

  it("has no previous term to compare the first term with", () => {
    const answer = ask("2024秋季哪所学校数学进步最大");
    expect(answer.previousTerm).toBeUndefined();
    expect(answer.groups).toEqual([]);
  });
});

describe("queryLinkFor", () => {
  it("carries the filters to the score query", () => {
    expect(queryLinkFor(ask("三年级英语及格率"), dataset)).toBe("/query?term=2025-2026-2&grade=3&subject=english");
    expect(queryLinkFor(ask("湖畔小学平均分"), dataset)).toBe("/query?term=2025-2026-2&school=3");
  });
});

describe("suggestFollowUps", () => {
  it.each(["zh", "en"] as const)("suggests three new questions the parser understands in %s", (locale) => {
    for (const question of EXAMPLE_QUESTIONS[locale]) {
      const answer = ask(question);
      const followUps = suggestFollowUps(answer, dataset, locale);
      expect(followUps, question).toHaveLength(3);
      expect(new Set(followUps).size).toBe(3);
      for (const followUp of followUps) {
        expect(followUp).not.toBe(question);
        expect(parseQuestion(followUp, dataset).understood, followUp).toBe(true);
      }
    }
  });

  it("drills into the top school first", () => {
    const answer = ask("哪所学校数学进步最大？");
    const top = answer.groups[0]?.label.zh ?? "";
    expect(suggestFollowUps(answer, dataset, "zh")[0]).toBe(`${top}数学平均分`);
  });

  it("answers every example question with data", () => {
    for (const question of [...EXAMPLE_QUESTIONS.zh, ...EXAMPLE_QUESTIONS.en]) {
      const answer = ask(question);
      expect(answer.groups.length + answer.series.length, question).toBeGreaterThan(0);
    }
  });
});
