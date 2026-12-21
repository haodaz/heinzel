// Generates the fictional Yunxi school notices in data/notices.json. Deterministic: the same seed always gives the
// same file. Run with `npm run generate-data`; the output is committed, so the app never generates anything at runtime.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DATA_DIR = join(import.meta.dirname, "..", "data");
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const NOTICE_COUNT = 60;
const DRAFT_COUNT = 4;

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

const random = createRandom(20_261_221);
const between = (min, max) => min + (max - min) * random();
const pick = (items) => items[Math.floor(random() * items.length)];

// The same eight fictional schools as the education dashboard.
const SCHOOLS = [
  { code: "P01", name: { zh: "云溪实验小学", en: "Yunxi Experimental Primary" }, level: "primary" },
  { code: "P02", name: { zh: "云溪第一小学", en: "Yunxi No. 1 Primary" }, level: "primary" },
  { code: "P03", name: { zh: "云溪桂花路小学", en: "Guihua Road Primary" }, level: "primary" },
  { code: "P04", name: { zh: "云溪湖畔小学", en: "Lakeside Primary" }, level: "primary" },
  { code: "P05", name: { zh: "云溪青山小学", en: "Qingshan Primary" }, level: "primary" },
  { code: "J01", name: { zh: "云溪第二中学", en: "Yunxi No. 2 Middle School" }, level: "junior" },
  { code: "J02", name: { zh: "云溪实验中学", en: "Yunxi Experimental Middle" }, level: "junior" },
  { code: "J03", name: { zh: "云溪南湖初级中学", en: "Nanhu Junior High" }, level: "junior" },
];

const GRADE_NAMES = ["一", "二", "三", "四", "五", "六", "七", "八", "九"];
const CLASSES_BY_LEVEL = {
  primary: [
    [3, 1],
    [4, 2],
    [5, 1],
  ],
  junior: [
    [7, 1],
    [8, 2],
    [9, 1],
  ],
};

const classes = SCHOOLS.flatMap((school) =>
  CLASSES_BY_LEVEL[school.level].map(([grade, number]) => ({
    code: `${school.code}-${grade}-${number}`,
    school: school.code,
    grade,
    name: { zh: `${GRADE_NAMES[grade - 1]}年级${number}班`, en: `Grade ${grade}, Class ${number}` },
    parents: Math.round(between(36, 48)),
  })),
);

