import Link from "next/link";
import { AskBox } from "@/components/AskBox";
import { LineChart } from "@/components/charts/LineChart";
import { SignedBars } from "@/components/charts/SignedBars";
import { KpiCard } from "@/components/KpiCard";
import { schoolComparison } from "@/lib/analyses/schoolComparison";
import { ANALYSES, analysisHref } from "@/lib/analyses/registry";
import { scoreTrend } from "@/lib/analyses/scoreTrend";
import { EXAMPLE_QUESTIONS } from "@/lib/ask";
import { attendanceRate, latestTerm, loadDataset, monthInTerm, summarizeScores, termOf } from "@/lib/data";
import { formatNumber, formatPercent, formatScore } from "@/lib/format";
import { getI18n } from "@/lib/i18n/server";

export default async function OverviewPage() {
  const { locale, t, tag } = await getI18n();
  const dataset = loadDataset();
  const term = latestTerm(dataset);
  const termName = term?.short[locale] ?? "–";
  const { average } = summarizeScores(dataset.scores.filter((row) => termOf(row.date, dataset.terms) === term));
  const attendance = attendanceRate(dataset.attendance.filter((row) => term !== undefined && monthInTerm(row.month, term)));
  const students = dataset.classes.reduce((sum, item) => sum + item.students, 0);
  const ranking = schoolComparison(dataset).ranking.filter((entry) => entry.average !== null);
  const trend = scoreTrend(dataset);

  return (
    <div className="cockpit">
      <header className="page-head">
        <p className="eyebrow">{t("appEyebrow")}</p>
        <h1>{t("homeTitle")}</h1>
        <p className="lead">
          {t("homeDataRange", { start: dataset.range.start, end: dataset.range.end, terms: dataset.terms.length })}
        </p>
      </header>
      <section className="card-grid kpi-grid" aria-label={t("homeTitle")}>
        <KpiCard label={t("homeSchools")} value={formatNumber(dataset.schools.length, tag)} />
        <KpiCard label={t("homeStudents")} value={formatNumber(students, tag)} />
        <KpiCard label={t("homeAverage", { term: termName })} value={average === null ? "–" : formatScore(average, tag)} />
        <KpiCard
          label={t("homeAttendance", { term: termName })}
          value={attendance === null ? "–" : formatPercent(attendance, tag)}
        />
      </section>
      <div className="cockpit-grid">
        <section className="panel" aria-labelledby="cockpit-ranking">
          <h2 id="cockpit-ranking">{t("homeRankingTitle", { term: termName })}</h2>
          <SignedBars
            title={t("homeRankingTitle", { term: termName })}
            highlight={ranking[0]?.school.code}
            bars={ranking.map((entry) => ({
              key: entry.school.code,
              label: entry.school.name[locale],
              value: entry.average ?? 0,
              valueLabel: formatScore(entry.average ?? 0, tag),
            }))}
          />
        </section>
        <section className="panel" aria-labelledby="cockpit-trend">
          <h2 id="cockpit-trend">{t("homeTrendTitle")}</h2>
          <LineChart
            title={t("homeTrendTitle")}
            labels={trend.map((entry) => entry.term.short[locale])}
            series={[
              {
                key: "overall",
                label: t("homeTrendTitle"),
                points: trend.map((entry) => ({
                  value: entry.overall.average ?? 0,
                  valueLabel: entry.overall.average === null ? "–" : formatScore(entry.overall.average, tag),
                })),
              },
            ]}
            formatTick={(value) => formatNumber(value, tag)}
            minimum={70}
          />
        </section>
        <section className="panel panel-ask" aria-labelledby="cockpit-ask">
          <h2 id="cockpit-ask">{t("homeAskTitle")}</h2>
          <p className="lead">{t("homeAskText")}</p>
          <AskBox
            label={t("askLabel")}
            placeholder={t("askPlaceholder")}
            submit={t("askSubmit")}
            examples={EXAMPLE_QUESTIONS[locale].slice(0, 3)}
          />
        </section>
      </div>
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
    </div>
  );
}
