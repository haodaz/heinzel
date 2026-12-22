// The score query: filters from the URL, matching exam results, one page of them and their summary.

import { summarizeScores, type Dataset, type DateRange, type ScoreRow, type ScoreSummary, type Subject } from "./data";

export const PAGE_SIZE = 50;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export type SearchParams = Record<string, string | string[] | undefined>;

/** Subjects the query form offers beyond the dataset's own; they may have no exam results yet. */
const EXTRA_QUERY_SUBJECTS: readonly Subject[] = [{ code: "pe", name: { zh: "体育", en: "Physical Education" } }];

/** The subjects in the query form's dropdown: the dataset's subjects, then any extra ones it lacks. */
export function querySubjects(dataset: Pick<Dataset, "subjects">): Subject[] {
  const known = new Set(dataset.subjects.map((subject) => subject.code));
  return [...dataset.subjects, ...EXTRA_QUERY_SUBJECTS.filter((subject) => !known.has(subject.code))];
}

export interface QueryFilters {
  from: string;
  to: string;
  /** Position of the school in the school list, or "" for all schools. */
  school: string;
  /** Grade number such as "7", or "" for all grades. */
  grade: string;
  /** Subject code, or "" for all subjects. */
  subject: string;
  /** Term code chosen in the form, or "" for none; the dates do the filtering. */
  term: string;
  page: number;
  /** True when the dates came in the wrong order and were swapped. */
  swapped: boolean;
}

export interface QueryResult {
  rows: ScoreRow[];
  matchCount: number;
  page: number;
  pageCount: number;
  /** Students tested, average score and pass rate of all matching results. */
  summary: ScoreSummary;
}

function firstValue(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

function clampDate(value: string, range: DateRange, fallback: string): string {
  if (!ISO_DATE.test(value)) {
    return fallback;
  }
  if (value < range.start) {
    return range.start;
  }
  return value > range.end ? range.end : value;
}

export function parseFilters(params: SearchParams, dataset: Dataset): QueryFilters {
  const { range } = dataset;
  const term = dataset.terms.find((item) => item.code === firstValue(params.term));
  const from = clampDate(firstValue(params.from), range, term?.start ?? range.start);
  const to = clampDate(firstValue(params.to), range, term?.end ?? range.end);
  const grade = firstValue(params.grade);
  const subject = firstValue(params.subject);
  const page = parseInt(firstValue(params.page), 10);
  return {
    from: from <= to ? from : to,
    to: from <= to ? to : from,
    school: firstValue(params.school),
    grade: dataset.grades.some((item) => String(item.grade) === grade) ? grade : "",
    subject: querySubjects(dataset).some((item) => item.code === subject) ? subject : "",
    term: term?.code ?? "",
    page: Number.isInteger(page) && page > 0 ? page : 1,
    swapped: from > to,
  };
}

export function runQuery(dataset: Dataset, filters: QueryFilters): QueryResult {
  const schoolIndex = Number(filters.school);
  const school = schoolIndex ? dataset.schools[schoolIndex] : undefined;
  const grade = filters.grade === "" ? undefined : Number(filters.grade);
  const schoolOrder = new Map(dataset.schools.map((item, index) => [item.code, index]));
  const subjectOrder = new Map(dataset.subjects.map((item, index) => [item.code, index]));

  const matching = dataset.scores.filter(
    (row) =>
      row.date >= filters.from &&
      row.date <= filters.to &&
      (school === undefined || row.school === school.code) &&
      (grade === undefined || row.grade === grade) &&
      (filters.subject === "" || row.subject === filters.subject),
  );
  matching.sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      (schoolOrder.get(a.school) ?? 0) - (schoolOrder.get(b.school) ?? 0) ||
      a.grade - b.grade ||
      a.class - b.class ||
      (subjectOrder.get(a.subject) ?? 0) - (subjectOrder.get(b.subject) ?? 0),
  );

  const pageCount = Math.max(1, Math.ceil(matching.length / PAGE_SIZE));
  const page = Math.min(filters.page, pageCount);
  const rows = matching.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  return { rows, matchCount: matching.length, page, pageCount, summary: summarizeScores(rows) };
}

/** Link to the same query on another page. */
export function queryHref(filters: QueryFilters, page: number): string {
  const params = new URLSearchParams({ from: filters.from, to: filters.to });
  for (const name of ["school", "grade", "subject", "term"] as const) {
    if (filters[name] !== "") {
      params.set(name, filters[name]);
    }
  }
  if (page > 1) {
    params.set("page", String(page));
  }
  return `/query?${params.toString()}`;
}
