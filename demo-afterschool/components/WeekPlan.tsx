import { weekdayName } from "@/lib/courses";
import type { Translate } from "@/lib/i18n/dictionary";
import type { Locale } from "@/lib/i18n/locale";
import { planByWeekday, type PlannedSlot } from "@/lib/match";

interface WeekPlanProps {
  planned: readonly PlannedSlot[];
  locale: Locale;
  t: Translate;
}

/** Monday to Friday, with the planned courses as coloured blocks in each day. */
export function WeekPlan({ planned, locale, t }: Readonly<WeekPlanProps>) {
  return (
    <section className="week-plan chunk" aria-labelledby="week-title">
      <h2 id="week-title">{t("timetableTitle")}</h2>
      <p className="hint">{t("timetableLead")}</p>
      <ol className="week-grid">
        {planByWeekday(planned).map(({ weekday, items }) => (
          <li key={weekday} className="week-day">
            <h3>{weekdayName(weekday, locale)}</h3>
            {items.length === 0 && <p className="week-free">{t("timetableFreeDay")}</p>}
            {items.map(({ suggestion, slot }) => (
              <p key={slot.id} className={`week-block kind-${suggestion.course.category}`}>
                <span className="week-time">
                  {slot.start}–{slot.end}
                </span>
                <span>{suggestion.course.name[locale]}</span>
              </p>
            ))}
          </li>
        ))}
      </ol>
    </section>
  );
}
