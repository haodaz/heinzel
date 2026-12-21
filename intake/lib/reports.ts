// The night crew's morning reports (crew_reports, migration 0005; written by crew/src/report.ts) and check runs
// (crew_steps with step "check"), read defensively for the full pages /reports, /insights and /checks. Every part
// that is missing or malformed is dropped, never guessed. Pure, so tested.

import type { Locale } from "./i18n/locale";

const record = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

const text = (value: unknown, fallback = ""): string => (typeof value === "string" ? value : fallback);

const strings = (value: unknown, max = 20): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.trim() !== "").slice(0, max) : [];

const number = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : 0);

const bilingual = (value: unknown): Record<Locale, string> | null => {
  const raw = record(value);
  return raw && typeof raw.zh === "string" && typeof raw.en === "string" ? { zh: raw.zh, en: raw.en } : null;
};

export interface BriefTheme {
  theme: string;
  projectId: string;
  kind: string;
  count: number;
  askedBy: string[];
  requests: string[];
  quotes: string[];
  summary: string;
}

export interface BriefRecommendation {
  rank: number;
  title: string;
  why: string;
  evidence: string[];
  effort: string;
  risk: string;
}

export interface FullBrief {
  totalRequests: number;
  themes: BriefTheme[];
  newRequests: string[];
  newNotes: string[];
  signals: string[];
  conflicts: string[];
  insights: string[];
  recommendations: BriefRecommendation[];
}

/** The analyst's insight brief with everything the detail page shows; null when nothing usable is in it. */
export function parseFullBrief(value: unknown): FullBrief | null {
  const data = record(value);
  if (!data) return null;
  const themes = (Array.isArray(data.themes) ? data.themes : [])
    .map(record)
    .filter((theme): theme is Record<string, unknown> => theme !== null && typeof theme.theme === "string" && theme.theme !== "")
    .slice(0, 30)
    .map((theme) => ({
      theme: String(theme.theme),
      projectId: text(theme.projectId, "other"),
      kind: text(theme.kind),
      count: number(theme.count),
      askedBy: strings(theme.askedBy),
      requests: strings(theme.requests),
      quotes: strings(theme.quotes, 5),
      summary: text(theme.summary),
    }));
  const recommendations = (Array.isArray(data.recommendations) ? data.recommendations : [])
    .map(record)
    .filter((rec): rec is Record<string, unknown> => rec !== null && typeof rec.title === "string" && rec.title !== "")
    .slice(0, 10)
    .map((rec, i) => ({
      rank: typeof rec.rank === "number" ? rec.rank : i + 1,
      title: String(rec.title),
      why: text(rec.why),
      evidence: strings(rec.evidence, 8),
      effort: text(rec.effort),
      risk: text(rec.risk),
    }));
  const fresh = record(data.newSinceLastNight);
  const brief: FullBrief = {
    totalRequests: number(data.totalRequests),
    themes,
    newRequests: strings(fresh?.requests, 50),
    newNotes: strings(fresh?.notes, 10),
    signals: strings(data.signals, 10),
    conflicts: strings(data.conflicts, 10),
    insights: strings(data.insights, 10),
    recommendations,
  };
  const empty = themes.length === 0 && brief.insights.length === 0 && recommendations.length === 0;
  return empty ? null : brief;
}

export interface ReportDetail {
  hz: string;
  sender: string;
  projectId: string;
  kind: string;
  outcome: string;
  reason: string;
  question: string | null;
  compareUrl: string | null;
  previewUrl: string | null;
  checks: string | null;
  sonar: string | null;
  tries: number;
}

export interface ReportSummary {
  done: number;
  awaitingApproval: number;
  reverted: number;
  needsYou: number;
  failed: number;
  waiting: number;
  untouched: number;
  costUsd: number;
  budgetUsd: number;
  failures: { hz: string; why: string }[];
  forYou: { hz: string | null; text: Record<Locale, string> }[];
}

export interface MorningReport {
  runId: string;
  night: string;
  createdAt: string;
  headline: Record<Locale, string> | null;
  summary: ReportSummary;
  details: ReportDetail[];
  brief: FullBrief | null;
  markdown: string;
}

const https = (value: unknown): string | null => (typeof value === "string" && value.startsWith("https://") ? value : null);

