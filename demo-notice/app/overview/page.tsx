import Link from "next/link";
import { DATASET } from "@/lib/data";
import { formatNumber, formatPercent } from "@/lib/format";
import { getI18n } from "@/lib/i18n/server";
import { isSent, overallReadRate } from "@/lib/notices";

export default async function OverviewPage() {
  const { locale, tag, t } = await getI18n();
  const sent = DATASET.notices.filter(isSent);
  const figures: [string, string][] = [
    [formatNumber(sent.length, tag), t("homeSent")],
    [formatNumber(DATASET.schools.length, tag), t("homeSchools")],
    [formatNumber(DATASET.classes.length, tag), t("homeClasses")],
    [formatPercent(overallReadRate(DATASET.notices), tag), t("homeReadRate")],
  ];

  return (
    <>
      <h1>{t("homeTitle")}</h1>
      <p className="lead">{t("homeTerm", { term: DATASET.term[locale] })}</p>
      <div className="stamp-grid">
        {figures.map(([value, label]) => (
          <div className="stamp" key={label}>
            <p className="kpi-value">{value}</p>
            <p className="kpi-label">{label}</p>
          </div>
        ))}
      </div>
      <div className="card-grid entry-grid">
        <Link href="/teacher" className="card entry">
          <h2>{t("homeTeacherTitle")}</h2>
          <p>{t("homeTeacherText")}</p>
        </Link>
        <Link href="/parent" className="card entry">
          <h2>{t("homeParentTitle")}</h2>
          <p>{t("homeParentText")}</p>
        </Link>
      </div>
    </>
  );
}
