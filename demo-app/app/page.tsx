import Link from "next/link";
import { KpiCard } from "@/components/KpiCard";
import { ANALYSES, analysisHref } from "@/lib/analyses/registry";
import { loadDataset, sumRevenueCents } from "@/lib/data";
import { formatMoney, formatNumber } from "@/lib/format";
import { getI18n } from "@/lib/i18n/server";

export default async function HomePage() {
  const { t, tag } = await getI18n();
  const dataset = loadDataset();

  return (
    <>
      <h1>{t("homeTitle")}</h1>
      <p className="lead">{t("appTagline")}</p>
      <section className="card-grid" aria-label={t("homeTitle")}>
        <KpiCard label={t("homeRevenue")} value={formatMoney(sumRevenueCents(dataset.sales), tag)} />
        <KpiCard label={t("homeStores")} value={formatNumber(dataset.stores.length, tag)} />
        <KpiCard label={t("homeCategories")} value={formatNumber(dataset.categories.length, tag)} />
        <KpiCard label={t("homeComments")} value={formatNumber(dataset.feedback.length, tag)} />
      </section>
      <p className="lead">{t("homeDataRange", { start: dataset.range.start, end: dataset.range.end })}</p>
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
