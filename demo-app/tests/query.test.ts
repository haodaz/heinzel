import { describe, expect, it } from "vitest";
import { loadDataset, summarizeScores } from "@/lib/data";
import { PAGE_SIZE, parseFilters, queryHref, runQuery, type QueryFilters } from "@/lib/query";

const dataset = loadDataset();

function filters(overrides: Partial<QueryFilters> = {}): QueryFilters {
  return { from: "2024-09-02", to: "2026-07-03", school: "", grade: "", subject: "", term: "", page: 1, swapped: false, ...overrides };
}

describe("parseFilters", () => {
  it("defaults to both school years, all schools, grades and subjects, page 1", () => {
    expect(parseFilters({}, dataset)).toEqual(filters());
  });

  it("keeps valid values and takes the first of repeated ones", () => {
    expect(
      parseFilters(
        { from: "2025-09-01", to: ["2026-01-23", "2026-07-03"], school: "5", grade: "7", subject: "math", term: "2025-2026-1", page: "2" },
        dataset,
      ),
    ).toEqual(filters({ from: "2025-09-01", to: "2026-01-23", school: "5", grade: "7", subject: "math", term: "2025-2026-1", page: 2 }));
  });

  it("takes the term's days when no dates are given", () => {
    expect(parseFilters({ term: "2024-2025-2" }, dataset)).toMatchObject({ from: "2025-02-17", to: "2025-06-27", term: "2024-2025-2" });
  });

  it("clamps dates to the data and ignores malformed ones", () => {
    expect(parseFilters({ from: "2023-06-01", to: "2027-01-01" }, dataset)).toMatchObject({ from: "2024-09-02", to: "2026-07-03" });
    expect(parseFilters({ from: "March", to: "2025-13" }, dataset)).toMatchObject({ from: "2024-09-02", to: "2026-07-03" });
  });

  it("swaps dates given in the wrong order and says so", () => {
    expect(parseFilters({ from: "2025-05-10", to: "2025-05-01" }, dataset)).toMatchObject({
      from: "2025-05-01",
      to: "2025-05-10",
      swapped: true,
    });
  });

  it("drops an unknown grade, subject or term and a bad page number", () => {
    expect(parseFilters({ grade: "10", subject: "art", term: "2030-2031-1", page: "-3" }, dataset)).toMatchObject({
      grade: "",
      subject: "",
      term: "",
      page: 1,
    });
    expect(parseFilters({ page: "abc" }, dataset).page).toBe(1);
  });
});

describe("runQuery", () => {
  it("filters by school, grade, subject and dates", () => {
    const result = runQuery(dataset, filters({ from: "2025-09-01", to: "2026-01-23", school: "5", grade: "7", subject: "math" }));
    // Yunxi No. 2 Middle School: 6 classes in grade 7, monthly test, midterm and final.
    expect(result.matchCount).toBe(18);
    expect(result.rows.every((row) => row.school === "J01" && row.grade === 7 && row.subject === "math")).toBe(true);
    expect(new Set(result.rows.map((row) => row.exam))).toEqual(new Set(["monthly", "midterm", "final"]));
  });

  it("includes both ends of the date range", () => {
    const result = runQuery(dataset, filters({ from: "2026-01-23", to: "2026-03-26", school: "6", grade: "8", subject: "english" }));
    expect(new Set(result.rows.map((row) => row.date))).toEqual(new Set(["2026-01-23", "2026-03-26"]));
  });

  it("lists the newest exam first, then by school, grade, class and subject order", () => {
    const [first, second, , , fifth] = runQuery(dataset, filters({ from: "2026-04-23", to: "2026-07-03" })).rows;
    expect(first).toMatchObject({ date: "2026-07-03", school: "P01", grade: 3, class: 1, subject: "chinese" });
    expect(second).toMatchObject({ date: "2026-07-03", school: "P01", grade: 3, class: 1, subject: "math" });
    expect(fifth).toMatchObject({ date: "2026-07-03", school: "P01", grade: 3, class: 2, subject: "chinese" });
  });

  it("summarizes a result that fits on one page", () => {
    const result = runQuery(dataset, filters({ from: "2025-09-01", to: "2026-01-23", school: "5", grade: "7", subject: "math" }));
    expect(result.pageCount).toBe(1);
    expect(result.summary).toEqual(summarizeScores(result.rows));
    expect(result.summary.average).toBeGreaterThan(50);
  });

  it("shows each class's own result", () => {
    const result = runQuery(dataset, filters({ from: "2025-04-24", to: "2025-04-24", school: "2", grade: "4", subject: "english" }));
    const row = result.rows.find((item) => item.class === 2);
    expect(row).toMatchObject({ students: 44, average: 83, passed: 44 });
  });

  it("pages through the rows and stops at the last page", () => {
    const page2 = runQuery(dataset, filters({ page: 2 }));
    expect(page2.rows).toHaveLength(PAGE_SIZE);
    expect(page2.pageCount).toBe(Math.ceil(dataset.scores.length / PAGE_SIZE));

    const beyond = runQuery(dataset, filters({ page: 9999 }));
    expect(beyond.page).toBe(beyond.pageCount);
    expect(beyond.rows.length).toBeGreaterThan(0);
  });

  it("returns no rows and no average when nothing matches", () => {
    const empty = { ...dataset, scores: [] };
    expect(runQuery(empty, filters())).toMatchObject({
      rows: [],
      matchCount: 0,
      page: 1,
      pageCount: 1,
      summary: { students: 0, average: null, passRate: null },
    });
  });
});

describe("queryHref", () => {
  it("keeps the filters and adds the page", () => {
    expect(queryHref(filters({ school: "4", grade: "5", subject: "science", term: "2025-2026-1" }), 3)).toBe(
      "/query?from=2024-09-02&to=2026-07-03&school=4&grade=5&subject=science&term=2025-2026-1&page=3",
    );
    expect(queryHref(filters(), 1)).toBe("/query?from=2024-09-02&to=2026-07-03");
  });
});
