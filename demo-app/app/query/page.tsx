import Link from "next/link";
import { QueryFilters, type FilterLabel } from "@/components/QueryFilters";
import { ScoreTable } from "@/components/ScoreTable";
import { loadDataset } from "@/lib/data";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { getI18n } from "@/lib/i18n/server";
import { parseFilters, queryHref, querySubjects, runQuery, type SearchParams } from "@/lib/query";

const FILTER_LABELS: Record<FilterLabel, MessageKey> = {
  school: "querySchool",
  allSchools: "queryAllSchools",
  grade: "queryGrade",
  allGrades: "queryAllGrades",
  subject: "querySubject",
  allSubjects: "queryAllSubjects",
  term: "queryTerm",
  allTerms: "queryAllTerms",
  from: "queryFrom",
  to: "queryTo",
  apply: "queryApply",
  reset: "queryReset",
};

export default async function QueryPage({ searchParams }: Readonly<{ searchParams: Promise<SearchParams> }>) {
  const { locale, tag, t } = await getI18n();
  const dataset = loadDataset();
  const filters = parseFilters(await searchParams, dataset);
  const result = runQuery(dataset, filters);

  const labels = Object.fromEntries(
    Object.entries(FILTER_LABELS).map(([label, key]) => [label, t(key)]),
  ) as Record<FilterLabel, string>;
  const schoolNames = new Map(dataset.schools.map((school) => [school.code, school.name[locale]]));
  const gradeNames = new Map(dataset.grades.map((grade) => [grade.grade, grade.name[locale]]));
  const subjects = querySubjects(dataset);
  const subjectNames = new Map(subjects.map((subject) => [subject.code, subject.name[locale]]));

  return (
    <>
      <h1>{t("queryTitle")}</h1>
      <p className="lead">{t("querySummary")}</p>
      <QueryFilters
        key={[filters.from, filters.to, filters.school, filters.grade, filters.subject, filters.term].join("|")}
        initial={filters}
        range={dataset.range}
        schools={dataset.schools.map((school, index) => ({ value: String(index), label: school.name[locale] }))}
        grades={dataset.grades.map((grade) => ({ value: String(grade.grade), label: grade.name[locale] }))}
        subjects={subjects.map((subject) => ({ value: subject.code, label: subject.name[locale] }))}
        terms={dataset.terms.map((term) => ({ value: term.code, label: term.name[locale], start: term.start, end: term.end }))}
        labels={labels}
      />
      {filters.swapped && (
        <p className="notice" role="status">
          {t("querySwapped")}
        </p>
      )}
      <ScoreTable
        rows={result.rows}
        summary={result.summary}
        matchCount={result.matchCount}
        schoolNames={schoolNames}
        gradeNames={gradeNames}
        subjectNames={subjectNames}
        tag={tag}
        t={t}
      />
      {result.pageCount > 1 && (
        <nav className="pager" aria-label={t("queryPages")}>
          {result.page > 1 && <Link href={queryHref(filters, result.page - 1)}>{t("queryPrevious")}</Link>}
          <span>{t("queryPage", { page: result.page, pages: result.pageCount })}</span>
          {result.page < result.pageCount && <Link href={queryHref(filters, result.page + 1)}>{t("queryNext")}</Link>}
        </nav>
      )}
    </>
  );
}
