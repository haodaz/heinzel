// "Ask the data" (问数据): reads a question in Chinese or English with keyword rules, answers it from the dataset
// and suggests follow-up questions. No AI model is called; the same question always gets the same answer.

import {
  attendanceRate,
  latestTerm,
  monthInTerm,
  summarizeScores,
  type AttendanceRow,
  type Dataset,
  type Localized,
  type ScoreRow,
  type School,
  type Subject,
  type Term,
} from "./data";
import type { Locale } from "./i18n/locale";

export type Metric = "average" | "passRate" | "attendance";
/** value: one number; rank: which group is highest or lowest; change: who gained most since the previous term; trend: per term. */
export type Intent = "value" | "rank" | "change" | "trend";
export type Direction = "high" | "low";
export type Breakdown = "school" | "subject" | "grade" | "term";

export interface ParsedQuestion {
  text: string;
  school?: School;
  grade?: number;
  subject?: Subject;
  /** The term the question names, if any; answers fall back to the newest term. */
  term?: Term;
  metric: Metric;
  intent: Intent;
  direction: Direction;
  /** Whether any school, grade, subject, term, metric or question word was recognised. */
  understood: boolean;
}

export interface AnswerGroup {
  key: string;
  label: Localized;
  value: number;
}

export interface AnswerSeries {
  key: string;
  /** Undefined for the single series of a question about one subject (or about attendance). */
  label?: Localized;
  values: Array<number | null>;
}

export interface AskAnswer {
  question: ParsedQuestion;
  /** The term answered for (named or newest); undefined for trends. */
  term?: Term;
  /** The term compared against for "change" questions. */
  previousTerm?: Term;
  breakdown: Breakdown;
  /** Groups with data: highest first, or lowest first for "low" rank and change questions. */
  groups: AnswerGroup[];
  /** Trend questions: the terms with data and one series per subject (or one series). */
  terms: Term[];
  series: AnswerSeries[];
  /** Trend questions: the value for the whole scope in each of `terms`. */
  overallByTerm: Array<number | null>;
  /** The value (or change) for the whole question scope; null without data. */
  overall: number | null;
  /** Exam records in the question scope, for the link to the score query. */
  matchCount: number;
}

interface Scope {
  school?: string;
  grade?: number;
  subject?: string;
  term?: Term;
}

interface Candidate<T> {
  value: T;
  aliases: readonly string[];
}

const PASS_WORDS = ["及格", "pass"];
const ATTENDANCE_WORDS = ["出勤", "缺勤", "到校率", "attendance", "absen"];
const AVERAGE_WORDS = ["平均", "均分", "分数", "成绩", "average", "score", "mean"];
const RISE_WORDS = ["进步", "提高", "提升", "上升", "增长", "improv", "progress", "gain", "rise", "rose"];
const FALL_WORDS = ["退步", "下降", "下滑", "降低", "dropped", "drop in", "declin", "decrease", "worse"];
const TREND_WORDS = ["趋势", "走势", "变化", "每学期", "各学期", "历年", "trend", "over time", "each term", "per term", "by term"];
const RANK_WORDS = [
  "哪所", "哪个学校", "哪些学校", "哪家", "哪一所", "排名", "排行", "对比", "比较", "最高", "最低", "最好", "最差",
  "which school", "rank", "compare", "best", "worst", "highest", "lowest", "top",
];
const LOW_WORDS = ["最低", "最差", "最少", "垫底", "倒数", "lowest", "worst", "bottom", "least"];
const LATEST_WORDS = ["本学期", "这学期", "这个学期", "最近", "最新", "this term", "latest", "current term"];
const PREVIOUS_WORDS = ["上学期", "上个学期", "上一学期", "last term", "previous term"];

const CHINESE_DIGITS = ["一", "二", "三", "四", "五", "六", "七", "八", "九"];
const JUNIOR_GRADES: Record<number, string> = { 7: "初一", 8: "初二", 9: "初三" };
const ORDINALS = ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th"];

