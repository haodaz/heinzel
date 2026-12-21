import { MySignups, type SlotInfo } from "@/components/MySignups";
import { slotLabel } from "@/lib/courses";
import { DATASET, schoolByCode } from "@/lib/data";
import { getI18n } from "@/lib/i18n/server";

export default async function MinePage() {
  const { locale, t } = await getI18n();
  const slots: Record<string, SlotInfo> = {};
  for (const course of DATASET.courses) {
    for (const slot of course.slots) {
      slots[slot.id] = {
        course: course.name[locale],
        school: schoolByCode(course.school)?.name[locale] ?? course.school,
        when: slotLabel(slot, locale),
      };
    }
  }

  return (
    <>
      <h1>{t("mineTitle")}</h1>
      <p className="lead">{t("mineSummary")}</p>
      <MySignups
        slots={slots}
        labels={{
          none: t("mineNone"),
          cancel: t("mineCancel"),
          child: t("mineChild"),
          course: t("mineCourse"),
          when: t("mineWhen"),
        }}
      />
    </>
  );
}
