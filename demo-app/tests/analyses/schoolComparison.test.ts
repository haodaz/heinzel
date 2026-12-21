import { describe, expect, it } from "vitest";
import { schoolComparison } from "@/lib/analyses/schoolComparison";
import { loadDataset, type AttendanceRow, type School, type ScoreRow, type Term } from "@/lib/data";

function school(code: string): School {
  return { code, name: { zh: code, en: code }, level: "primary" };
}

function score(schoolCode: string, date: string, average: number, students = 40, passed = students): ScoreRow {
  return { date, exam: "final", school: schoolCode, grade: 4, class: 1, subject: "math", students, average, passed };
}

function attendance(schoolCode: string, month: string, expected: number, present: number): AttendanceRow {
  return { month, school: schoolCode, grade: 4, expected, present };
}

const TERMS: Term[] = [
  { code: "T1", name: { zh: "T1", en: "T1" }, short: { zh: "T1", en: "T1" }, start: "2025-09-01", end: "2026-01-23" },
  { code: "T2", name: { zh: "T2", en: "T2" }, short: { zh: "T2", en: "T2" }, start: "2026-03-02", end: "2026-07-03" },
];

describe("schoolComparison", () => {
  const dataset = {
    schools: [school("A"), school("B"), school("C")],
    terms: TERMS,
    scores: [
      score("A", "2026-04-23", 70, 40, 30),
      score("B", "2026-07-03", 85),
      score("B", "2025-11-13", 50),
      score("X", "2026-04-23", 99),
    ],
    attendance: [attendance("A", "2026-05", 1000, 950), attendance("A", "2025-10", 1000, 500)],
  };

  it("ranks the schools in the newest term with results, by average score", () => {
    const { term, ranking } = schoolComparison(dataset);
    expect(term?.code).toBe("T2");
    expect(ranking.map(({ school: { code }, rank, average }) => ({ code, rank, average }))).toEqual([
      { code: "B", rank: 1, average: 85 },
      { code: "A", rank: 2, average: 70 },
      { code: "C", rank: 3, average: null },
    ]);
    expect(ranking[1].passRate).toBeCloseTo(0.75, 10);
    expect(ranking[1].attendance).toBeCloseTo(0.95, 10);
    expect(ranking[0].attendance).toBeNull();
  });

  it("can rank another term", () => {
    const { ranking } = schoolComparison(dataset, TERMS[0]);
    expect(ranking[0]).toMatchObject({ average: 50, attendance: null });
    expect(ranking[0].school.code).toBe("B");
  });

  it("splits the shipped schools into top 3, middle and bottom 3", () => {
    const { term, ranking } = schoolComparison(loadDataset());
    expect(term?.code).toBe("2025-2026-2");
    expect(ranking).toHaveLength(8);
    expect(ranking.map((entry) => entry.group)).toEqual(["top", "top", "top", "middle", "middle", "bottom", "bottom", "bottom"]);
    for (let index = 1; index < ranking.length; index += 1) {
      expect(ranking[index - 1].average ?? 0).toBeGreaterThanOrEqual(ranking[index].average ?? 0);
    }
    expect(ranking.every((entry) => entry.attendance !== null && entry.attendance > 0.9)).toBe(true);
  });
});
