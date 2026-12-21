import Link from "next/link";
import type { ReactNode } from "react";
import { weekdayName, weekdayOptions } from "@/lib/courses";
import type { Translate } from "@/lib/i18n/dictionary";
import type { Locale } from "@/lib/i18n/locale";
import { INTERESTS, INTEREST_KINDS, INTEREST_NAMES, type MatchRequest } from "@/lib/match";
import { KindIcon } from "./KindIcon";
import { GradeSelect, SchoolSelect } from "./Selects";

interface Chip {
  value: string;
  label: string;
  icon?: ReactNode;
}

interface ChipGroupProps {
  legend: string;
  name: string;
  chips: readonly Chip[];
  checked: readonly string[];
  hint?: string;
}

/** Toggle chips: real checkboxes (so they work without JavaScript), drawn as stickers. */
function ChipGroup({ legend, name, chips, checked, hint }: Readonly<ChipGroupProps>) {
  return (
    <fieldset className="chip-group">
      <legend>{legend}</legend>
      <div className="chips">
        {chips.map((chip) => (
          <label key={chip.value} className="chip">
            <input type="checkbox" name={name} value={chip.value} defaultChecked={checked.includes(chip.value)} />
            <span className={chip.icon ? "chip-face with-icon" : "chip-face"}>
              {chip.icon}
              {chip.label}
            </span>
          </label>
        ))}
      </div>
      {hint && <p className="hint">{hint}</p>}
    </fieldset>
  );
}

interface MatchFormProps {
  request: MatchRequest;
  locale: Locale;
  t: Translate;
}

/** The child's interests, free weekdays, grade and school; a plain GET form, so the result has its own address. */
export function MatchForm({ request, locale, t }: Readonly<MatchFormProps>) {
  const interests = INTERESTS.map((interest) => ({
    value: interest,
    label: t(INTEREST_NAMES[interest]),
    icon: <KindIcon kind={INTEREST_KINDS[interest][0]} size={30} />,
  }));
  const days = weekdayOptions().map((day) => ({ value: String(day), label: weekdayName(day, locale) }));

  return (
    <form className="chunk match-form" action="/match">
      <h2>{t("matchAbout")}</h2>
      <ChipGroup legend={t("matchInterests")} name="interest" chips={interests} checked={request.interests} />
      <ChipGroup
        legend={t("matchDays")}
        name="day"
        chips={days}
        checked={request.days.map(String)}
        hint={t("matchDaysHint")}
      />
      <div className="field-row">
        <label className="field">
          {t("matchGrade")}
          <GradeSelect name="grade" value={request.grade} anyLabel={t("matchGradePick")} locale={locale} />
        </label>
        <label className="field">
          {t("matchSchool")}
          <SchoolSelect name="school" value={request.school} anyLabel={t("matchAnySchool")} locale={locale} />
        </label>
      </div>
      <div className="actions">
        <button type="submit" className="primary big">
          {t("matchSubmit")} ✦
        </button>
        <Link href="/match" className="button">
          {t("matchReset")}
        </Link>
      </div>
    </form>
  );
}
