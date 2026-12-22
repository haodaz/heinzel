import Link from "next/link";
import { EmptyState } from "@/components/EmptyState";
import { KindIcon } from "@/components/KindIcon";
import { SignupForm, type SignupLabel } from "@/components/SignupForm";
import { canSignUp, gradeName, gradeRange, slotLabel, type SearchParams } from "@/lib/courses";
import { schoolByCode, slotById } from "@/lib/data";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { getI18n } from "@/lib/i18n/server";

const LABELS: Record<SignupLabel, MessageKey> = {
  child: "signupChild",
  grade: "signupGrade",
  slot: "signupSlot",
  submit: "signupSubmit",
  done: "signupDone",
  duplicate: "signupDuplicate",
  nameRequired: "signupNameRequired",
};

export default async function SignupPage({ searchParams }: Readonly<{ searchParams: Promise<SearchParams> }>) {
  const { locale, t } = await getI18n();
  const requested = (await searchParams).slot;
  const found = slotById(typeof requested === "string" ? requested : "");
  if (!found || !canSignUp(found.slot)) {
    return (
      <>
        <EmptyState title={t(found ? "signupFull" : "signupMissing")}>
          <Link href="/courses" className="button">
            {t("signupBack")}
          </Link>
        </EmptyState>
      </>
    );
  }
  const { course, slot } = found;
  const grades = Array.from({ length: course.grades[1] - course.grades[0] + 1 }, (_, index) => course.grades[0] + index);
  const labels = Object.fromEntries(Object.entries(LABELS).map(([label, key]) => [label, t(key)])) as Record<
    SignupLabel,
    string
  >;

  return (
    <>
      <p className="hint">
        <Link href="/courses">← {t("signupBack")}</Link>
      </p>
      <div className="page-head signup-head">
        <KindIcon kind={course.category} size={56} />
        <div>
          <h1>
            {t("signupTitle")}: {course.name[locale]}
          </h1>
          <p className="lead">
            {schoolByCode(course.school)?.name[locale]} · {course.teacher[locale]} · {gradeRange(course.grades, locale)}
          </p>
        </div>
      </div>
      <SignupForm
        slots={course.slots.filter(canSignUp).map((item) => ({ value: item.id, label: slotLabel(item, locale) }))}
        initialSlot={slot.id}
        grades={grades.map((grade) => ({ value: String(grade), label: gradeName(grade, locale) }))}
        labels={labels}
      />
      <p className="small-print">{t("signupDemo")}</p>
    </>
  );
}
