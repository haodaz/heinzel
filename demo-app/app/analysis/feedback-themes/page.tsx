import { BarChart } from "@/components/charts/BarChart";
import { feedbackThemes } from "@/lib/analyses/feedbackThemes";
import { loadDataset } from "@/lib/data";
import { formatNumber } from "@/lib/format";
import { getI18n } from "@/lib/i18n/server";
import { languageTag } from "@/lib/i18n/locale";

export default async function FeedbackThemesPage() {
  const { locale, tag, t } = await getI18n();
  const dataset = loadDataset();
  const { themes, unmatched, total } = feedbackThemes(dataset.feedback);
  const storesByCode = new Map(dataset.stores.map((store) => [store.code, store]));

  return (
    <>
      <h1>{t("themesTitle")}</h1>
      <p className="lead">{t("themesSummary")}</p>
      <ul className="legend">
        <li className="legend-positive">{t("themesPositive")}</li>
        <li className="legend-neutral">{t("themesNeutral")}</li>
        <li className="legend-negative">{t("themesNegative")}</li>
      </ul>
      <BarChart
        title={t("themesChartLabel")}
        bars={themes.map((theme) => ({
          key: theme.key,
          label: t(theme.labelKey),
          valueLabel: formatNumber(theme.total, tag),
          segments: [
            { value: theme.positive, tone: "positive", label: `${t("themesPositive")}: ${theme.positive}` },
            { value: theme.neutral, tone: "neutral", label: `${t("themesNeutral")}: ${theme.neutral}` },
            { value: theme.negative, tone: "negative", label: `${t("themesNegative")}: ${theme.negative}` },
          ],
        }))}
      />
      <p>{t("themesUnmatched", { count: formatNumber(unmatched, tag), total: formatNumber(total, tag) })}</p>
      <h2>{t("themesComplaints")}</h2>
      <div className="card-grid">
        {themes.map((theme) => (
          <section key={theme.key} className="card complaints">
            <h3>{t(theme.labelKey)}</h3>
            {theme.complaints.length === 0 ? (
              <p>{t("themesNoComplaints")}</p>
            ) : (
              <ul>
                {theme.complaints.map((comment) => {
                  const store = storesByCode.get(comment.store);
                  const storeName = store && store.name[locale];
                  return (
                    <li key={comment.id}>
                      <q lang={languageTag(comment.language)}>{comment.text}</q>
                      <span className="comment-meta">
                        {storeName ?? comment.store} · {comment.date} · {t("themesRating", { rating: comment.rating })}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ))}
      </div>
    </>
  );
}
