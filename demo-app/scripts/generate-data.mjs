// Generates the fictional Yunxi district education data in data/. Deterministic: the same seed always gives the same files.
// Run with `npm run generate-data`; the output is committed, so the app never generates anything at runtime.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DATA_DIR = join(import.meta.dirname, "..", "data");
const TEMPLATES = JSON.parse(readFileSync(join(import.meta.dirname, "feedback-templates.json"), "utf8"));
const DAY_MS = 86_400_000;
const FEEDBACK_COUNT = 300;

function createRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const random = createRandom(20_261_220);
const between = (min, max) => min + (max - min) * random();
const chance = (probability) => random() < probability;
const pick = (items) => items[Math.floor(random() * items.length)];

/** strength: points above the district mean; growth: points gained per term; classes: classes per grade; size: pupils per class. */
const SCHOOLS = [
  { code: "P01", name: { zh: "云溪实验小学", en: "Yunxi Experimental Primary" }, level: "primary", classes: 3, size: 44, strength: 5, growth: 0.3 },
  { code: "P02", name: { zh: "云溪第一小学", en: "Yunxi No. 1 Primary" }, level: "primary", classes: 4, size: 49, strength: 2, growth: -0.5 },
  { code: "P03", name: { zh: "云溪桂花路小学", en: "Guihua Road Primary" }, level: "primary", classes: 3, size: 42, strength: 0.5, growth: 0.6 },
  { code: "P04", name: { zh: "云溪湖畔小学", en: "Lakeside Primary" }, level: "primary", classes: 2, size: 40, strength: -1.5, growth: 0.9 },
  { code: "P05", name: { zh: "云溪青山小学", en: "Qingshan Primary" }, level: "primary", classes: 1, size: 31, strength: -5, growth: 0.4 },
  { code: "J01", name: { zh: "云溪第二中学", en: "Yunxi No. 2 Middle School" }, level: "junior", classes: 6, size: 47, strength: 1, growth: -0.6 },
  { code: "J02", name: { zh: "云溪实验中学", en: "Yunxi Experimental Middle" }, level: "junior", classes: 5, size: 45, strength: 4, growth: 0.2 },
  { code: "J03", name: { zh: "云溪南湖初级中学", en: "Nanhu Junior High" }, level: "junior", classes: 4, size: 43, strength: -3, growth: 0.7 },
];
const SCHOOL_BY_CODE = new Map(SCHOOLS.map((school) => [school.code, school]));

const GRADE_NAMES = ["一", "二", "三", "四", "五", "六", "七", "八", "九"];
const GRADES = GRADE_NAMES.map((number, index) => ({ grade: index + 1, name: { zh: `${number}年级`, en: `Grade ${index + 1}` } }));
const GRADES_BY_LEVEL = { primary: [1, 2, 3, 4, 5, 6], junior: [7, 8, 9] };
/** Under the "double reduction" rules, grades 1 and 2 sit no written exams. */
const FIRST_TESTED_GRADE = 3;
/** Higher grades score a little lower. */
const GRADE_EFFECTS = { 3: 4, 4: 2, 5: 0, 6: -1, 7: -1, 8: -4, 9: -3 };

/** offset: points against the district mean; trend: change per term (index 0 to 3). */
const SUBJECTS = [
  { code: "chinese", name: { zh: "语文", en: "Chinese" }, offset: 0.5, trend: [0, 0.4, -0.3, 0.5] },
  { code: "math", name: { zh: "数学", en: "Mathematics" }, offset: -1.5, trend: [0, 1.2, 2.1, 3.2] },
  { code: "english", name: { zh: "英语", en: "English" }, offset: 1, trend: [0, 0.9, -2.7, -1.2] },
  { code: "science", name: { zh: "科学", en: "Science" }, offset: 2, trend: [0, -0.6, 0.7, 1.6] },
];

/** Primary schools sit only midterm and final exams; junior high schools add a monthly test. */
const EXAMS_BY_LEVEL = { primary: ["midterm", "final"], junior: ["monthly", "midterm", "final"] };
const EXAM_EFFECTS = { monthly: 1, midterm: 0, final: -1.5 };

