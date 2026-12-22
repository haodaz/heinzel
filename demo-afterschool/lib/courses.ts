// What the course list shows: filters by school, grade and weekday, seats left, and grade and weekday names.

import type { Course, Dataset, Slot } from "./data";
import type { Locale } from "./i18n/locale";

export type SearchParams = Record<string, string | string[] | undefined>;

export interface CourseFilters {
  school: string;
  /** 0: every grade. */
  grade: number;
  /** 0: every weekday; 1 (Monday) to 5 (Friday). */
  weekday: number;
}

export const GRADES = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

const GRADE_NAMES = ["一", "二", "三", "四", "五", "六", "七", "八", "九"];
const WEEKDAY_NAMES: Record<Locale, readonly string[]> = {
  zh: ["周一", "周二", "周三", "周四", "周五"],
  en: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
};

export function gradeName(grade: number, locale: Locale): string {
  return locale === "zh" ? `${GRADE_NAMES[grade - 1]}年级` : `Grade ${grade}`;
}

/** "三–六年级" / "Grades 3–6". */
export function gradeRange([from, to]: readonly [number, number], locale: Locale): string {
  if (from === to) return gradeName(from, locale);
  return locale === "zh" ? `${GRADE_NAMES[from - 1]}–${GRADE_NAMES[to - 1]}年级` : `Grades ${from}–${to}`;
}

export function weekdayName(weekday: number, locale: Locale): string {
  return WEEKDAY_NAMES[locale][weekday - 1] ?? "";
}

/** The school days a course can run on, for the weekday filter. */
export function weekdayOptions(): number[] {
  return Array.from({ length: 5 }, (_, index) => index + 1);
}

function firstValue(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export function parseCourseFilters(params: SearchParams, dataset: Dataset): CourseFilters {
  const school = firstValue(params.school);
  const grade = parseInt(firstValue(params.grade), 10);
  const weekday = Number(firstValue(params.weekday));
  return {
    school: dataset.schools.some((item) => item.code === school) ? school : "",
    grade: (GRADES as readonly number[]).includes(grade) ? grade : 0,
    weekday: weekdayOptions().includes(weekday) ? weekday : 0,
  };
}

/** Whether a course is for a grade. */
export function isForGrade(course: Course, grade: number): boolean {
  return course.grades[0] <= grade && grade < course.grades[1];
}

/** The courses matching the filters, by school, then name. */
export function filterCourses(courses: readonly Course[], filters: CourseFilters, locale: Locale): Course[] {
  return courses
    .filter((course) => filters.school === "" || course.school === filters.school)
    .filter((course) => filters.grade === 0 || isForGrade(course, filters.grade))
    .filter((course) => filters.weekday === 0 || course.slots.some((slot) => slot.weekday === filters.weekday))
    .sort((a, b) => a.school.localeCompare(b.school) || a.name[locale].localeCompare(b.name[locale], locale));
}

/** Seats still free in a slot; never below 0, even when a slot is over-enrolled. */
export function seatsLeft(slot: Slot): number {
  return Math.max(0, slot.capacity - slot.taken);
}

/** Whether a slot still takes sign-ups: only while it has a seat left. */
export function canSignUp(slot: Slot): boolean {
  return seatsLeft(slot) > 0;
}

/** "周三 16:00–17:30" / "Wednesday 16:00–17:30". */
export function slotLabel(slot: Slot, locale: Locale, options = { separator: "–" }): string {
  return `${weekdayName(slot.weekday, locale)} ${slot.start}${options.separator}${slot.end}`;
}

/** The courses' address for some filters (defaults left out). */
export function coursesHref(filters: CourseFilters): string {
  const params = new URLSearchParams();
  if (filters.school) params.set("school", filters.school);
  if (filters.grade) params.set("grade", String(filters.grade));
  if (filters.weekday) params.set("weekday", String(filters.weekday));
  const query = params.toString();
  return query ? `/courses?${query}` : "/courses";
}