const SUBJECT_ALIASES: Record<string, readonly string[]> = {
  chinese: ["语文", "chinese"],
  math: ["数学", "math", "maths", "mathematics"],
  english: ["英语", "英文", "english"],
  science: ["科学", "science"],
};

/** Short names people use for some schools besides their names. */
const SCHOOL_NICKNAMES: Record<string, readonly string[]> = {
  P02: ["一小"],
  J01: ["二中"],
};

const SCHOOL_SUFFIXES = ["初级中学", "小学", "中学", " junior high", " middle school", " middle", " primary"];

function includesAny(text: string, words: readonly string[]): boolean {
  return words.some((word) => text.includes(word));
}

/** The candidate whose longest alias appears in the text (longer aliases win over shorter ones). */
function findLongest<T>(text: string, candidates: readonly Candidate<T>[]): T | undefined {
  let best: T | undefined;
  let bestLength = 0;
  for (const candidate of candidates) {
    for (const alias of candidate.aliases) {
      if (alias.length > bestLength && text.includes(alias)) {
        best = candidate.value;
        bestLength = alias.length;
      }
    }
  }
  return best;
}

function stripSuffix(name: string): string {
  const suffix = SCHOOL_SUFFIXES.find((item) => name.endsWith(item));
  return suffix === undefined ? name : name.slice(0, -suffix.length);
}

/** Full names, names without "云溪 / Yunxi", and the core of the name when only one school has it. */
function schoolCandidates(schools: readonly School[]): Candidate<School>[] {
  const shortNames = schools.map((school) => [
    school.name.zh.replace(/^云溪/, ""),
    school.name.en.toLowerCase().replace(/^yunxi /, ""),
  ]);
  const cores = shortNames.map((names) => names.map(stripSuffix));
  const coreCount = new Map<string, number>();
  for (const core of cores.flat()) {
    coreCount.set(core, (coreCount.get(core) ?? 0) + 1);
  }
  return schools.map((school, index) => {
    const uniqueCores = (cores[index] ?? []).filter((core) => coreCount.get(core) === 1 && !core.startsWith("第"));
    return {
      value: school,
      aliases: [
        school.name.zh,
        school.name.en.toLowerCase(),
        ...(shortNames[index] ?? []),
        ...uniqueCores,
        ...(SCHOOL_NICKNAMES[school.code] ?? []),
      ],
    };
  });
}

function gradeCandidates(): Candidate<number>[] {
  return CHINESE_DIGITS.map((digit, index) => {
    const grade = index + 1;
    const junior = JUNIOR_GRADES[grade];
    return {
      value: grade,
      aliases: [
        `${digit}年级`,
        `${grade}年级`,
        `grade ${grade}`,
        `grade${grade}`,
        `year ${grade}`,
        `${ORDINALS[index]} grade`,
        ...(junior === undefined ? [] : [junior]),
      ],
    };
  });
}

function subjectCandidates(subjects: readonly Subject[]): Candidate<Subject>[] {
  return subjects.map((subject) => ({
    value: subject,
    aliases: SUBJECT_ALIASES[subject.code] ?? [subject.name.zh, subject.name.en.toLowerCase()],
  }));
}

function termCandidates(terms: readonly Term[]): Candidate<Term>[] {
  return terms.map((term) => {
    const year = term.short.zh.slice(0, 4);
    const season = term.short.zh.slice(4, 5);
    const english = term.short.en.toLowerCase();
    return {
      value: term,
      aliases: [term.code, term.name.zh, term.short.zh, `${year}${season}`, `${year}年${season}`, english, english.replace("autumn", "fall")],
    };
  });
}

function relativeTerm(text: string, intent: Intent, dataset: Pick<Dataset, "terms" | "scores">): Term | undefined {
  const latest = latestTerm(dataset);
  if (latest !== undefined && intent !== "change" && includesAny(text, PREVIOUS_WORDS)) {
    return dataset.terms[dataset.terms.indexOf(latest) - 1];
  }
  return includesAny(text, LATEST_WORDS) ? latest : undefined;
}

