import Link from "next/link";
import { noticeById } from "@/lib/data";
import { formatNumber, formatPercent } from "@/lib/format";
import { getI18n } from "@/lib/i18n/server";
import { isSent, overallReadRate, readRows } from "@/lib/notices";

export default async function ReadsPage({ params }: Readonly<{ params: Promise<{ id: string }> }>) {
  const { locale, tag, t } = await getI18n();
  const notice = noticeById((await params).id);
  if (!notice) {
    return (
      <>
        <p className="notice">{t("noticeMissing")}</p>
        <Link href="/teacher">{t("noticeBack")}</Link>
      </>
    );
  }
  const rows = readRows(notice);
  const totals = rows.reduce(
    (sum, row) => ({ parents: sum.parents + row.read + row.unread, read: sum.read + row.read, unread: sum.unread + row.unread }),
    { parents: 0, read: 0, unread: 0 },
  );

  return (
    <>
      <p className="hint">
        <Link href={`/notices/${notice.id}`}>← {notice.title[locale]}</Link>
      </p>
      <h1>{t("readsTitle")}</h1>
      <p className="lead">{t("readsSummary")}</p>
      {!isSent(notice) && <p className="notice">{t("readsDraft")}</p>}
      <table>
        <thead>
          <tr>
            <th scope="col">{t("readsColClass")}</th>
            <th scope="col" className="number">
              {t("readsColParents")}
            </th>
            <th scope="col" className="number">
              {t("readsColRead")}
            </th>
            <th scope="col" className="number">
              {t("readsColUnread")}
            </th>
            <th scope="col" className="number">
              {t("readsColRate")}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.schoolClass.code}>
              <td>{row.schoolClass.name[locale]}</td>
              <td className="number">{formatNumber(row.read + row.unread, tag)}</td>
              <td className="number">{formatNumber(row.read, tag)}</td>
              <td className="number">{formatNumber(row.unread, tag)}</td>
              <td className="number">{formatPercent(row.rate, tag)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td>{t("readsTotal")}</td>
            <td className="number">{formatNumber(totals.parents, tag)}</td>
            <td className="number">{formatNumber(totals.read, tag)}</td>
            <td className="number">{formatNumber(totals.unread, tag)}</td>
            <td className="number">{formatPercent(overallReadRate([notice]), tag)}</td>
          </tr>
        </tfoot>
      </table>
    </>
  );
}
