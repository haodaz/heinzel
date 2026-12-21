import { GRADES, gradeName } from "@/lib/courses";
import { DATASET } from "@/lib/data";
import type { Locale } from "@/lib/i18n/locale";

interface PickerProps {
  /** The form field name. */
  name: string;
  /** The first option, for "no choice" (value ""). */
  anyLabel: string;
  locale: Locale;
}

/** A school picker for GET forms; put it inside its label. */
export function SchoolSelect({ name, anyLabel, locale, value }: Readonly<PickerProps & { value: string }>) {
  return (
    <select name={name} defaultValue={value}>
      <option value="">{anyLabel}</option>
      {DATASET.schools.map((school) => (
        <option key={school.code} value={school.code}>
          {school.name[locale]}
        </option>
      ))}
    </select>
  );
}

/** A grade picker for GET forms (0: no grade chosen); put it inside its label. */
export function GradeSelect({ name, anyLabel, locale, value }: Readonly<PickerProps & { value: number }>) {
  return (
    <select name={name} defaultValue={value || ""}>
      <option value="">{anyLabel}</option>
      {GRADES.map((grade) => (
        <option key={grade} value={grade}>
          {gradeName(grade, locale)}
        </option>
      ))}
    </select>
  );
}