function metricOf(text: string): Metric | undefined {
  if (includesAny(text, PASS_WORDS)) {
    return "passRate";
  }
  if (includesAny(text, ATTENDANCE_WORDS)) {
    return "attendance";
  }
  return includesAny(text, AVERAGE_WORDS) ? "average" : undefined;
}

function intentOf(text: string): Intent | undefined {
  if (includesAny(text, RISE_WORDS) || includesAny(text, FALL_WORDS)) {
    return "change";
  }
  if (includesAny(text, TREND_WORDS)) {
    return "trend";
  }
  return includesAny(text, RANK_WORDS) ? "rank" : undefined;
}

function directionOf(text: string, intent: Intent): Direction {
  const words = intent === "change" ? FALL_WORDS : LOW_WORDS;
  return includesAny(text, words) ? "low" : "high";
}

/** Reads school, grade, subject, term, metric and the kind of question from free text. */
export function parseQuestion(question: string, dataset: Dataset): ParsedQuestion {
  const text = question.trim().toLowerCase();
  const metric = metricOf(text);
  const intent = intentOf(text);
  const parsed: ParsedQuestion = {
    text: question.trim(),
    school: findLongest(text, schoolCandidates(dataset.schools)),
    grade: findLongest(text, gradeCandidates()),
    subject: findLongest(text, subjectCandidates(dataset.subjects)),
    metric: metric ?? "average",
    intent: intent ?? "value",
    direction: directionOf(text, intent ?? "value"),
    understood: false,
  };
  parsed.term = findLongest(text, termCandidates(dataset.terms)) ?? relativeTerm(text, parsed.intent, dataset);
  parsed.understood =
    metric !== undefined ||
    intent !== undefined ||
    [parsed.school, parsed.grade, parsed.subject, parsed.term].some((item) => item !== undefined);
  return parsed;
}

function inScope(row: ScoreRow, scope: Scope): boolean {
  if (scope.term !== undefined && (row.date < scope.term.start || row.date > scope.term.end)) {
    return false;
  }
  if (scope.school !== undefined && row.school !== scope.school) {
    return false;
  }
  if (scope.grade !== undefined && row.grade !== scope.grade) {
    return false;
  }
  return scope.subject === undefined || row.subject === scope.subject;
}

function attendanceInScope(row: AttendanceRow, scope: Scope): boolean {
  if (scope.term !== undefined && !monthInTerm(row.month, scope.term)) {
    return false;
  }
  if (scope.school !== undefined && row.school !== scope.school) {
    return false;
  }
  return scope.grade === undefined || row.grade === scope.grade;
}

/** The metric in a scope: average score, pass rate (0..1) or attendance rate (0..1); null without data. */
export function measure(dataset: Pick<Dataset, "scores" | "attendance">, metric: Metric, scope: Scope): number | null {
  if (metric === "attendance") {
    return attendanceRate(dataset.attendance.filter((row) => attendanceInScope(row, scope)));
  }
  const summary = summarizeScores(dataset.scores.filter((row) => inScope(row, scope)));
  return metric === "average" ? summary.average : summary.passRate;
}

function breakdownOf(question: ParsedQuestion): Breakdown {
  if (question.intent === "trend") {
    return "term";
  }
  if (question.school === undefined) {
    return "school";
  }
  return question.subject === undefined && question.metric !== "attendance" ? "subject" : "grade";
}

interface GroupKey {
  key: string;
  label: Localized;
  scope: Partial<Scope>;
}

function groupKeys(breakdown: Breakdown, question: ParsedQuestion, dataset: Dataset): GroupKey[] {
  if (breakdown === "school") {
    return dataset.schools.map((school) => ({ key: school.code, label: school.name, scope: { school: school.code } }));
  }
  if (breakdown === "subject") {
    return dataset.subjects.map((subject) => ({ key: subject.code, label: subject.name, scope: { subject: subject.code } }));
  }
  const school = question.school?.code;
  const taught = new Set(dataset.classes.filter((item) => item.school === school).map((item) => item.grade));
  return dataset.grades
    .filter((grade) => taught.has(grade.grade))
    .map((grade) => ({ key: String(grade.grade), label: grade.name, scope: { grade: grade.grade } }));
}

