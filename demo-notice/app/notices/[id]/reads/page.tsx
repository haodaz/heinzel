import Link from "next/link";
import { ChasePanel, type ChaseGroup, type ChaseLabel } from "@/components/ChasePanel";
import { EmptyState } from "@/components/EmptyState";
import { unreadParents, seatLabel } from "@/lib/chase";
import { noticeById, type Notice } from "@/lib/data";
import { formatNumber, formatPercent } from "@/lib/format";
import type { MessageKey, Translate } from "@/lib/i18n/dictionary";
import { pickLabels } from "@/lib/i18n/labels";
import type { Locale } from "@/lib/i18n/locale";
import { getI18n } from "@/lib/i18n/server";
import { isSent, overallReadRate, readRows, type ReadRow } from "@/lib/notices";

/** Names shown per class before "+N more". */
const MAX_NAMES = 12;

const CHASE_LABELS: Record<Exclude<ChaseLabel, "headline" | "remind" | "sent">, MessageKey> = {
  title: "chaseTitle",
  messageLabel: "chaseMessageLabel",
  undo: "chaseUndo",
  namesNote: "chaseNamesNote",
  demo: "demoRuleBased",
};

function chaseGroups(notice: Notice, rows: readonly ReadRow[], locale: Locale, t: Translate): ChaseGroup[] {
  return rows
    .filter((row) => row.unread > 0)
    .map((row) => {
      const { code, name, parents } = row.schoolClass;
      const people = unreadParents(notice.id, code, parents, row.unread);
      const hidden = people.length - MAX_NAMES;
      return {
        code,
        heading: t("chaseClass", { class: name[locale], count: row.unread }),
        listLabel: t("chaseListLabel", { class: name[locale] }),
        names: people
          .slice(0, MAX_NAMES)
          .map((person) => t("chaseParent", { seat: seatLabel(person.seat), surname: person.surname[locale] })),
        more: hidden > 0 ? t("chaseMore", { count: hidden }) : null,
      };
    });
}

export default async function ReadsPage({ params }: Readonly<{ params: Promise<{ id: string }> }>) {
  const { locale, tag, t } = await getI18n();
  const notice = noticeById((await params).id);
  if (!notice) {
    return (
      <EmptyState title={t("noticeMissingTitle")}>
        <p className="notice">{t("noticeMissing")}</p>
        <Link href="/teacher">{t("noticeBack")}</Link>
      </EmptyState>
    );
  }
  const rows = readRows(notice);
  const totals = rows.reduce(
    (sum, row) => ({ parents: sum.parents + row.read + row.unread, read: sum.read + row.read, unread: sum.unread + row.unread }),
    { parents: 0, read: 0, unread: 0 },
  );
  const count = formatNumber(totals.unread, tag);

  return (
    <>
      <p className="hint">
        <Link href={`/notices/${notice.id}`}>← {notice.title[locale]}</Link>
      </p>
      <h1>{t("readsTitle")}</h1>
      <p className="lead">{t("readsSummary")}</p>
      {!isSent(notice) && <p className="notice">{t("readsDraft")}</p>}
      <div className="table-sheet">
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
      </div>
      {isSent(notice) && totals.unread > 0 && (
        <ChasePanel
          noticeId={notice.id}
          groups={chaseGroups(notice, rows, locale, t)}
          message={t("chaseMessage", { title: notice.title[locale] })}
          labels={{
            ...pickLabels(t, CHASE_LABELS),
            headline: t("chaseHeadline", { count }),
            remind: t("chaseRemind", { count }),
            sent: t("chaseSent", { count }),
          }}
        />
      )}
      {isSent(notice) && totals.unread === 0 && (
        <EmptyState title={t("chaseAllRead")}>
          <p className="hint">{t("chaseAllReadText")}</p>
        </EmptyState>
      )}
    </>
  );
}
