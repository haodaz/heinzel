// Score trend: the district's average score per term and subject, with the change against the previous term.

import { summarizeScores, termOf, type Dataset, type ScoreRow, type ScoreSummary, type Subject, type Term } from "../data";

export interface SubjectResult extends ScoreSummary {
  subject: Subject;
  /** Points gained against the previous term (positive = better); null for the first term or without results. */
  change: number | null;
}

export interface TermResult {
  term: Term;
  /** All subjects together. */
  overall: ScoreSummary;
  subjects: SubjectResult[];
}

function pointsGained(previous: number | null, current: number | null): number | null {
  if (previous === null || current === null) {
    return null;
  }
  return previous - current;
}

/** One entry per term that has exam results, in term order. */
export function scoreTrend({ terms, subjects, scores }: Pick<Dataset, "terms" | "subjects" | "scores">): TermResult[] {
  const byTerm = new Map<string, ScoreRow[]>();
  for (const row of scores) {
    const term = termOf(row.date, terms);
    if (term === undefined) {
      continue;
    }
    const rows = byTerm.get(term.code);
    if (rows === undefined) {
      byTerm.set(term.code, [row]);
    } else {
      rows.push(row);
    }
  }

  const results: TermResult[] = [];
  for (const term of terms) {
    const rows = byTerm.get(term.code);
    if (rows === undefined) {
      continue;
    }
    const previous = results.at(-1);
    results.push({
      term,
      overall: summarizeScores(rows),
      subjects: subjects.map((subject, index) => {
        const summary = summarizeScores(rows.filter((row) => row.subject === subject.code));
        const before = previous?.subjects[index]?.average ?? null;
        return { subject, ...summary, change: pointsGained(before, summary.average) };
      }),
    });
  }
  return results;
}