function baseScope(question: ParsedQuestion): Scope {
  return { school: question.school?.code, grade: question.grade, subject: question.subject?.code };
}

/** The value of the question in one scope: the metric, or for "change" questions its gain since the previous term. */
function valueIn(dataset: Dataset, question: ParsedQuestion, scope: Scope, previous: Term | undefined): number | null {
  const current = measure(dataset, question.metric, scope);
  if (question.intent !== "change") {
    return current;
  }
  const before = previous === undefined ? null : measure(dataset, question.metric, { ...scope, term: previous });
  return current === null || before === null ? null : current - before;
}

function sortGroups(groups: AnswerGroup[], question: ParsedQuestion): AnswerGroup[] {
  const ascending = question.intent !== "value" && question.direction === "low";
  return groups.sort((a, b) => (ascending ? a.value - b.value : b.value - a.value));
}

function trendSeries(dataset: Dataset, question: ParsedQuestion, terms: readonly Term[]): AnswerSeries[] {
  const scope = baseScope(question);
  const perSubject = question.subject === undefined && question.metric !== "attendance";
  const subjects: Array<Subject | undefined> = perSubject ? dataset.subjects : [undefined];
  return subjects.map((subject) => ({
    key: subject?.code ?? "all",
    label: subject?.name,
    values: terms.map((term) =>
      measure(dataset, question.metric, { ...scope, subject: subject?.code ?? scope.subject, term }),
    ),
  }));
}

function countMatches(dataset: Dataset, scope: Scope): number {
  return dataset.scores.filter((row) => inScope(row, scope)).length;
}

function answerTrend(dataset: Dataset, question: ParsedQuestion): AskAnswer {
  const scope = baseScope(question);
  const terms = dataset.terms.filter((term) => measure(dataset, question.metric, { ...scope, term }) !== null);
  const values = terms.map((term) => measure(dataset, question.metric, { ...scope, term }));
  return {
    question,
    breakdown: "term",
    groups: [],
    terms,
    series: trendSeries(dataset, question, terms),
    overallByTerm: values,
    overall: values.at(-1) ?? null,
    matchCount: countMatches(dataset, scope),
  };
}

/** Answers a parsed question from the dataset. */
export function answerQuestion(dataset: Dataset, question: ParsedQuestion): AskAnswer {
  if (question.intent === "trend") {
    return answerTrend(dataset, question);
  }
  const term = question.term ?? latestTerm(dataset);
  const previousTerm =
    question.intent === "change" && term !== undefined ? dataset.terms[dataset.terms.indexOf(term) - 1] : undefined;
  const scope: Scope = { ...baseScope(question), term };
  const breakdown = breakdownOf(question);
  const groups: AnswerGroup[] = [];
  for (const group of groupKeys(breakdown, question, dataset)) {
    const value = valueIn(dataset, question, { ...scope, ...group.scope }, previousTerm);
    if (value !== null) {
      groups.push({ key: group.key, label: group.label, value });
    }
  }
  return {
    question,
    term,
    previousTerm,
    breakdown,
    groups: sortGroups(groups, question),
    terms: [],
    series: [],
    overallByTerm: [],
    overall: valueIn(dataset, question, scope, previousTerm),
    matchCount: question.metric === "attendance" ? 0 : countMatches(dataset, scope),
  };
}

/** The score query with the question's filters, such as /query?term=2025-2026-2&grade=3&subject=english. */
export function queryLinkFor(answer: AskAnswer, dataset: Pick<Dataset, "schools">): string {
  const { question } = answer;
  const params = new URLSearchParams();
  if (answer.term !== undefined) {
    params.set("term", answer.term.code);
  }
  if (question.school !== undefined) {
    params.set("school", String(dataset.schools.indexOf(question.school)));
  }
  if (question.grade !== undefined) {
    params.set("grade", String(question.grade));
  }
  if (question.subject !== undefined) {
    params.set("subject", question.subject.code);
  }
  const search = params.toString();
  return search === "" ? "/query" : `/query?${search}`;
}

