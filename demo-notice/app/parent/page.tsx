import { ConfirmReadButton } from "@/components/ConfirmReadButton";
import { EmptyState } from "@/components/EmptyState";
import { DATASET, classByCode, schoolByCode } from "@/lib/data";
import { firstValue, type SearchParams } from "@/lib/filters";
import { formatNoticeDate } from "@/lib/format";
import { getI18n } from "@/lib/i18n/server";
import { noticesForClass } from "@/lib/notices";

export default async function ParentPage({ searchParams }: Readonly<{ searchParams: Promise<SearchParams> }>) {
  const { locale, t } = await getI18n();
  const selected = classByCode(firstValue((await searchParams).class));
  const notices = selected ? noticesForClass(DATASET.notices, selected.code) : [];

  return (
    <>
      <h1>{t("parentTitle")}</h1>
      <p className="lead">{t("parentSummary")}</p>
      <form className="filters filter-row" action="/parent">
        <label>
          {t("parentClass")}
          <select name="class" defaultValue={selected?.code ?? ""}>
            <option value="">{t("parentPickClass")}</option>
            {DATASET.schools.map((school) => (
              <optgroup key={school.code} label={school.name[locale]}>
                {DATASET.classes
                  .filter((item) => item.school === school.code)
                  .map((item) => (
                    <option key={item.code} value={item.code}>
                      {item.name[locale]}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>
        <button type="submit">{t("parentShow")}</button>
      </form>
      {!selected && (
        <EmptyState title={t("parentPickTitle")}>
          <p className="hint">{t("parentPick")}</p>
        </EmptyState>
      )}
      {selected && (
        <>
          <h2>
            {schoolByCode(selected.school)?.name[locale]} · {selected.name[locale]}
          </h2>
          {notices.length === 0 && (
            <EmptyState title={t("parentNoneTitle")}>
              <p className="hint">{t("parentNone")}</p>
            </EmptyState>
          )}
          <ul className="notice-list">
            {notices.map((notice) => (
              <li key={notice.id} className="letter notice-card">
                <div className="notice-card-head">
                  <h3>{notice.title[locale]}</h3>
                  <time className="postmark" dateTime={notice.sentAt}>
                    {formatNoticeDate(notice.sentAt, locale)}
                  </time>
                </div>
                <p>{notice.body[locale]}</p>
                {notice.attachment && <p className="attachment-mark">📎 {notice.attachment}</p>}
                <ConfirmReadButton noticeId={notice.id} label={t("confirmRead")} confirmedLabel={t("confirmedRead")} />
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
