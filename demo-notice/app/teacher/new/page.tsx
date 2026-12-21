import { NoticeDraftForm, type DraftLabel } from "@/components/NoticeDraftForm";
import { TidyPanel, type TidyLabel } from "@/components/TidyPanel";
import { DATASET } from "@/lib/data";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { pickLabels } from "@/lib/i18n/labels";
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

const TIDY_LABELS: Record<TidyLabel, MessageKey> = {
  title: "tidyTitle",
  intro: "tidyIntro",
  sample: "tidySample",
  run: "tidyRun",
  emptyTitle: "tidyEmptyTitle",
  empty: "tidyEmpty",
  ready: "tidyReady",
  stale: "tidyStale",
  summary: "tidySummary",
  bigType: "tidyBigType",
  english: "tidyEnglish",
  keptInChinese: "tidyKeptInChinese",
  noPoints: "tidyNoPoints",
  demo: "demoRuleBased",
};

export default async function NewNoticePage() {
  const { locale, t } = await getI18n();
  const schools = DATASET.schools.map((school) => ({ value: school.code, label: school.name[locale] }));

  return (
    <>
      <h1>{t("newTitle")}</h1>
      <p className="lead">{t("newSummary")}</p>
      <div className="writing-desk">
        <NoticeDraftForm
          schools={schools}
          classes={DATASET.classes.map((item) => ({ value: item.code, label: item.name[locale], school: item.school }))}
          labels={pickLabels(t, LABELS)}
        />
        <TidyPanel firstSchool={schools[0]?.value ?? ""} labels={pickLabels(t, TIDY_LABELS)} />
      </div>
    </>
  );
}