/** scope "class": one class; "school": every class of the school. */
const TEMPLATES = [
  {
    scope: "school",
    title: { zh: "国庆节放假安排", en: "National Day holiday" },
    body: {
      zh: "10月1日至7日放假，10月8日正常上课。假期请注意出行安全，按时完成假期作业。",
      en: "School is closed from 1 to 7 October and reopens on 8 October. Please travel safely and finish the holiday homework.",
    },
    attachment: null,
    window: ["2026-09-24", "2026-09-29"],
  },
  {
    scope: "class",
    title: { zh: "期中家长会通知", en: "Midterm parent meeting" },
    body: {
      zh: "本周五下午4点在本班教室召开家长会，请每位家长准时参加，如不能到场请提前告知班主任。",
      en: "The parent meeting is this Friday at 4 pm in the classroom. Please come on time, or tell the class teacher in advance.",
    },
    attachment: "家长会议程.pdf",
    window: ["2026-11-02", "2026-11-13"],
  },
  {
    scope: "school",
    title: { zh: "秋季运动会", en: "Autumn sports day" },
    body: {
      zh: "学校将举办秋季运动会，请为孩子准备运动服和运动鞋，当天自带水杯。",
      en: "The school holds its autumn sports day. Please give your child sportswear, trainers and a water bottle.",
    },
    attachment: "运动会项目表.xlsx",
    window: ["2026-10-12", "2026-10-23"],
  },
  {
    scope: "class",
    title: { zh: "本周作业提醒", en: "This week's homework" },
    body: {
      zh: "本周语文背诵第三单元古诗，数学完成练习册第12至15页，周五统一检查。",
      en: "This week: learn the poems of unit 3 by heart and do maths workbook pages 12 to 15. We check on Friday.",
    },
    attachment: null,
    window: ["2026-09-07", "2026-12-18"],
  },
  {
    scope: "school",
    title: { zh: "流感季健康提示", en: "Flu season health tips" },
    body: {
      zh: "近期流感高发，孩子如有发热请在家休息并告知班主任，痊愈后凭证明返校。",
      en: "Flu is going around. If your child has a fever, keep them at home and tell the class teacher; they return with a doctor's note.",
    },
    attachment: "健康提示.pdf",
    window: ["2026-11-16", "2026-12-11"],
  },
  {
    scope: "class",
    title: { zh: "春游回执收集", en: "Class outing reply slip" },
    body: {
      zh: "本班将组织参观科技馆，请家长在周三前确认是否同意孩子参加。",
      en: "The class visits the science museum. Please confirm by Wednesday whether your child may come.",
    },
    attachment: "外出活动告家长书.docx",
    window: ["2026-10-19", "2026-11-27"],
  },
  {
    scope: "school",
    title: { zh: "校园安全教育周", en: "School safety week" },
    body: {
      zh: "本周为安全教育周，请家长与孩子一起学习交通安全和防溺水知识。",
      en: "It is safety week. Please go over road safety and water safety with your child.",
    },
    attachment: null,
    window: ["2026-09-14", "2026-09-25"],
  },
  {
    scope: "class",
    title: { zh: "课后服务调整", en: "Change to after-school care" },
    body: {
      zh: "下周起课后服务结束时间调整为17:30，请家长按时接孩子。",
      en: "From next week after-school care ends at 5:30 pm. Please pick your child up on time.",
    },
    attachment: null,
    window: ["2026-10-26", "2026-12-04"],
  },
  {
    scope: "school",
    title: { zh: "期末考试安排", en: "End-of-term exams" },
    body: {
      zh: "期末考试将于1月中旬进行，具体时间以班级通知为准，请督促孩子合理复习。",
      en: "End-of-term exams are in mid-January; your class will send the exact dates. Please help your child revise steadily.",
    },
    attachment: "期末考试时间表.pdf",
    window: ["2026-12-07", "2026-12-19"],
  },
  {
    scope: "class",
    title: { zh: "图书漂流活动", en: "Book swap" },
    body: {
      zh: "本班开展图书漂流活动，请每位同学带一本适合同龄人阅读的课外书。",
      en: "Our class runs a book swap. Please send one book that suits children of this age.",
    },
    attachment: null,
    window: ["2026-09-21", "2026-11-20"],
  },
];

const dayStart = (iso) => Date.parse(`${iso}T00:00:00+08:00`);

/** A send time in China time: school days, between 07:00 and 21:00 (some before 08:00, before school starts). */
function sendTime(window) {
  for (;;) {
    const day = dayStart(window[0]) + Math.floor(between(0, (dayStart(window[1]) - dayStart(window[0])) / DAY_MS + 1)) * DAY_MS;
    const weekday = new Date(day + 8 * HOUR_MS).getUTCDay();
    if (weekday === 0 || weekday === 6) continue;
    const hour = random() < 0.25 ? 7 : Math.floor(between(8, 21));
    return new Date(day + hour * HOUR_MS + Math.floor(between(0, 4)) * 15 * 60_000);
  }
}

const notices = [];
for (let i = 0; i < NOTICE_COUNT; i++) {
  const template = TEMPLATES[i % TEMPLATES.length];
  const school = SCHOOLS[Math.floor(random() * SCHOOLS.length)];
  const schoolClasses = classes.filter((item) => item.school === school.code);
  const targets = template.scope === "school" ? schoolClasses : [pick(schoolClasses)];
  const sentAt = sendTime(template.window);
  const draft = i >= NOTICE_COUNT - DRAFT_COUNT;
  const reads = {};
  for (const target of targets) {
    reads[target.code] = draft ? 0 : Math.min(target.parents, Math.round(target.parents * between(0.62, 1.02)));
  }
  notices.push({
    id: `N${String(i + 1).padStart(3, "0")}`,
    school: school.code,
    classes: targets.map((item) => item.code),
    title: template.title,
    body: template.body,
    attachment: template.attachment,
    sentAt: sentAt.toISOString(),
    status: draft ? "draft" : "sent",
    reads,
  });
}
notices.sort((a, b) => b.sentAt.localeCompare(a.sentAt));

const dataset = {
  term: { zh: "2026—2027学年第一学期", en: "Autumn term 2026–2027" },
  schools: SCHOOLS.map(({ code, name }) => ({ code, name })),
  classes,
  notices,
};

mkdirSync(DATA_DIR, { recursive: true });
writeFileSync(join(DATA_DIR, "notices.json"), `${JSON.stringify(dataset, null, 1)}\n`);
console.log(`wrote ${notices.length} notices for ${classes.length} classes`);
