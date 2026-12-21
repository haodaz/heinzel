import Link from "next/link";
import { KpiCard } from "@/components/KpiCard";
import { ANALYSES, analysisHref } from "@/lib/analyses/registry";
import { attendanceRate, latestTerm, loadDataset, monthInTerm, summarizeScores, termOf } from "@/lib/data";
import { formatNumber, formatPercent, formatScore } from "@/lib/format";
import { getI18n } from "@/lib/i18n/server";

export default async function HomePage() {
  const { locale, t, tag } = await getI18n();
  const dataset = loadDataset();
  const term = latestTerm(dataset);
  const termName = term?.short[locale] ?? "–";
  const { average } = summarizeScores(dataset.scores.filter((row) => termOf(row.date, dataset.terms) === term));
  const attendance = attendanceRate(dataset.attendance.filter((row) => term !== undefined && monthInTerm(row.month, term)));
  const students = dataset.classes.reduce((sum, item) => sum + item.students, 0);

  return (
    <>
      <h1>{t("homeTitle")}</h1>
      <p className="lead">{t("appTagline")}</p>
      <section className="card-grid" aria-label={t("homeTitle")}>
        <KpiCard label={t("homeSchools")} value={formatNumber(dataset.schools.length, tag)} />
        <KpiCard label={t("homeStudents")} value={formatNumber(students, tag)} />
        <KpiCard label={t("homeAverage", { term: termName })} value={average === null ? "–" : formatScore(average, tag)} />
        <KpiCard
          label={t("homeAttendance", { term: termName })}
          value={attendance === null ? "–" : formatPercent(attendance, tag)}
        />
      </section>
      <p className="lead">
        {t("homeDataRange", { start: dataset.range.start, end: dataset.range.end, terms: dataset.terms.length })}
      </p>
      <h2>{t("homeExplore")}</h2>
      <ul className="card-grid link-cards">
        <li className="card">
          <Link href="/query">{t("queryTitle")}</Link>
          <p>{t("querySummary")}</p>
        </li>
        {ANALYSES.map((entry) => (
          <li key={entry.slug} className="card">
            <Link href={analysisHref(entry)}>{t(entry.titleKey)}</Link>
            <p>{t(entry.summaryKey)}</p>
          </li>
        ))}
      </ul>
    </>
  );
}
