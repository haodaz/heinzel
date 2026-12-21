import Link from "next/link";
import { EmptyState } from "@/components/EmptyState";
import { KindIcon } from "@/components/KindIcon";
import { GradeSelect, SchoolSelect } from "@/components/Selects";
import {
  canSignUp,
  filterCourses,
  gradeRange,
  parseCourseFilters,
  seatsLeft,
  slotLabel,
  weekdayName,
  weekdayOptions,
  type SearchParams,
} from "@/lib/courses";
import { DATASET, categoryByCode, schoolByCode } from "@/lib/data";
import { getI18n } from "@/lib/i18n/server";

export default async function CoursesPage({ searchParams }: Readonly<{ searchParams: Promise<SearchParams> }>) {
  const { locale, t } = await getI18n();
  const filters = parseCourseFilters(await searchParams, DATASET);
  const courses = filterCourses(DATASET.courses, filters, locale);

  return (
    <>
      <div className="page-head with-cta">
        <div>
          <h1>{t("coursesTitle")}</h1>
          <p className="lead">{t("coursesSummary")}</p>
        </div>
        <Link href="/match" className="sticker tone-sun cta-sticker">
          {t("coursesMatchCta")} →
        </Link>
      </div>
      <form className="chunk filters filter-row" action="/courses">
        <label>
          {t("filterSchool")}
          <SchoolSelect name="school" value={filters.school} anyLabel={t("filterAllSchools")} locale={locale} />
        </label>
        <label>
          {t("filterGrade")}
          <GradeSelect name="grade" value={filters.grade} anyLabel={t("filterAllGrades")} locale={locale} />
        </label>
        <label>
          {t("filterWeekday")}
          <select name="weekday" defaultValue={filters.weekday || ""}>
            <option value="">{t("filterAllWeekdays")}</option>
            {weekdayOptions().map((weekday) => (
              <option key={weekday} value={weekday}>
                {weekdayName(weekday, locale)}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="primary">
          {t("filterApply")}
        </button>
      </form>
      <p className="count-pill">{t("coursesCount", { count: courses.length })}</p>
      {courses.length === 0 && <EmptyState title={t("coursesNoneTitle")} text={t("coursesNone")} />}
      <ul className="course-list">
        {courses.map((course) => (
          <li key={course.id} className={`chunk course-card kind-${course.category}`}>
            <div className="course-head">
              <KindIcon kind={course.category} size={46} />
              <span className="tag">{categoryByCode(course.category)?.name[locale]}</span>
            </div>
            <h2>{course.name[locale]}</h2>
            <p className="hint">{schoolByCode(course.school)?.name[locale]}</p>
            <dl className="facts">
              <dt>{t("courseTeacher")}</dt>
              <dd>{course.teacher[locale]}</dd>
              <dt>{t("courseGrades")}</dt>
              <dd>{gradeRange(course.grades, locale)}</dd>
              <dt>{t("courseRoom")}</dt>
              <dd>{course.room[locale]}</dd>
              <dt>{t("courseFee")}</dt>
              <dd>{course.fee === 0 ? t("courseFree") : t("courseFeeAmount", { amount: course.fee })}</dd>
            </dl>
            <ul className="slot-list">
              {course.slots.map((slot) => (
                <li key={slot.id}>
                  <span className="slot-when">{slotLabel(slot, locale)}</span>
                  <span className="seats">
                    {seatsLeft(slot) === 0 ? t("seatsFull") : t("seatsLeft", { count: seatsLeft(slot) })}
                  </span>
                  {canSignUp(slot) && (
                    <Link className="button primary" href={`/signup?slot=${slot.id}`}>
                      {t("signUp")}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </>
  );
}
