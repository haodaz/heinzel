import { describe, expect, it } from "vitest";
import { scoreTrend } from "@/lib/analyses/scoreTrend";
import { loadDataset, type ScoreRow, type Subject, type Term } from "@/lib/data";

const SUBJECTS: Subject[] = [
  { code: "chinese", name: { zh: "语文", en: "Chinese" } },
  { code: "math", name: { zh: "数学", en: "Mathematics" } },
];

function term(code: string, start: string, end: string): Term {
  return { code, name: { zh: code, en: code }, short: { zh: code, en: code }, start, end };
}

const TERMS = [term("T1", "2025-02-17", "2025-06-27"), term("T2", "2025-09-01", "2026-01-23"), term("T3", "2026-03-02", "2026-07-03")];

function score(date: string, subject: string, students: number, average: number, passed = students): ScoreRow {
  return { date, exam: "final", school: "P01", grade: 4, class: 1, subject, students, average, passed };
}

describe("scoreTrend", () => {
  it("averages each subject per term, weighted by students tested", () => {
    const trend = scoreTrend({
      terms: TERMS,
      subjects: SUBJECTS,
      scores: [
        score("2025-04-24", "chinese", 30, 80, 30),
        score("2025-06-27", "chinese", 10, 60, 5),
        score("2025-06-27", "math", 40, 75, 36),
        score("2025-08-01", "math", 40, 10),
      ],
    });
    expect(trend).toHaveLength(1);
    const [first] = trend;
    expect(first.term.code).toBe("T1");
    expect(first.subjects.map((result) => result.subject.code)).toEqual(["chinese", "math"]);
    expect(first.subjects[0].average).toBeCloseTo(75, 10);
    expect(first.subjects[0].passRate).toBeCloseTo(35 / 40, 10);
    expect(first.overall).toMatchObject({ students: 80, average: 75 });
    expect(first.subjects.every((result) => result.change === null)).toBe(true);
  });

  it("skips terms without results and has no change for a subject without results", () => {
    const trend = scoreTrend({
      terms: TERMS,
      subjects: SUBJECTS,
      scores: [score("2025-04-24", "chinese", 30, 80), score("2026-04-23", "math", 30, 70)],
    });
    expect(trend.map((entry) => entry.term.code)).toEqual(["T1", "T3"]);
    expect(trend[1].subjects[0]).toMatchObject({ average: null, change: null });
    expect(trend[1].subjects[1].change).toBeNull();
  });

  it("has nothing without results", () => {
    expect(scoreTrend({ terms: TERMS, subjects: SUBJECTS, scores: [] })).toEqual([]);
  });

  it("covers the four terms of the shipped data without losing a student", () => {
    const dataset = loadDataset();
    const trend = scoreTrend(dataset);
    expect(trend).toHaveLength(4);
    expect(trend.every((entry) => entry.subjects.length === 4)).toBe(true);
    expect(trend.reduce((sum, entry) => sum + entry.overall.students, 0)).toBe(
      dataset.scores.reduce((sum, row) => sum + row.students, 0),
    );
    expect(trend.slice(1).every((entry) => entry.subjects.every((result) => result.change !== null))).toBe(true);
  });
});