const METRIC_WORDS: Record<Metric, Localized> = {
  average: { zh: "平均分", en: "average score" },
  passRate: { zh: "及格率", en: "pass rate" },
  attendance: { zh: "出勤率", en: "attendance" },
};

interface Phrase {
  locale: Locale;
  school?: string;
  grade?: string;
  subject?: string;
  metric: string;
}

function join(locale: Locale, parts: ReadonlyArray<string | undefined>): string {
  return parts.filter((part) => part !== undefined && part !== "").join(locale === "zh" ? "" : " ");
}

function trendQuestion(p: Phrase): string {
  return p.locale === "zh"
    ? `${join("zh", [p.school, p.grade, p.subject, p.metric])}的变化趋势`
    : `${join("en", [p.school, p.grade, p.subject, p.metric])} trend`;
}

function rankQuestion(p: Phrase, direction: Direction): string {
  if (p.locale === "zh") {
    return `哪所学校${join("zh", [p.grade, p.subject, p.metric])}${direction === "high" ? "最高" : "最低"}？`;
  }
  return `Which school has the ${direction === "high" ? "highest" : "lowest"} ${join("en", [p.grade, p.subject, p.metric])}?`;
}

function changeQuestion(p: Phrase): string {
  return p.locale === "zh"
    ? `哪所学校${join("zh", [p.grade, p.subject, p.metric])}进步最大？`
    : `Which school improved most in ${join("en", [p.grade, p.subject, p.metric])}?`;
}

function phraseFor(question: ParsedQuestion, dataset: Dataset, locale: Locale): Phrase {
  const grade = dataset.grades.find((item) => item.grade === question.grade);
  return {
    locale,
    school: question.school?.name[locale],
    grade: grade?.name[locale],
    subject: question.subject?.name[locale],
    metric: METRIC_WORDS[question.metric][locale],
  };
}

function nextSubject(question: ParsedQuestion, subjects: readonly Subject[]): Subject | undefined {
  if (question.subject === undefined || question.metric === "attendance") {
    return undefined;
  }
  return subjects[(subjects.indexOf(question.subject) + 1) % subjects.length];
}

/** Three follow-up questions that the parser understands, in the UI language. */
export function suggestFollowUps(answer: AskAnswer, dataset: Dataset, locale: Locale): string[] {
  const { question } = answer;
  const phrase = phraseFor(question, dataset, locale);
  const top = answer.groups[0];
  const other = nextSubject(question, dataset.subjects);
  const otherMetric: Metric = question.metric === "average" ? "passRate" : "average";
  const candidates = [
    answer.breakdown === "school" && top !== undefined ? join(locale, [top.label[locale], phrase.grade, phrase.subject, phrase.metric]) : undefined,
    question.intent === "trend" ? undefined : trendQuestion(phrase),
    question.intent === "change" ? undefined : changeQuestion(phrase),
    rankQuestion(phrase, question.intent === "rank" && question.direction === "high" ? "low" : "high"),
    other === undefined ? undefined : join(locale, [phrase.school, phrase.grade, other.name[locale], phrase.metric]),
    join(locale, [phrase.school, phrase.grade, phrase.subject, METRIC_WORDS[otherMetric][locale]]),
  ];
  const unique = [...new Set(candidates.filter((item): item is string => item !== undefined))];
  return unique.filter((item) => item.toLowerCase() !== question.text.toLowerCase()).slice(0, 3);
}

/** Questions to start with, shown on the landing page and when a question is not understood. */
export const EXAMPLE_QUESTIONS: Record<Locale, readonly string[]> = {
  zh: ["哪所学校数学进步最大？", "三年级英语及格率", "湖畔小学各科平均分", "初二出勤率的变化趋势", "哪所学校科学平均分最低？"],
  en: [
    "Which school improved most in maths?",
    "Grade 3 English pass rate",
    "Lakeside Primary average score",
    "Grade 8 attendance trend",
    "Which school has the lowest science average score?",
  ],
};
