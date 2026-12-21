import Link from "next/link";
import { EmptyState } from "@/components/EmptyState";
import { noticeById, schoolByCode } from "@/lib/data";
import { formatNoticeDate } from "@/lib/format";
import { getI18n } from "@/lib/i18n/server";
import { isSent, targetLabel } from "@/lib/notices";

export default async function NoticePage({ params }: Readonly<{ params: Promise<{ id: string }> }>) {
  const { locale, t } = await getI18n();
  const notice = noticeById((await params).id);
  if (!notice) {
    return (
      <EmptyState title={t("noticeMissingTitle")}>
        <p className="notice">{t("noticeMissing")}</p>
        <Link href="/teacher">{t("noticeBack")}</Link>
      </EmptyState>
    );
  }

  return (
    <article className="letter notice-detail">
      <p className="hint">
        <Link href="/teacher">← {t("noticeBack")}</Link>
      </p>
      <h1>
        {notice.title[locale]}{" "}
        {!isSent(notice) && <span className="tag tag-draft">{t("statusDraft")}</span>}
      </h1>
      <dl className="facts">
        <dt>{t("noticeSchool")}</dt>
        <dd>{schoolByCode(notice.school)?.name[locale]}</dd>
        <dt>{t("noticeTo")}</dt>
        <dd>{targetLabel(notice, locale, t("wholeSchool"))}</dd>
        <dt>{t("noticeSent")}</dt>
        <dd>
          <time dateTime={notice.sentAt}>{formatNoticeDate(notice.sentAt, locale)}</time>
        </dd>
        {notice.attachment && (
          <>
            <dt>{t("noticeAttachment")}</dt>
            <dd>📎 {notice.attachment}</dd>
          </>
        )}
      </dl>
      <p className="notice-body">{notice.body[locale]}</p>
      {isSent(notice) && (
        <Link href={`/notices/${notice.id}/reads`} className="button">
          {t("readsLink")} →
        </Link>
      )}
    </article>
  );
}