/** Two school years; each final exam is held on the last day of its term. */
const TERMS = [
  {
    code: "2024-2025-1",
    name: { zh: "2024—2025学年第一学期", en: "2024–25 school year, term 1" },
    short: { zh: "2024秋季", en: "Autumn 2024" },
    start: "2024-09-02",
    end: "2025-01-17",
    exams: { monthly: "2024-10-17", midterm: "2024-11-14", final: "2025-01-17" },
  },
  {
    code: "2024-2025-2",
    name: { zh: "2024—2025学年第二学期", en: "2024–25 school year, term 2" },
    short: { zh: "2025春季", en: "Spring 2025" },
    start: "2025-02-17",
    end: "2025-06-27",
    exams: { monthly: "2025-03-27", midterm: "2025-04-24", final: "2025-06-27" },
  },
  {
    code: "2025-2026-1",
    name: { zh: "2025—2026学年第一学期", en: "2025–26 school year, term 1" },
    short: { zh: "2025秋季", en: "Autumn 2025" },
    start: "2025-09-01",
    end: "2026-01-23",
    exams: { monthly: "2025-10-16", midterm: "2025-11-13", final: "2026-01-23" },
  },
  {
    code: "2025-2026-2",
    name: { zh: "2025—2026学年第二学期", en: "2025–26 school year, term 2" },
    short: { zh: "2026春季", en: "Spring 2026" },
    start: "2026-03-02",
    end: "2026-07-03",
    exams: { monthly: "2026-03-26", midterm: "2026-04-23", final: "2026-07-03" },
  },
];

/** School days per month in the two school years. */
const SCHOOL_DAYS = [
  ["2024-09", 20], ["2024-10", 16], ["2024-11", 21], ["2024-12", 22], ["2025-01", 13],
  ["2025-02", 9], ["2025-03", 21], ["2025-04", 20], ["2025-05", 18], ["2025-06", 19],
  ["2025-09", 21], ["2025-10", 16], ["2025-11", 20], ["2025-12", 23], ["2026-01", 17],
  ["2026-03", 22], ["2026-04", 20], ["2026-05", 18], ["2026-06", 21], ["2026-07", 3],
];
/** Winter flu season lowers attendance. */
const FLU_MONTHS = new Set(["12", "01"]);

const BASE_SCORE = 79;
const PASS_MARK = 60;

/** Share of a normal distribution below z standard deviations (Abramowitz–Stegun approximation). */
function normalShare(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const density = Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI);
  const tail = density * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? 1 - tail : tail;
}

/** The classes of the current school year; skill is the class's own points above its school. */
function buildClasses() {
  const classes = [];
  for (const school of SCHOOLS) {
    for (const grade of GRADES_BY_LEVEL[school.level]) {
      for (let number = 1; number <= school.classes; number += 1) {
        const students = school.size + Math.round(between(-3, 3));
        classes.push({ school: school.code, grade, class: number, students, skill: between(-3, 3) });
      }
    }
  }
  return classes;
}

function classesCsv(classes) {
  const lines = ["school,grade,class,students", ...classes.map((item) => `${item.school},${item.grade},${item.class},${item.students}`)];
  return `${lines.join("\n")}\n`;
}

/** Every exam sitting in date order. */
function sittings() {
  return TERMS.flatMap((term, termIndex) =>
    Object.entries(term.exams).map(([kind, date]) => ({ kind, date, termIndex })),
  ).sort((a, b) => a.date.localeCompare(b.date));
}

function scoreLine(sitting, schoolClass, subject) {
  const school = SCHOOL_BY_CODE.get(schoolClass.school);
  const mean =
    BASE_SCORE +
    school.strength +
    school.growth * sitting.termIndex +
    subject.offset +
    subject.trend[sitting.termIndex] +
    GRADE_EFFECTS[schoolClass.grade] +
    EXAM_EFFECTS[sitting.kind] +
    schoolClass.skill +
    between(-2.5, 2.5);
  const average = Math.min(97, Math.max(45, mean));
  const students = schoolClass.students - (chance(0.3) ? 1 : 0) - (chance(0.1) ? 1 : 0);
  const spread = school.level === "primary" ? 10 : 13;
  const passed = Math.min(students, Math.round(students * normalShare((average - PASS_MARK) / spread)));
  const fields = [sitting.date, sitting.kind, school.code, schoolClass.grade, schoolClass.class, subject.code, students, average.toFixed(1), passed];
  return fields.join(",");
}

function sitsExam(schoolClass, kind) {
  const school = SCHOOL_BY_CODE.get(schoolClass.school);
  return schoolClass.grade >= FIRST_TESTED_GRADE && EXAMS_BY_LEVEL[school.level].includes(kind);
}

function scoresCsv(classes) {
  const lines = ["date,exam,school,grade,class,subject,students,average,passed"];
  for (const sitting of sittings()) {
    for (const schoolClass of classes.filter((item) => sitsExam(item, sitting.kind))) {
      lines.push(...SUBJECTS.map((subject) => scoreLine(sitting, schoolClass, subject)));
    }
  }
  return `${lines.join("\n")}\n`;
}

