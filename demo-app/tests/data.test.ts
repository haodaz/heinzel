import { describe, expect, it } from "vitest";
import {
  attendanceRate,
  latestTerm,
  loadDataset,
  monthInTerm,
  parseAttendanceCsv,
  parseClassesCsv,
  parseScoresCsv,
  summarizeScores,
  termOf,
  type ScoreRow,
  type Term,
} from "@/lib/data";

function score(students: number, average: number, passed: number, date = "2025-04-24"): ScoreRow {
  return { date, exam: "midterm", school: "P01", grade: 4, class: 1, subject: "math", students, average, passed };
}

function term(code: string, start: string, end: string): Term {
  return { code, name: { zh: code, en: code }, short: { zh: code, en: code }, start, end };
}

describe("CSV parsers", () => {
  it("read exam results, skipping the header and blank lines and handling CRLF", () => {
    const rows = parseScoresCsv(
      "date,exam,school,grade,class,subject,students,average,passed\r\n2025-04-24,midterm,P03,4,2,english,44,83.0,44\r\n\n",
    );
    expect(rows).toEqual([
      { date: "2025-04-24", exam: "midterm", school: "P03", grade: 4, class: 2, subject: "english", students: 44, average: 83, passed: 44 },
    ]);
  });

  it("read classes and attendance", () => {
    expect(parseClassesCsv("school,grade,class,students\nJ01,7,3,46\n")).toEqual([{ school: "J01", grade: 7, class: 3, students: 46 }]);
    expect(parseAttendanceCsv("month,school,grade,expected,present\n2025-10,P01,3,2112,2050\n")).toEqual([
      { month: "2025-10", school: "P01", grade: 3, expected: 2112, present: 2050 },
    ]);
  });
});

describe("summarizeScores and attendanceRate", () => {
  it("weights the average by students tested and counts passes", () => {
    const summary = summarizeScores([score(40, 80, 38), score(10, 60, 5)]);
    expect(summary.students).toBe(50);
    expect(summary.average).toBeCloseTo(76, 10);
    expect(summary.passRate).toBeCloseTo(43 / 50, 10);
  });

  it("has no average or pass rate without results", () => {
    expect(summarizeScores([])).toEqual({ students: 0, average: null, passRate: null });
  });

  it("divides present by expected student-days", () => {
    expect(attendanceRate([{ month: "2025-10", school: "P01", grade: 3, expected: 1000, present: 970 }])).toBeCloseTo(0.97, 10);
    expect(attendanceRate([])).toBeNull();
  });
});

describe("terms", () => {
  const autumn = term("2025-2026-1", "2025-09-01", "2026-01-23");
  const spring = term("2025-2026-2", "2026-03-02", "2026-07-03");

  it("finds the term of a day, first and last day included", () => {
    expect(termOf("2025-09-01", [autumn, spring])).toBe(autumn);
    expect(termOf("2026-07-03", [autumn, spring])).toBe(spring);
    expect(termOf("2026-02-10", [autumn, spring])).toBeUndefined();
  });

  it("knows which months a term covers", () => {
    expect(monthInTerm("2026-01", autumn)).toBe(true);
    expect(monthInTerm("2026-02", autumn)).toBe(false);
  });

  it("picks the newest term with results", () => {
    expect(latestTerm({ terms: [autumn, spring], scores: [score(1, 70, 1, "2025-11-13")] })).toBe(autumn);
    expect(latestTerm({ terms: [autumn, spring], scores: [] })).toBeUndefined();
  });
});

describe("the shipped dataset", () => {
  const dataset = loadDataset();

  it("has 8 schools, 9 grades, 4 subjects and 4 terms with names in both languages", () => {
    expect(dataset.schools).toHaveLength(8);
    expect(dataset.schools.filter((school) => school.level === "primary")).toHaveLength(5);
    expect(dataset.grades.map((grade) => grade.grade)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(dataset.subjects.map((subject) => subject.code)).toEqual(["chinese", "math", "english", "science"]);
    expect(dataset.terms).toHaveLength(4);
    for (const item of [...dataset.schools, ...dataset.grades, ...dataset.subjects, ...dataset.terms]) {
      expect(item.name.zh).not.toBe("");
      expect(item.name.en).not.toBe("");
    }
    expect(dataset.range).toEqual({ start: "2024-09-02", end: "2026-07-03" });
  });

  it("has exam results inside the terms, from grade 3 up, for known classes", () => {
    const classes = new Set(dataset.classes.map((item) => `${item.school}-${item.grade}-${item.class}`));
    expect(dataset.scores.length).toBeGreaterThan(1000);
    for (const row of dataset.scores) {
      expect(termOf(row.date, dataset.terms)).toBeDefined();
      expect(row.grade).toBeGreaterThanOrEqual(3);
      expect(classes.has(`${row.school}-${row.grade}-${row.class}`)).toBe(true);
      expect(row.average).toBeGreaterThan(0);
      expect(row.average).toBeLessThanOrEqual(100);
      expect(row.passed).toBeLessThanOrEqual(row.students);
    }
  });

  it("has attendance for every school, never more present than expected", () => {
    expect(new Set(dataset.attendance.map((row) => row.school)).size).toBe(8);
    expect(dataset.attendance.every((row) => row.present > 0 && row.present <= row.expected)).toBe(true);
  });

  it("has about 300 comments from teachers and parents, mostly in Chinese", () => {
    const schoolCodes = new Set(dataset.schools.map((school) => school.code));
    expect(dataset.feedback).toHaveLength(300);
    expect(dataset.feedback.every((comment) => schoolCodes.has(comment.school))).toBe(true);
    expect(new Set(dataset.feedback.map((comment) => comment.role))).toEqual(new Set(["parent", "teacher"]));
    const chinese = dataset.feedback.filter((comment) => comment.language === "zh").length;
    expect(chinese).toBeGreaterThan(dataset.feedback.length / 2);
    expect(chinese).toBeLessThan(dataset.feedback.length);
    expect(dataset.feedback.every((comment) => comment.rating >= 1 && comment.rating <= 5)).toBe(true);
  });

  it("is loaded once", () => {
    expect(loadDataset()).toBe(dataset);
  });
});
