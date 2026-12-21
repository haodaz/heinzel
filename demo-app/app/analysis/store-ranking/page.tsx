import { BarChart, type Tone } from "@/components/charts/BarChart";
import { TableHead } from "@/components/TableHead";
import { storeRanking, type RankGroup } from "@/lib/analyses/storeRanking";
import { loadDataset } from "@/lib/data";
import { formatMoney, formatPercent } from "@/lib/format";
import { getI18n } from "@/lib/i18n/server";

const GROUP_TONES: Record<RankGroup, Tone> = { top: "primary", middle: "muted", bottom: "negative" };

export default async function StoreRankingPage() {
  const { locale, tag, t } = await getI18n();
  const ranking = storeRanking(loadDataset());

  return (
    <>
      <h1>{t("rankingTitle")}</h1>
      <p className="lead">{t("rankingSummary")}</p>
      <div className="card-grid">
        {(["top", "bottom"] as const).map((group) => (
          <section key={group} className={`card rank-${group}`}>
            <h2>{t(group === "top" ? "rankingTop" : "rankingBottom")}</h2>
            <ol>
              {ranking
                .filter((entry) => entry.group === group)
                .map((entry) => (
                  <li key={entry.store.code} value={entry.rank}>
                    {entry.store.name[locale]} · {formatMoney(entry.revenueCents, tag)}
                  </li>
                ))}
            </ol>
          </section>
        ))}
      </div>
      <BarChart
        title={t("rankingChartLabel")}
        bars={ranking.map((entry) => ({
          key: entry.store.code,
          label: entry.store.name.en,
          valueLabel: formatMoney(entry.revenueCents, tag),
          segments: [{ value: entry.revenueCents, tone: GROUP_TONES[entry.group], label: formatPercent(entry.share, tag) }],
        }))}
      />
      <div className="table-wrap">
        <table>
          <TableHead
            columns={[
              { label: t("rankingColRank") },
              { label: t("rankingColStore") },
              { label: t("rankingColCity") },
              { label: t("rankingColRevenue"), numeric: true },
              { label: t("rankingColShare"), numeric: true },
              { label: t("rankingColGrowth"), numeric: true },
            ]}
          />
          <tbody>
            {ranking.map((entry) => (
              <tr key={entry.store.code}>
                <td>{entry.rank}</td>
                <td>{entry.store.name[locale]}</td>
                <td>{entry.store.city[locale]}</td>
                <td className="number">{formatMoney(entry.revenueCents, tag)}</td>
                <td className="number">{formatPercent(entry.share, tag)}</td>
                <td className="number">{entry.growth === null ? "–" : formatPercent(entry.growth, tag, true)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
