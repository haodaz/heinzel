// 帮我配课 / Match me: ranks the seeded courses for one child with fixed rules and fills a sentence template for
// each pick, then plans a clash-free school week. Deterministic, no AI model at runtime.
//
// It reuses the course list's helpers (grade range, seats, weekdays) on purpose, so it shows exactly what the
// course list shows.

import { GRADES, canSignUp, isForGrade, seatsLeft, weekdayName, weekdayOptions, type SearchParams } from "./courses";
import type { Course, Dataset, Slot } from "./data";
import { translator, type MessageKey } from "./i18n/dictionary";
import type { Locale } from "./i18n/locale";

export const INTERESTS = ["sport", "art", "music", "tech", "puzzle", "calm"] as const;
export type Interest = (typeof INTERESTS)[number];

/** The course kinds (category codes) each interest stands for. */
export const INTEREST_KINDS: Record<Interest, readonly string[]> = {
  sport: ["football"],
  art: ["art", "calligraphy"],
  music: ["choir"],
  tech: ["coding", "science"],
  puzzle: ["chess", "coding"],
  calm: ["homework", "calligraphy"],
};

export const INTEREST_NAMES: Record<Interest, MessageKey> = {
  sport: "interestSport",
  art: "interestArt",
  music: "interestMusic",
  tech: "interestTech",
  puzzle: "interestPuzzle",
  calm: "interestCalm",
};

/** The points behind a match score (100 at most). */
export const SCORE = {
  interest: 50,
  extraInterest: 10,
  freeDay: 20,
  seatsMax: 10,
  free: 10,
  cheap: 5,
  cheapFee: 150,
} as const;

export const MAX_INTERESTS = 3;
export const MAX_SUGGESTIONS = 6;
export const MAX_PLANNED = 4;
/** The week plan's columns: Monday to Friday. */
export const SCHOOL_WEEK = [1, 2, 3, 4, 5] as const;

export interface MatchRequest {
  /** One to three, in the order picked. */
  interests: Interest[];
  /** Free weekdays, ascending; empty means any day. */
  days: number[];
  /** 0: not chosen yet. */
  grade: number;
  /** "": any school. */
  school: string;
}

export interface Suggestion {
  course: Course;
  /** The best slot to sign up for. */
  slot: Slot;
  /** Every slot that fits, best first. */
  slots: Slot[];
  score: number;
  /** The child's interests this course fits. */
  interests: Interest[];
}

export interface PlannedSlot {
  suggestion: Suggestion;
  slot: Slot;
}

function isInterest(value: string): value is Interest {
  return (INTERESTS as readonly string[]).includes(value);
}

