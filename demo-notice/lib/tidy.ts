// "一键整理 / Tidy up": turns a teacher's long draft into a 3-point summary, a big-type version for grandparents and
// an English version. Everything is deterministic rules and word lists (lib/glossary.ts); no AI model is called.

import {
  EN_FACT_LABELS,
  EN_TEMPLATE,
  EVENTS,
  GLOSSARY,
  MONTHS,
  PLAIN_WORDS,
  RELATIVE_DAYS,
  SURNAME_PINYIN,
  WEEKDAYS,
  ZH_FACT_LABELS,
  type FactKind,
} from "./glossary";

export interface Fact {
  kind: FactKind;
  /** The fact as written in the draft. */
  zh: string;
  /** The fact in English, or null when the glossary cannot translate it. */
  en: string | null;
}

export interface BigLine {
  /** A fact label such as 时间, or null for a plain line. */
  label: string | null;
  text: string;
}

export interface EnglishVersion {
  lines: string[];
  /** Sentences the glossary could not translate, left in Chinese. */
  keptInChinese: string[];
}

export interface TidyResult {
  summary: string[];
  facts: Fact[];
  bigType: BigLine[];
  english: EnglishVersion;
}

export interface Translation {
  text: string;
  /** False when some words were not in the glossary (they are left out of the text). */
  complete: boolean;
}

interface Moment {
  start: number;
  end: number;
  zh: string;
  en: string;
}

interface Found {
  fact: Fact;
  /** The sentence the fact came from, or -1 for the title. */
  index: number;
}

type Category = "time" | "place" | "bring" | "deadline" | "money" | "action" | "event";

const SUMMARY_SIZE = 3;
const MAX_EXTRAS = 3;
const SENTENCE_ENDS = new Set(["。", "！", "？", "!", "?", "；", ";", "\n"]);
const CLAUSE_BREAKS = new Set(["，", ","]);
const PLACES = [
  "操场",
  "礼堂",
  "教室",
  "体育馆",
  "报告厅",
  "多功能厅",
  "会议室",
  "图书馆",
  "食堂",
  "校门口",
  "校门",
  "南门",
  "北门",
  "东门",
  "西门",
  "公园",
  "博物馆",
];
const PLACE_STOPS = new Set(["在", "到", "于", "去", "的", "：", "，"]);
const BRING_VERBS = ["携带", "带", "穿", "准备"];
const NEGATIONS = ["不要", "请勿", "不用", "无需", "别"];
const DEADLINE_LEADS = ["之前", "以前", "前"];
const FILLERS = ["您好", "大家好", "感谢", "谢谢", "辛苦", "支持", "配合", "祝"];

const KEYWORDS: ReadonlyArray<readonly [Category, readonly string[]]> = [
  ["place", [...PLACES, "playground", "hall", "classroom", "gate", "gym"]],
  ["bring", [...BRING_VERBS, "bring", "wear"]],
  ["deadline", ["截止", "之前", "以前", "最晚", "日前", "号前", "）前", ")前", "前交", "前回复", "前提交", "deadline", " by "]],
  ["money", ["元", "费用", "缴费", "收费", "餐费", "yuan", "¥", "fee"]],
  ["action", ["请", "务必", "签字", "回复", "提交", "报名", "接送", "注意", "一定", "please"]],
];

const WEIGHTS: Record<Category, number> = { time: 3, place: 2, bring: 3, deadline: 3, money: 2, action: 1, event: 1 };

