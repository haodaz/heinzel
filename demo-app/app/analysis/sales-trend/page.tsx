import { LineChart } from "@/components/charts/LineChart";
import { salesTrend } from "@/lib/analyses/salesTrend";
import { loadDataset } from "@/lib/data";
import { formatMoney, formatMoneyCompact, formatMonth, formatNumber, formatPercent } from "@/lib/format";
import { getI18n } from "@/lib/i18n/server";

export default async function SalesTrendPage() {
  const { t, tag } = await getI18n();
  const { months, best } = salesTrend(loadDataset().sales);

  return (
    <>
      <h1>{t("trendTitle")}</h1>
      <p className="lead">{t("trendSummary")}</p>
      {best && (
        <p className="card">
          {t("trendBest", { month: formatMonth(best.month, tag), revenue: formatMoney(best.revenueCents, tag) })}
        </p>
      )}
      <LineChart
        title={t("trendChartLabel")}
        points={months.map((month) => ({
          label: formatMonth(month.month, tag),
          value: month.revenueCents,
          valueLabel: formatMoney(month.revenueCents, tag),
        }))}
        formatTick={(value) => formatMoneyCompact(value, tag)}
      />
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">{t("trendColMonth")}</th>
              <th scope="col" className="number">
                {t("trendColRevenue")}
              </th>
              <th scope="col" className="number">
                {t("trendColUnits")}
              </th>
              <th scope="col" className="number">
                {t("trendColChange")}
              </th>
            </tr>
          </thead>
          <tbody>
            {months.map((month) => {
              let trendClass = "flat";
              if (month.change !== null) {
                trendClass = month.change >= 0 ? "up" : "down";
              }
              return (
                <tr key={month.month}>
                  <td>{formatMonth(month.month, tag)}</td>
                  <td className="number">{formatMoney(month.revenueCents, tag)}</td>
                  <td className="number">{formatNumber(month.units, tag)}</td>
                  <td className={`number ${trendClass}`}>
                    {month.change === null ? "–" : formatPercent(month.change, tag, true)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
