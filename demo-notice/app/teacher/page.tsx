import Link from "next/link";
import { DATASET, schoolByCode } from "@/lib/data";
import { parseTeacherFilters, teacherHref, type SearchParams } from "@/lib/filters";
import { formatNoticeDate, formatPercent } from "@/lib/format";
import { getI18n } from "@/lib/i18n/server";
import { isSent, overallReadRate, targetLabel, teacherNotices } from "@/lib/notices";

export default async function TeacherPage({ searchParams }: Readonly<{ searchParams: Promise<SearchParams> }>) {
  const { locale, tag, t } = await getI18n();
  const filters = parseTeacherFilters(await searchParams, DATASET);
  const list = teacherNotices(DATASET.notices, filters);

  return (
    <>
      <div className="title-row">
        <h1>{t("teacherTitle")}</h1>
        <Link href="/teacher/new" className="button primary">
          {t("navNew")}
        </Link>
      </div>
      <p className="lead">{t("teacherSummary")}</p>
      <form className="filters filter-row" action="/teacher">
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
          {t("filterStatus")}
          <select name="status" defaultValue={filters.status}>
            <option value="all">{t("statusAll")}</option>
            <option value="sent">{t("statusSent")}</option>
            <option value="draft">{t("statusDraft")}</option>
          </select>
        </label>
        <button type="submit">{t("filterApply")}</button>
      </form>
      <p className="tidy-hint">
        <span className="spark" aria-hidden="true">
          ✦
        </span>{" "}
        <Link href="/teacher/new">{t("teacherTidyHint")}</Link>
      </p>
      <p className="hint">{t("teacherCount", { count: list.total })}</p>
      <div className="table-sheet">
        <table>
          <thead>
            <tr>
              <th scope="col">{t("colTitle")}</th>
              <th scope="col">{t("colClasses")}</th>
              <th scope="col">{t("colDate")}</th>
              <th scope="col">{t("colStatus")}</th>
              <th scope="col" className="number">
                {t("colReads")}
              </th>
            </tr>
          </thead>
          <tbody>
            {list.notices.map((notice) => (
              <tr key={notice.id}>
                <td>
                  <Link href={`/notices/${notice.id}`}>{notice.title[locale]}</Link>
                  {notice.attachment && <span className="attachment-mark"> 📎 {notice.attachment}</span>}
                </td>
                <td>
                  {schoolByCode(notice.school)?.name[locale]} · {targetLabel(notice, locale, t("wholeSchool"))}
                </td>
                <td>{formatNoticeDate(notice.sentAt, locale)}</td>
                <td>
                  <span className={isSent(notice) ? "tag" : "tag tag-draft"}>
                    {t(isSent(notice) ? "statusSent" : "statusDraft")}
                  </span>
                </td>
                <td className="number">
                  {isSent(notice) ? (
                    <Link href={`/notices/${notice.id}/reads`}>{formatPercent(overallReadRate([notice]), tag)}</Link>
                  ) : (
                    "–"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {list.pages > 1 && (
        <nav className="pager" aria-label={t("pageOf", { page: list.page, pages: list.pages })}>
          {list.page > 1 && <Link href={teacherHref({ ...filters, page: list.page - 1 })}>{t("pagePrev")}</Link>}
          <span>{t("pageOf", { page: list.page, pages: list.pages })}</span>
          {list.page < list.pages && <Link href={teacherHref({ ...filters, page: list.page + 1 })}>{t("pageNext")}</Link>}
        </nav>
      )}
    </>
  );
}