function attendanceLine(month, days, school, grade, students) {
  const expected = students * days;
  const flu = FLU_MONTHS.has(month.slice(5)) ? 0.018 : 0;
  const rate = Math.min(0.995, 0.968 + school.strength * 0.0015 - flu + between(-0.006, 0.006));
  return `${month},${school.code},${grade},${expected},${Math.round(expected * rate)}`;
}

function attendanceCsv(classes) {
  const enrolment = new Map();
  for (const item of classes) {
    const key = `${item.school}|${item.grade}`;
    enrolment.set(key, (enrolment.get(key) ?? 0) + item.students);
  }
  const lines = ["month,school,grade,expected,present"];
  for (const [month, days] of SCHOOL_DAYS) {
    for (const [key, students] of enrolment) {
      const [code, grade] = key.split("|");
      lines.push(attendanceLine(month, days, SCHOOL_BY_CODE.get(code), grade, students));
    }
  }
  return `${lines.join("\n")}\n`;
}

const THEMES = Object.keys(TEMPLATES.themes);

/** Schools with a known weak spot get more comments, and more negative ones, about it. */
const WEAK_SPOTS = { P02: "classSize", P05: "facilities", J01: "examPressure", J03: "canteen" };

function pickTheme(schoolCode, exclude) {
  const weakSpot = WEAK_SPOTS[schoolCode];
  if (weakSpot && weakSpot !== exclude && chance(0.4)) {
    return weakSpot;
  }
  return pick(THEMES.filter((theme) => theme !== exclude));
}

function pickSentiment(schoolCode) {
  const negativeShare = WEAK_SPOTS[schoolCode] ? 0.5 : 0.3;
  const roll = random();
  if (roll < negativeShare) {
    return "negative";
  }
  return roll < negativeShare + 0.15 ? "neutral" : "positive";
}

const RATINGS = { positive: [4, 5], neutral: [3], negative: [1, 2] };

/** A day inside one of the terms. */
function commentDate() {
  const term = pick(TERMS);
  const start = Date.parse(`${term.start}T00:00:00Z`);
  const days = Math.round((Date.parse(`${term.end}T00:00:00Z`) - start) / DAY_MS);
  return new Date(start + Math.floor(random() * (days + 1)) * DAY_MS).toISOString().slice(0, 10);
}

function makeComment() {
  const school = pick(SCHOOLS).code;
  const role = chance(0.7) ? "parent" : "teacher";
  const language = chance(0.8) ? "zh" : "en";
  const date = commentDate();
  if (chance(0.14)) {
    return { date, school, role, rating: pick([2, 3, 4, 5]), language, text: pick(TEMPLATES.unclassified[language]) };
  }
  const sentiment = pickSentiment(school);
  const themes = [pickTheme(school)];
  if (chance(0.15)) {
    themes.push(pickTheme(school, themes[0]));
  }
  const tones = sentiment === "neutral" ? ["positive", "negative"] : [sentiment, sentiment];
  const sentences = themes.map((theme, index) => pick(TEMPLATES.themes[theme][role][language][tones[index]]));
  return { date, school, role, rating: pick(RATINGS[sentiment]), language, text: sentences.join(language === "zh" ? "" : " ") };
}

function feedback() {
  const comments = Array.from({ length: FEEDBACK_COUNT }, makeComment);
  comments.sort((a, b) => a.date.localeCompare(b.date) || a.school.localeCompare(b.school));
  return comments.map((comment, index) => ({ id: `F${String(index + 1).padStart(3, "0")}`, ...comment }));
}

function writeJson(name, value) {
  writeFileSync(join(DATA_DIR, name), `${JSON.stringify(value, null, 2)}\n`);
}

const classes = buildClasses();
mkdirSync(DATA_DIR, { recursive: true });
writeJson("schools.json", SCHOOLS.map(({ code, name, level }) => ({ code, name, level })));
writeJson("grades.json", GRADES);
writeJson("subjects.json", SUBJECTS.map(({ code, name }) => ({ code, name })));
writeJson("terms.json", TERMS.map(({ code, name, short, start, end }) => ({ code, name, short, start, end })));
writeFileSync(join(DATA_DIR, "classes.csv"), classesCsv(classes));
writeFileSync(join(DATA_DIR, "scores.csv"), scoresCsv(classes));
writeFileSync(join(DATA_DIR, "attendance.csv"), attendanceCsv(classes));
writeJson("feedback.json", feedback());
