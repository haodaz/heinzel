import Link from "next/link";
import { seatsLeft } from "@/lib/courses";
import { DATASET } from "@/lib/data";
import { getI18n } from "@/lib/i18n/server";

export default async function HomePage() {
  const { locale, tag, t } = await getI18n();
  const number = new Intl.NumberFormat(tag);
  const seats = DATASET.courses.flatMap((course) => course.slots).reduce((sum, slot) => sum + Math.max(0, seatsLeft(slot)), 0);
  const figures: [string, string][] = [
    [number.format(DATASET.courses.length), t("homeCourses")],
    [number.format(DATASET.schools.length), t("homeSchools")],
    [number.format(seats), t("homeSeats")],
    [number.format(DATASET.categories.length), t("homeCategories")],
  ];

  return (
    <>
      <h1>{t("homeTitle")}</h1>
      <p className="lead">{DATASET.term[locale]}</p>
      <div className="card-grid">
        {figures.map(([value, label]) => (
          <div className="card" key={label}>
            <p className="kpi-value">{value}</p>
            <p className="kpi-label">{label}</p>
          </div>
        ))}
      </div>
      <div className="card-grid entry-grid">
        <Link href="/courses" className="card entry">
          <h2>{t("homeBrowse")}</h2>
          <p>{t("homeBrowseText")}</p>
        </Link>
        <Link href="/mine" className="card entry">
          <h2>{t("navMine")}</h2>
          <p>{t("mineSummary")}</p>
        </Link>
      </div>
    </>
  );
}
