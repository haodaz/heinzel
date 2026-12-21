// Dictionary keys for the codes in the data (exam kinds, school levels, comment roles).

import type { Metric } from "./ask";
import type { ExamKind, Role, SchoolLevel } from "./data";
import type { MessageKey } from "./i18n/dictionary";

export const METRIC_LABELS: Record<Metric, MessageKey> = {
  average: "askMetricAverage",
  passRate: "askMetricPassRate",
  attendance: "askMetricAttendance",
};

export const EXAM_LABELS: Record<ExamKind, MessageKey> = {
  monthly: "examMonthly",
  midterm: "examMidterm",
  final: "examFinal",
};

export const LEVEL_LABELS: Record<SchoolLevel, MessageKey> = {
  primary: "levelPrimary",
  junior: "levelJunior",
};

export const ROLE_LABELS: Record<Role, MessageKey> = {
  parent: "roleParent",
  teacher: "roleTeacher",
};
