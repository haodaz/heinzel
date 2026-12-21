import Link from "next/link";
import { QueryFilters, type FilterLabel } from "@/components/QueryFilters";
import { SalesTable } from "@/components/SalesTable";
import { loadDataset } from "@/lib/data";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { getI18n } from "@/lib/i18n/server";
import { parseFilters, queryHref, runQuery, type SearchParams } from "@/lib/query";

const FILTER_LABELS: Record<FilterLabel, MessageKey> = {
  store: "queryStore",
  allStores: "queryAllStores",
  category: "queryCategory",
  allCategories: "queryAllCategories",
  from: "queryFrom",
  to: "queryTo",
  quickRanges: "queryQuickRanges",
  rangeYear: "queryRangeYear",
  rangeQ4: "queryRangeQ4",
  rangeDecember: "queryRangeDecember",
  rangeLast30: "queryRangeLast30",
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
  const storeNames = new Map(dataset.stores.map((store) => [store.code, store.name[locale]]));
  const categoryNames = new Map(dataset.categories.map((category) => [category.code, category.name[locale]]));

  return (
    <>
      <h1>{t("queryTitle")}</h1>
      <p className="lead">{t("querySummary")}</p>
      <QueryFilters
        key={[filters.from, filters.to, filters.store, filters.category].join("|")}
        initial={filters}
        range={dataset.range}
        stores={dataset.stores.map((store, index) => ({ value: String(index), label: store.name[locale] }))}
        categories={dataset.categories.map((category) => ({ value: category.code, label: category.name[locale] }))}
        labels={labels}
      />
      {filters.swapped && (
        <p className="notice" role="status">
          {t("querySwapped")}
        </p>
      )}
      <SalesTable
        rows={result.rows}
        totals={result.totals}
        matchCount={result.matchCount}
        storeNames={storeNames}
        categoryNames={categoryNames}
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
