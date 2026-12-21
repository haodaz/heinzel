import { LineChart } from "@/components/charts/LineChart";
import { TableHead } from "@/components/TableHead";
import { scoreTrend, type SubjectResult } from "@/lib/analyses/scoreTrend";
import { loadDataset } from "@/lib/data";
import { formatPercent, formatScore, formatScoreChange } from "@/lib/format";
import { getI18n } from "@/lib/i18n/server";

function changeClass(change: number | null): string {
  if (change === null) {
    return "flat";
  }
  return change >= 0 ? "up" : "down";
}

export default async function ScoreTrendPage() {
  const { locale, t, tag } = await getI18n();
  const dataset = loadDataset();
  const trend = scoreTrend(dataset);
  const latest = trend.at(-1);
  const score = (value: number | null) => (value === null ? "–" : formatScore(value, tag));

  return (
    <>
      <h1>{t("trendTitle")}</h1>
      <p className="lead">{t("trendSummary")}</p>
      {latest && (
        <p className="card">
          {t("trendLatest", {
            term: latest.term.name[locale],
            score: score(latest.overall.average),
            rate: latest.overall.passRate === null ? "–" : formatPercent(latest.overall.passRate, tag),
          })}
        </p>
      )}
      <LineChart
        title={t("trendChartLabel")}
        labels={trend.map((entry) => entry.term.short[locale])}
        series={dataset.subjects.map((subject, index) => ({
          key: subject.code,
          label: subject.name[locale],
          points: trend.map((entry) => {
            const result: SubjectResult | undefined = entry.subjects[index];
            return { value: result?.average ?? 0, valueLabel: score(result?.average ?? null) };
          }),
        }))}
        formatTick={(value) => formatScore(value, tag, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
        minimum={60}
      />
      <div className="table-wrap">
        <table>
          <TableHead
            columns={[
              { label: t("trendColTerm") },
              { label: t("trendColSubject") },
              { label: t("trendColAverage"), numeric: true },
              { label: t("trendColPassRate"), numeric: true },
              { label: t("trendColChange"), numeric: true },
            ]}
          />
          <tbody>
            {trend.flatMap((entry) =>
              entry.subjects.map((result) => (
                <tr key={`${entry.term.code}-${result.subject.code}`}>
                  <td>{entry.term.short[locale]}</td>
                  <td>{result.subject.name[locale]}</td>
                  <td className="number">{score(result.average)}</td>
                  <td className="number">{result.passRate === null ? "–" : formatPercent(result.passRate, tag)}</td>
                  <td className={`number ${changeClass(result.change)}`}>
                    {result.change === null ? "–" : formatScoreChange(result.change, tag)}
                  </td>
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