function allValues(value: string | string[] | undefined): string[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function unique<T>(items: readonly T[]): T[] {
  return [...new Set(items)];
}

/** Reads ?interest=…&day=…&grade=…&school=… (repeatable interest and day). */
export function parseMatchRequest(params: SearchParams, dataset: Dataset): MatchRequest {
  const school = allValues(params.school).at(0) ?? "";
  const grade = Number.parseInt(allValues(params.grade).at(0) ?? "", 10);
  const days = allValues(params.day).map((value) => Number.parseInt(value, 10));
  return {
    interests: unique(allValues(params.interest).filter(isInterest)).slice(0, MAX_INTERESTS),
    days: unique(days.filter((day) => weekdayOptions().includes(day))).sort((a, b) => a - b),
    grade: (GRADES as readonly number[]).includes(grade) ? grade : 0,
    school: dataset.schools.some((item) => item.code === school) ? school : "",
  };
}

/** The address of a match request (the form's own GET address). */
export function matchHref(request: MatchRequest): string {
  const params = new URLSearchParams();
  for (const interest of request.interests) params.append("interest", interest);
  for (const day of request.days) params.append("day", String(day));
  if (request.grade) params.set("grade", String(request.grade));
  if (request.school) params.set("school", request.school);
  const query = params.toString();
  return query ? `/match?${query}` : "/match";
}

/** A ready-made request, for testers who want to see suggestions straight away. */
export const EXAMPLE_HREF = matchHref({ interests: ["sport", "art", "tech"], days: [1, 2, 4], grade: 4, school: "P01" });

/** Enough to suggest something: an interest and the grade. */
export function isReady(request: MatchRequest): boolean {
  return request.interests.length > 0 && request.grade > 0;
}

export function matchedInterests(course: Course, interests: readonly Interest[]): Interest[] {
  return interests.filter((interest) => INTEREST_KINDS[interest].includes(course.category));
}

function fitsDays(slot: Slot, days: readonly number[]): boolean {
  return days.length === 0 || days.includes(slot.weekday);
}

function feePoints(fee: number): number {
  if (fee === 0) return SCORE.free;
  if (fee <= SCORE.cheapFee) return SCORE.cheap;
  return 0;
}

/** The match score of one slot of a course that fits some of the child's interests. */
export function slotScore(course: Course, slot: Slot, interestCount: number, days: readonly number[]): number {
  const interestPoints = SCORE.interest + (interestCount > 1 ? SCORE.extraInterest : 0);
  const dayPoints = fitsDays(slot, days) ? SCORE.freeDay : 0;
  const seatPoints = Math.min(SCORE.seatsMax, Math.max(0, seatsLeft(slot)));
  return interestPoints + dayPoints + seatPoints + feePoints(course.fee);
}

function bySlotTime(a: Slot, b: Slot): number {
  return a.weekday - b.weekday || a.start.localeCompare(b.start);
}

function byRank(a: Suggestion, b: Suggestion): number {
  return b.score - a.score || seatsLeft(b.slot) - seatsLeft(a.slot) || a.course.id.localeCompare(b.course.id);
}

/** One course as a suggestion, or undefined when it does not fit the child. */
export function suggestCourse(course: Course, request: MatchRequest): Suggestion | undefined {
  if (request.school !== "" && course.school !== request.school) return undefined;
  if (!isForGrade(course, request.grade)) return undefined;
  const interests = matchedInterests(course, request.interests);
  if (interests.length === 0) return undefined;
  const scored = course.slots
    .filter((slot) => canSignUp(slot) && fitsDays(slot, request.days))
    .map((slot) => ({ slot, score: slotScore(course, slot, interests.length, request.days) }))
    .sort((a, b) => b.score - a.score || bySlotTime(a.slot, b.slot));
  const best = scored.at(0);
  if (best === undefined) return undefined;
  return { course, slot: best.slot, slots: scored.map((item) => item.slot), score: best.score, interests };
}

/** The best courses for the child, best first. */
export function suggestCourses(courses: readonly Course[], request: MatchRequest, limit = MAX_SUGGESTIONS): Suggestion[] {
  if (!isReady(request)) return [];
  return courses
    .map((course) => suggestCourse(course, request))
    .filter((suggestion): suggestion is Suggestion => suggestion !== undefined)
    .sort(byRank)
    .slice(0, limit);
}

/** Whether two slots are on the same weekday and their times overlap. */
export function slotsClash(a: Slot, b: Slot): boolean {
  return a.weekday === b.weekday && a.start < b.end && b.start < a.end;
}

/**
 * The week plan: goes down the ranked picks and keeps a course when one of its slots clashes with nothing kept
 * so far. It stays at the top pick's school and keeps one course of each kind.
 */
export function planWeek(suggestions: readonly Suggestion[], limit = MAX_PLANNED): PlannedSlot[] {
  const school = suggestions.at(0)?.course.school;
  const planned: PlannedSlot[] = [];
  for (const suggestion of suggestions) {
    const { course } = suggestion;
    const sameKind = planned.some((item) => item.suggestion.course.category === course.category);
    if (planned.length >= limit || course.school !== school || sameKind) continue;
    const slot = suggestion.slots.find((candidate) => planned.every((item) => !slotsClash(item.slot, candidate)));
    if (slot) planned.push({ suggestion, slot });
  }
  return planned;
}

/** The week plan by weekday, Monday to Friday, each day by start time. */
export function planByWeekday(planned: readonly PlannedSlot[]): { weekday: number; items: PlannedSlot[] }[] {
  return SCHOOL_WEEK.map((weekday) => ({
    weekday,
    items: planned
      .filter((item) => item.slot.weekday === weekday)
      .sort((a, b) => a.slot.start.localeCompare(b.slot.start)),
  }));
}

/** The one-line reason for a pick, such as "喜欢运动 + 周三有空 + 还剩 4 个名额". */
export function matchReason(suggestion: Suggestion, request: MatchRequest, locale: Locale): string {
  const t = translator(locale);
  const parts = suggestion.interests.map((interest) =>
    t("reasonInterest", { interest: t(INTEREST_NAMES[interest]).toLowerCase() }),
  );
  if (request.days.length > 0) parts.push(t("reasonDay", { day: weekdayName(suggestion.slot.weekday, locale) }));
  parts.push(t("reasonSeats", { count: seatsLeft(suggestion.slot) }));
  if (suggestion.course.fee === 0) parts.push(t("reasonFree"));
  return parts.join(" + ");
}
