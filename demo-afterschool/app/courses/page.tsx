import Link from "next/link";
import {
  GRADES,
  canSignUp,
  filterCourses,
  gradeName,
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
      <h1>{t("coursesTitle")}</h1>
      <p className="lead">{t("coursesSummary")}</p>
      <form className="filters filter-row" action="/courses">
        <label>
          {t("filterSchool")}
          <select name="school" defaultValue={filters.school}>
            <option value="">{t("filterAllSchools")}</option>
            {DATASET.schools.map((school) => (
              <option key={school.code} value={school.code}>
                {school.name[locale]}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("filterGrade")}
          <select name="grade" defaultValue={filters.grade || ""}>
            <option value="">{t("filterAllGrades")}</option>
            {GRADES.map((grade) => (
              <option key={grade} value={grade}>
                {gradeName(grade, locale)}
              </option>
            ))}
          </select>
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
        <button type="submit">{t("filterApply")}</button>
      </form>
      <p className="hint">{t("coursesCount", { count: courses.length })}</p>
      {courses.length === 0 && <p className="notice">{t("coursesNone")}</p>}
      <ul className="course-list">
        {courses.map((course) => (
          <li key={course.id} className="card course-card">
            <div className="course-head">
              <h2>{course.name[locale]}</h2>
              <span className="tag">{categoryByCode(course.category)?.name[locale]}</span>
            </div>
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
                  <span>{slotLabel(slot, locale)}</span>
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
