// Reads the teachers' list filters from the address (?school=P01&status=draft&page=2).

import type { Dataset } from "./data";
import type { StatusFilter, TeacherFilters } from "./notices";

export type SearchParams = Record<string, string | string[] | undefined>;

const STATUSES: readonly StatusFilter[] = ["all", "sent", "draft"];

export function firstValue(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export function parseTeacherFilters(params: SearchParams, dataset: Dataset): TeacherFilters {
  const school = firstValue(params.school);
  const status = firstValue(params.status) as StatusFilter;
  const page = parseInt(firstValue(params.page), 10);
  return {
    school: dataset.schools.some((item) => item.code === school) ? school : "",
    status: STATUSES.includes(status) ? status : "all",
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

/** The teachers' list address for some filters (defaults left out). */
export function teacherHref(filters: TeacherFilters): string {
  const params = new URLSearchParams();
  if (filters.school) params.set("school", filters.school);
  if (filters.status !== "all") params.set("status", filters.status);
  if (filters.page > 1) params.set("page", String(filters.page));
  const query = params.toString();
  return query ? `/teacher?${query}` : "/teacher";
}
