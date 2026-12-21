// School comparison: schools ranked by average score in one term, with pass rate and attendance.

import { attendanceRate, latestTerm, monthInTerm, summarizeScores, type Dataset, type School, type Term } from "../data";

export const HIGHLIGHT_COUNT = 3;

export type RankGroup = "top" | "middle" | "bottom";

export interface SchoolRank {
  school: School;
  rank: number;
  /** Average score weighted by students tested; null without results in the term. */
  average: number | null;
  passRate: number | null;
  attendance: number | null;
  group: RankGroup;
}

export interface SchoolComparison {
  term: Term | undefined;
  ranking: SchoolRank[];
}

function groupOf(index: number, count: number): RankGroup {
  if (index < HIGHLIGHT_COUNT) {
    return "top";
  }
  return index >= count - HIGHLIGHT_COUNT ? "bottom" : "middle";
}

/** Ranks the schools in the given term, by default the newest term with exam results. */
export function schoolComparison(
  dataset: Pick<Dataset, "schools" | "terms" | "scores" | "attendance">,
  term: Term | undefined = latestTerm(dataset),
): SchoolComparison {
  const inTerm = term === undefined ? [] : dataset.scores.filter((row) => row.date >= term.start && row.date <= term.end);
  const ranked = dataset.schools
    .map((school) => {
      const { average, passRate } = summarizeScores(inTerm.filter((row) => row.school === school.code));
      const attendance = attendanceRate(
        dataset.attendance.filter((row) => row.school === school.code && term !== undefined && monthInTerm(row.month, term)),
      );
      return { school, average, passRate, attendance };
    })
    .sort((a, b) => (b.average ?? -1) - (a.average ?? -1));
  return {
    term,
    ranking: ranked.map((entry, index) => ({ ...entry, rank: index + 1, group: groupOf(index, ranked.length) })),
  };
}
