import { BarChart, type Tone } from "@/components/charts/BarChart";
import { TableHead } from "@/components/TableHead";
import { schoolComparison, type RankGroup } from "@/lib/analyses/schoolComparison";
import { loadDataset } from "@/lib/data";
import { formatPercent, formatScore } from "@/lib/format";
import { getI18n } from "@/lib/i18n/server";
import { LEVEL_LABELS } from "@/lib/labels";

const GROUP_TONES: Record<RankGroup, Tone> = { top: "primary", middle: "muted", bottom: "negative" };

export default async function SchoolComparisonPage() {
  const { locale, tag, t } = await getI18n();
  const { term, ranking } = schoolComparison(loadDataset());
  const score = (value: number | null) => (value === null ? "–" : formatScore(value, tag));
  const percent = (value: number | null) => (value === null ? "–" : formatPercent(value, tag));

  return (
    <>
      <h1>{t("comparisonTitle")}</h1>
      <p className="lead">{t("comparisonSummary")}</p>
      {term && <p>{t("comparisonBasis", { term: term.name[locale] })}</p>}
      <div className="card-grid">
        {(["top", "bottom"] as const).map((group) => (
          <section key={group} className={`card rank-${group}`}>
            <h2>{t(group === "top" ? "comparisonTop" : "comparisonBottom")}</h2>
            <ol>
              {ranking
                .filter((entry) => entry.group === group)
                .map((entry) => (
                  <li key={entry.school.code} value={entry.rank}>
                    {entry.school.name[locale]} · {score(entry.average)}
                  </li>
                ))}
            </ol>
          </section>
        ))}
      </div>
      <BarChart
        title={t("comparisonChartLabel")}
        bars={ranking.map((entry) => ({
          key: entry.school.code,
          label: entry.school.name[locale],
          valueLabel: score(entry.average),
          segments: [
            {
              value: entry.average ?? 0,
              tone: GROUP_TONES[entry.group],
              label: `${t("comparisonColPassRate")}: ${percent(entry.passRate)}`,
            },
          ],
        }))}
      />
      <div className="table-wrap">
        <table>
          <TableHead
            columns={[
              { label: t("comparisonColRank") },
              { label: t("comparisonColSchool") },
              { label: t("comparisonColLevel") },
              { label: t("comparisonColAverage"), numeric: true },
              { label: t("comparisonColPassRate"), numeric: true },
              { label: t("comparisonColAttendance"), numeric: true },
            ]}
          />
          <tbody>
            {ranking.map((entry) => (
              <tr key={entry.school.code}>
                <td>{entry.rank}</td>
                <td>{entry.school.name[locale]}</td>
                <td>{t(LEVEL_LABELS[entry.school.level])}</td>
                <td className="number">{score(entry.average)}</td>
                <td className="number">{percent(entry.passRate)}</td>
                <td className="number">{percent(entry.attendance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
