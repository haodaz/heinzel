import { NoticeDraftForm, type DraftLabel } from "@/components/NoticeDraftForm";
import { DATASET } from "@/lib/data";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { getI18n } from "@/lib/i18n/server";

const LABELS: Record<DraftLabel, MessageKey> = {
  school: "newSchool",
  target: "newTarget",
  wholeSchool: "wholeSchool",
  title: "newNoticeTitle",
  body: "newBody",
  attachment: "newAttachment",
  saved: "newDraftSaved",
  clear: "newClear",
  send: "newSend",
  sent: "newSent",
  required: "newRequired",
};

export default async function NewNoticePage() {
  const { locale, t } = await getI18n();
  const labels = Object.fromEntries(Object.entries(LABELS).map(([label, key]) => [label, t(key)])) as Record<
    DraftLabel,
    string
  >;

  return (
    <>
      <h1>{t("newTitle")}</h1>
      <p className="lead">{t("newSummary")}</p>
      <NoticeDraftForm
        schools={DATASET.schools.map((school) => ({ value: school.code, label: school.name[locale] }))}
        classes={DATASET.classes.map((item) => ({ value: item.code, label: item.name[locale], school: item.school }))}
        labels={labels}
      />
    </>
  );
}