const DATE_RE = /(\d{1,2})月(\d{1,2})[日号]/y;
const WEEKDAY_RE = /[（(]?([下本这])?(?:周|星期|礼拜)([一二三四五六日天])[）)]?/y;
const TIME_RE = /(上午|下午|晚上|中午|早上|傍晚)?(\d{1,2})(?:[:：](\d{2})|点(半)?)/y;
const MONEY_RE = /(\d{1,6})元/y;
const CJK_RE = /[\u4e00-\u9fff]/;
const LATIN_RE = /[A-Za-z0-9'.-]/;

const TIME_SUFFIX: Record<string, string> = { 上午: "am", 早上: "am", 下午: "pm", 晚上: "pm", 傍晚: "pm", 中午: "pm" };

const PUNCTUATION: Record<string, string> = {
  "，": ",",
  "、": ",",
  "。": ".",
  "：": ":",
  "；": ";",
  "（": "(",
  "）": ")",
  "！": "!",
  "？": "?",
};

const GLOSSARY_MAP: ReadonlyMap<string, string> = new Map(Object.entries(GLOSSARY));
const LONGEST_ENTRY = Math.max(...Object.keys(GLOSSARY).map((key) => key.length));
const EVENT_NAMES = Object.keys(EVENTS).sort((a, b) => b.length - a.length);
const PLAIN_ENTRIES = Object.entries(PLAIN_WORDS).sort(([a], [b]) => b.length - a.length);

export function hasChinese(text: string): boolean {
  return CJK_RE.test(text);
}

function isSentenceEnd(text: string, index: number): boolean {
  const char = text[index];
  if (SENTENCE_ENDS.has(char)) return true;
  const next = text[index + 1];
  return char === "." && (next === undefined || next === " ");
}

function isClauseBreak(text: string, index: number): boolean {
  return CLAUSE_BREAKS.has(text[index]);
}

/** Splits text wherever isBreak says so, dropping empty parts. */
function splitOn(text: string, isBreak: (text: string, index: number) => boolean): string[] {
  const parts: string[] = [];
  let start = 0;
  for (let index = 0; index <= text.length; index++) {
    if (index === text.length || isBreak(text, index)) {
      const part = text.slice(start, index).trim();
      if (part) parts.push(part);
      start = index + 1;
    }
  }
  return parts;
}

export function splitSentences(text: string): string[] {
  return splitOn(text, isSentenceEnd);
}

function matchAt(pattern: RegExp, text: string, index: number): RegExpExecArray | null {
  pattern.lastIndex = index;
  return pattern.exec(text);
}

function dateInEnglish(match: RegExpExecArray): string | null {
  const month = Number(match[1]);
  const day = Number(match[2]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${day} ${MONTHS[month - 1]}`;
}

function weekdayInEnglish(match: RegExpExecArray): string {
  const prefix = match[1] === "下" ? "next " : "";
  return `${prefix}${WEEKDAYS[match[2]]}`;
}

function timeInEnglish(match: RegExpExecArray): string {
  const hour = Number(match[2]);
  const halfPast = match[4] ? "30" : "00";
  const minutes = match[3] ?? halfPast;
  const suffix = hour <= 12 && match[1] ? ` ${TIME_SUFFIX[match[1]]}` : "";
  return `${hour}:${minutes}${suffix}`;
}

function readRelativeDay(text: string, index: number): { en: string; end: number } | null {
  for (const [zh, en] of Object.entries(RELATIVE_DAYS)) {
    if (text.startsWith(zh, index)) return { en, end: index + zh.length };
  }
  return null;
}

/** The day part of a moment: a date, a weekday (or both), or a relative day such as 明天. */
function readDay(text: string, start: number): { en: string; end: number } | null {
  let end = start;
  const parts: string[] = [];
  const date = matchAt(DATE_RE, text, end);
  const dateEn = date ? dateInEnglish(date) : null;
  if (date && dateEn) {
    parts.push(dateEn);
    end += date[0].length;
  }
  const weekday = matchAt(WEEKDAY_RE, text, end);
  if (weekday) {
    parts.unshift(weekdayInEnglish(weekday));
    end += weekday[0].length;
  }
  if (parts.length > 0) return { en: parts.join(" "), end };
  return readRelativeDay(text, start);
}

/** A date and/or time starting exactly at index, such as 12月26日（周五）上午8:30. */
function readMoment(text: string, start: number): Moment | null {
  const day = readDay(text, start);
  let end = day?.end ?? start;
  const time = matchAt(TIME_RE, text, end);
  const clock = time ? timeInEnglish(time) : "";
  if (time) end += time[0].length;
  if (end === start) return null;
  const en = [day?.en ?? "", clock].filter(Boolean).join(", ");
  return { start, end, zh: text.slice(start, end), en };
}

function findMoment(text: string): Moment | null {
  for (let index = 0; index < text.length; index++) {
    const moment = readMoment(text, index);
    if (moment) return moment;
  }
  return null;
}

function findEvent(text: string): string | null {
  return EVENT_NAMES.find((name) => text.includes(name)) ?? null;
}

function categoriesOf(text: string): Category[] {
  const lower = text.toLowerCase();
  const found = KEYWORDS.filter(([, words]) => words.some((word) => lower.includes(word))).map(([category]) => category);
  if (findMoment(text)) found.push("time");
  if (findEvent(text)) found.push("event");
  return found;
}

/** How likely a sentence carries something parents must know or do. */
export function scoreSentence(sentence: string): number {
  const categories = categoriesOf(sentence);
  if (categories.length === 0) return FILLERS.some((word) => sentence.includes(word)) ? -2 : 0;
  return categories.reduce((sum, category) => sum + WEIGHTS[category], 0);
}

function finishSentence(text: string): string {
  return hasChinese(text) ? `${text}。` : `${text}.`;
}

/** Keeps the clauses of a sentence that carry a fact or an action. */
function compress(sentence: string): string {
  const clauses = splitOn(sentence, isClauseBreak);
  const useful = clauses.filter((clause) => categoriesOf(clause).length > 0);
  const kept = useful.length > 0 ? useful : clauses;
  return finishSentence(kept.join(hasChinese(sentence) ? "，" : ", "));
}

function summarize(sentences: readonly string[], scores: readonly number[]): string[] {
  return sentences
    .map((sentence, index) => ({ sentence, index, score: scores[index] }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, SUMMARY_SIZE)
    .sort((a, b) => a.index - b.index)
    .map((item) => compress(item.sentence))
    .filter((line, index, lines) => lines.indexOf(line) === index);
}

function firstIndexOf(text: string, words: readonly string[]): number {
  const positions = words.map((word) => text.indexOf(word)).filter((position) => position >= 0);
  return positions.length > 0 ? Math.min(...positions) : -1;
}

function stripLead(text: string, leads: readonly string[]): string {
  const lead = leads.find((word) => text.startsWith(word)) ?? "";
  const rest = text.slice(lead.length);
  return rest.startsWith("，") ? rest.slice(1) : rest;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// ---- translation -------------------------------------------------------------------------------------------------

interface Piece {
  text: string;
  /** No space before it (punctuation). */
  glue: boolean;
}

interface Step {
  piece: Piece | null;
  end: number;
  unknown: boolean;
}

function word(text: string, end: number): Step {
  return { piece: { text, glue: false }, end, unknown: false };
}

/** 把报名表交给班主任 → 交报名表给班主任, which the glossary reads as "hand in the sign-up form to the class teacher". */
function reorderBa(text: string): string {
  const ba = text.indexOf("把");
  const handOver = ba >= 0 ? text.indexOf("交给", ba) : -1;
  if (handOver < 0) return text;
  return `${text.slice(0, ba)}交${text.slice(ba + 1, handOver)}给${text.slice(handOver + 2)}`;
}

function readGlossary(text: string, index: number): Step | null {
  for (let length = Math.min(LONGEST_ENTRY, text.length - index); length > 0; length--) {
    const english = GLOSSARY_MAP.get(text.slice(index, index + length));
    if (english !== undefined) return word(english, index + length);
  }
  return null;
}

function readTeacher(text: string, index: number): Step | null {
  const surname = SURNAME_PINYIN.get(text[index]);
  return surname && text.startsWith("老师", index + 1) ? word(`Teacher ${surname}`, index + 3) : null;
}

function readOther(text: string, index: number): Step {
  const char = text[index];
  const mark = PUNCTUATION[char];
  if (mark) return { piece: { text: mark, glue: mark !== "(" }, end: index + 1, unknown: false };
  if (!LATIN_RE.test(char)) return { piece: null, end: index + 1, unknown: CJK_RE.test(char) };
  let end = index;
  while (end < text.length && LATIN_RE.test(text[end])) end++;
  return word(text.slice(index, end), end);
}

function readStep(text: string, index: number): Step {
  const moment = readMoment(text, index);
  if (moment) return word(moment.en, moment.end);
  const money = matchAt(MONEY_RE, text, index);
  if (money) return word(`${money[1]} yuan`, index + money[0].length);
  return readTeacher(text, index) ?? readGlossary(text, index) ?? readOther(text, index);
}

function joinPieces(pieces: readonly Piece[]): string {
  let out = "";
  for (const piece of pieces) {
    if (piece.text === "") continue;
    const space = out === "" || piece.glue || out.endsWith("(") ? "" : " ";
    out += space + piece.text;
  }
  return out;
}

/** Word-by-word English from the glossary, with dates, times and amounts converted. */
export function translatePhrase(input: string): Translation {
  const text = reorderBa(input);
  const pieces: Piece[] = [];
  let complete = true;
  let index = 0;
  while (index < text.length) {
    const step = readStep(text, index);
    if (step.piece) pieces.push(step.piece);
    if (step.unknown) complete = false;
    index = step.end;
  }
  return { text: joinPieces(pieces), complete };
}

function englishOrNull(text: string): string | null {
  const translation = translatePhrase(text);
  return translation.complete && translation.text ? translation.text : null;
}

// ---- key facts -------------------------------------------------------------------------------------------------

function findWhat(title: string, body: string): Found | null {
  const event = findEvent(title) ?? findEvent(body);
  if (event) return { index: -1, fact: { kind: "what", zh: event, en: EVENTS[event] } };
  const zh = title.trim();
  return zh ? { index: -1, fact: { kind: "what", zh, en: englishOrNull(zh) } } : null;
}

function isDeadline(sentence: string): boolean {
  return categoriesOf(sentence).includes("deadline");
}

function findWhen(sentences: readonly string[]): Found | null {
  for (const [index, sentence] of sentences.entries()) {
    const moment = isDeadline(sentence) ? null : findMoment(sentence);
    if (moment) return { index, fact: { kind: "when", zh: moment.zh, en: moment.en } };
  }
  return null;
}

function deadlineFact(sentence: string): Fact {
  const moment = findMoment(sentence);
  if (!moment) return { kind: "deadline", zh: sentence, en: englishOrNull(sentence) };
  const rest = stripLead(sentence.slice(moment.end), DEADLINE_LEADS);
  const action = rest ? englishOrNull(rest) : "";
  const en = action === null ? `by ${moment.en} ${EN_TEMPLATE.inChinese}` : `${action} by ${moment.en}`.trim();
  return { kind: "deadline", zh: sentence.slice(moment.start), en };
}

function findDeadline(sentences: readonly string[]): Found | null {
  const index = sentences.findIndex(isDeadline);
  return index < 0 ? null : { index, fact: deadlineFact(sentences[index]) };
}

function firstPlace(sentence: string): { at: number; place: string } | null {
  let best: { at: number; place: string } | null = null;
  for (const place of PLACES) {
    const at = sentence.indexOf(place);
    const better = best === null || at < best.at || (at === best.at && place.length > best.place.length);
    if (at >= 0 && better) best = { at, place };
  }
  return best;
}

/** The place with the words just before it, such as 学校操场 in 在学校操场举行. */
function placePhrase(sentence: string, at: number, place: string): string {
  let start = at;
  while (start > 0 && at - start < 6 && CJK_RE.test(sentence[start - 1]) && !PLACE_STOPS.has(sentence[start - 1])) start--;
  return sentence.slice(start, at + place.length);
}

function findWhere(sentences: readonly string[]): Found | null {
  for (const [index, sentence] of sentences.entries()) {
    const hit = firstPlace(sentence);
    if (hit) {
      const zh = placePhrase(sentence, hit.at, hit.place);
      return { index, fact: { kind: "where", zh, en: englishOrNull(zh) } };
    }
  }
  return null;
}

/** The part of a clause from its verb (or the "do not" before it) on: 穿校服和运动鞋, 不要带零食. */
function bringPart(clause: string): string | null {
  const verb = firstIndexOf(clause, BRING_VERBS);
  if (verb < 0) return null;
  const negation = firstIndexOf(clause.slice(0, verb), NEGATIONS);
  return clause.slice(negation >= 0 ? negation : verb);
}

function findBring(sentences: readonly string[]): Found | null {
  for (const [index, sentence] of sentences.entries()) {
    const parts = splitOn(sentence, isClauseBreak).flatMap((clause) => bringPart(clause) ?? []);
    if (parts.length > 0) {
      const english = parts.map(englishOrNull);
      const en = english.every((item) => item !== null) ? english.join(", ") : null;
      return { index, fact: { kind: "bring", zh: parts.join("，"), en } };
    }
  }
  return null;
}

function moneyFact(sentence: string): Fact {
  const clause = splitOn(sentence, isClauseBreak).find((part) => categoriesOf(part).includes("money")) ?? sentence;
  const zh = stripLead(clause, ["请"]);
  const amount = findAmount(zh);
  const en = englishOrNull(zh) ?? (amount ? `${amount} yuan ${EN_TEMPLATE.inChinese}` : null);
  return { kind: "money", zh, en };
}

function findAmount(text: string): string | null {
  for (let index = 0; index < text.length; index++) {
    const money = matchAt(MONEY_RE, text, index);
    if (money) return money[1];
  }
  return null;
}

function findMoney(sentences: readonly string[]): Found | null {
  const index = sentences.findIndex((sentence) => categoriesOf(sentence).includes("money"));
  return index < 0 ? null : { index, fact: moneyFact(sentences[index]) };
}

// ---- the three versions ------------------------------------------------------------------------------------------

/** Formal words swapped for plain ones (届时 → 到时候, 务必 → 一定要). */
export function plainWords(text: string): string {
  return PLAIN_ENTRIES.reduce((result, [formal, plain]) => result.replaceAll(formal, plain), text);
}

function bigType(facts: readonly Fact[], extras: readonly string[]): BigLine[] {
  const lines: BigLine[] = facts.map((fact) => ({ label: ZH_FACT_LABELS[fact.kind], text: plainWords(fact.zh) }));
  for (const sentence of extras) {
    for (const clause of splitOn(sentence, isClauseBreak)) {
      const text = finishSentence(plainWords(clause));
      if (!lines.some((line) => line.text === text)) lines.push({ label: null, text });
    }
  }
  return lines;
}

function englishVersion(facts: readonly Fact[], extras: readonly string[]): EnglishVersion {
  const lines: string[] = [EN_TEMPLATE.greeting];
  for (const fact of facts) {
    lines.push(`${EN_FACT_LABELS[fact.kind]}: ${fact.en ?? `${fact.zh} ${EN_TEMPLATE.inChinese}`}`);
  }
  const keptInChinese: string[] = [];
  for (const sentence of extras) {
    const english = englishOrNull(sentence);
    if (english) lines.push(`${EN_TEMPLATE.also}: ${capitalize(english)}.`);
    else keptInChinese.push(finishSentence(sentence));
  }
  lines.push(EN_TEMPLATE.closing);
  return { lines, keptInChinese };
}

/** Tidies a draft: a short summary, the key facts, a big-type version and an English version. */
export function tidyDraft(body: string, title = ""): TidyResult {
  const sentences = splitSentences(body);
  const scores = sentences.map(scoreSentence);
  const found = [
    findWhat(title, body),
    findWhen(sentences),
    findWhere(sentences),
    findBring(sentences),
    findDeadline(sentences),
    findMoney(sentences),
  ].filter((item) => item !== null);
  const used = new Set(found.map((item) => item.index));
  const extras = [...new Set(sentences.filter((_, index) => scores[index] > 0 && !used.has(index)))].slice(0, MAX_EXTRAS);
  const facts = found.map((item) => item.fact);
  return {
    summary: summarize(sentences, scores),
    facts,
    bigType: bigType(facts, extras),
    english: englishVersion(facts, extras),
  };
}