/** One crew_reports row as the pages use it, or null when it has no run id. */
export function parseReportRow(row: unknown): MorningReport | null {
  const raw = record(row);
  if (!raw || typeof raw.run_id !== "string") return null;
  const report = record(raw.report) ?? {};
  const summary = record(report.summary) ?? {};
  const details = (Array.isArray(report.details) ? report.details : [])
    .map(record)
    .filter((d): d is Record<string, unknown> => d !== null && typeof d.hz === "string")
    .slice(0, 200)
    .map((d) => ({
      hz: String(d.hz),
      sender: text(d.sender),
      projectId: text(d.projectId, "other"),
      kind: text(d.kind),
      outcome: text(d.outcome, "untouched"),
      reason: text(d.reason),
      question: typeof d.question === "string" && d.question !== "" ? d.question : null,
      compareUrl: https(d.compareUrl),
      previewUrl: https(d.previewUrl),
      checks: typeof d.checks === "string" ? d.checks : null,
      sonar: typeof d.sonar === "string" ? d.sonar : null,
      tries: number(d.tries),
    }));
  const failures = (Array.isArray(summary.failures) ? summary.failures : [])
    .map(record)
    .filter((f): f is Record<string, unknown> => f !== null && typeof f.hz === "string")
    .map((f) => ({ hz: String(f.hz), why: text(f.why) }));
  const forYou = (Array.isArray(summary.forYou) ? summary.forYou : [])
    .map(record)
    .filter((f): f is Record<string, unknown> => f !== null && typeof f.zh === "string" && typeof f.en === "string")
    .map((f) => ({ hz: typeof f.hz === "string" ? f.hz : null, text: { zh: String(f.zh), en: String(f.en) } }));
  const createdAt = text(raw.created_at, text(report.generatedAt));
  return {
    runId: raw.run_id,
    night: text(report.night, createdAt.slice(0, 10)),
    createdAt,
    headline: bilingual(report.headline),
    summary: {
      done: number(summary.done),
      awaitingApproval: number(summary.awaitingApproval),
      reverted: number(summary.reverted),
      needsYou: number(summary.needsYou),
      failed: number(summary.failed),
      waiting: number(summary.waiting),
      untouched: number(summary.untouched),
      costUsd: number(summary.costUsd),
      budgetUsd: number(summary.budgetUsd),
      failures,
      forYou,
    },
    details,
    brief: parseFullBrief(raw.insight ?? report.insight),
    markdown: text(raw.markdown),
  };
}

export interface CheckCommandView {
  name: string;
  ok: boolean;
  tail: string;
}

export interface CheckRun {
  id: string;
  runId: string;
  requestId: string | null;
  requestNumber: number | null;
  attempt: number;
  status: "started" | "done" | "failed";
  startedAt: string;
  endedAt: string | null;
  summary: string;
  pass: boolean | null;
  reasons: string[];
  commands: CheckCommandView[];
  review: { verdict: string; reasons: string[] } | null;
  sonar: string;
}

/** One crew_steps row of step "check", or null when it is not one. */
export function parseCheckRow(row: unknown): CheckRun | null {
  const raw = record(row);
  if (!raw || typeof raw.id !== "string" || typeof raw.run_id !== "string") return null;
  const output = record(raw.output) ?? {};
  const review = record(output.review);
  const status = raw.status === "done" || raw.status === "failed" ? raw.status : "started";
  return {
    id: raw.id,
    runId: raw.run_id,
    requestId: typeof raw.request_id === "string" ? raw.request_id : null,
    requestNumber: typeof raw.request_number === "number" ? raw.request_number : null,
    attempt: number(raw.attempt) || 1,
    status,
    startedAt: text(raw.started_at),
    endedAt: typeof raw.ended_at === "string" ? raw.ended_at : null,
    summary: text(raw.summary),
    pass: typeof output.pass === "boolean" ? output.pass : null,
    reasons: strings(output.reasons),
    commands: (Array.isArray(output.commands) ? output.commands : [])
      .map(record)
      .filter((c): c is Record<string, unknown> => c !== null && typeof c.name === "string")
      .map((c) => ({ name: String(c.name), ok: c.ok === true, tail: text(c.tail).slice(-2000) })),
    review: review ? { verdict: text(review.verdict, "unknown"), reasons: strings(review.reasons) } : null,
    sonar: text(output.sonar),
  };
}

/** Browser side: the reports, newest first; [] before the migration, the first night or on any failure. */
export async function loadReports(): Promise<MorningReport[]> {
  try {
    const response = await fetch("/api/reports", { cache: "no-store" });
    if (!response.ok) return [];
    const body = (await response.json()) as { reports?: unknown };
    return Array.isArray(body.reports) ? (body.reports as MorningReport[]) : [];
  } catch {
    return [];
  }
}

/** Browser side: the latest check runs, newest first; [] before the migration or on any failure. */
export async function loadChecks(): Promise<CheckRun[]> {
  try {
    const response = await fetch("/api/checks", { cache: "no-store" });
    if (!response.ok) return [];
    const body = (await response.json()) as { checks?: unknown };
    return Array.isArray(body.checks) ? (body.checks as CheckRun[]) : [];
  } catch {
    return [];
  }
}
