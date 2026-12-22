// What the pages show about the notices: the teachers' list, a class's notices for its parents, read receipts.

import { DATASET, classByCode, type Notice, type SchoolClass } from "./data";
import type { Locale } from "./i18n/locale";

export const PAGE_SIZE = 15;

export type StatusFilter = "all" | "sent" | "draft";

export interface TeacherFilters {
  school: string;
  status: StatusFilter;
  page: number;
}

export interface TeacherList {
  notices: Notice[];
  total: number;
  pages: number;
  page: number;
}

export function isSent(notice: Notice): boolean {
  return notice.status === "sent";
}

/** The teachers' list: newest first, by school and status, one page at a time. */
export function teacherNotices(notices: readonly Notice[], filters: TeacherFilters): TeacherList {
  const matching = notices
    .filter((notice) => filters.school === "" || notice.school === filters.school)
    .filter((notice) => filters.status === "all" || notice.status === filters.status)
    .sort((a, b) => b.sentAt.localeCompare(a.sentAt));
  const pages = Math.max(1, Math.ceil(matching.length / PAGE_SIZE));
  const page = Math.min(Math.max(1, filters.page), pages);
  return {
    notices: matching.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    total: matching.length,
    pages,
    page,
  };
}

/** The notices a class's parents receive, newest first. */
export function noticesForClass(notices: readonly Notice[], classCode: string): Notice[] {
  return notices.filter((notice) => notice.classes.includes(classCode)).sort((a, b) => b.sentAt.localeCompare(a.sentAt));
}

/** Who a notice goes to, in words: "全校 / Whole school" or the class names. */
export function targetLabel(notice: Notice, locale: Locale, wholeSchool: string): string {
  const schoolClasses = DATASET.classes.filter((item) => item.school === notice.school);
  if (schoolClasses.length > 1 && schoolClasses.every((item) => notice.classes.includes(item.code))) return wholeSchool;
  return notice.classes.map((code) => classByCode(code)?.name[locale] ?? code).join(locale === "zh" ? "、" : ", ");
}

/** How many parents a notice goes to. */
export function recipients(notice: Notice): number {
  return notice.classes.reduce((sum, code) => sum + (classByCode(code)?.parents ?? 0), 0);
}

export interface ReadRow {
  schoolClass: SchoolClass;
  read: number;
  unread: number;
  /** Share of the class's parents who confirmed. */
  rate: number;
}

/** Read receipts per class of a notice. */
export function readRows(notice: Notice): ReadRow[] {
  return notice.classes.flatMap((code) => {
    const schoolClass = classByCode(code);
    if (!schoolClass) return [];
    const read = Math.min(notice.reads[code] ?? 0, schoolClass.parents);
    const unread = schoolClass.parents - read;
    return [{ schoolClass, read, unread, rate: schoolClass.parents > 0 ? read / schoolClass.parents : 0 }];
  });
}

/** Read receipts over several sent notices: confirmed reads out of everyone they went to. */
export function overallReadRate(notices: readonly Notice[]): number {
  const sent = notices.filter(isSent);
  const total = sent.reduce((sum, notice) => sum + recipients(notice), 0);
  const read = sent.reduce(
    (sum, notice) => sum + Object.values(notice.reads).reduce((inner, count) => inner + count, 0),
    0,
  );
  return total === 0 ? 0 : read / total;
}
