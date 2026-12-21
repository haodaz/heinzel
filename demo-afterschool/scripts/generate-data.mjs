// Generates the fictional Yunxi after-school courses in data/courses.json. Deterministic: the same seed always gives
// the same file. Run with `npm run generate-data`; the output is committed, so the app never generates anything at
// runtime.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DATA_DIR = join(import.meta.dirname, "..", "data");
const COURSES_PER_SCHOOL = 5;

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

const random = createRandom(20_261_222);
const between = (min, max) => Math.round(min + (max - min) * random());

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

const CATEGORIES = [
  { code: "art", name: { zh: "美术", en: "Art" } },
  { code: "coding", name: { zh: "编程", en: "Coding" } },
  { code: "football", name: { zh: "足球", en: "Football" } },
  { code: "choir", name: { zh: "合唱", en: "Choir" } },
  { code: "homework", name: { zh: "作业辅导", en: "Homework club" } },
  { code: "chess", name: { zh: "围棋", en: "Go (weiqi)" } },
  { code: "calligraphy", name: { zh: "书法", en: "Calligraphy" } },
  { code: "science", name: { zh: "科学实验", en: "Science lab" } },
];

const COURSE_NAMES = {
  art: [{ zh: "水彩小画家", en: "Little watercolour painters" }, { zh: "创意手工", en: "Creative crafts" }],
  coding: [{ zh: "图形化编程入门", en: "Block coding for beginners" }, { zh: "Python 小创客", en: "Python makers" }],
  football: [{ zh: "校园足球队", en: "School football team" }, { zh: "趣味足球", en: "Fun football" }],
  choir: [{ zh: "童声合唱团", en: "Children's choir" }, { zh: "班级合唱", en: "Class choir" }],
  homework: [{ zh: "课后作业辅导", en: "Homework club" }, { zh: "安静自习室", en: "Quiet study room" }],
  chess: [{ zh: "围棋启蒙", en: "Go for beginners" }, { zh: "围棋提高班", en: "Go, next level" }],
  calligraphy: [{ zh: "硬笔书法", en: "Pen calligraphy" }, { zh: "毛笔书法", en: "Brush calligraphy" }],
  science: [{ zh: "小小科学家", en: "Little scientists" }, { zh: "趣味物理实验", en: "Fun physics experiments" }],
};

const SURNAMES = [
  ["王", "Wang"], ["李", "Li"], ["张", "Zhang"], ["刘", "Liu"], ["陈", "Chen"], ["杨", "Yang"], ["赵", "Zhao"], ["黄", "Huang"],
  ["周", "Zhou"], ["吴", "Wu"], ["徐", "Xu"], ["孙", "Sun"], ["马", "Ma"], ["朱", "Zhu"], ["胡", "Hu"], ["郭", "Guo"],
];

const TIMES = [
  ["15:40", "16:40"],
  ["16:00", "17:30"],
  ["16:50", "17:50"],
];

const GRADE_RANGES = { primary: [[1, 3], [3, 6], [4, 6], [1, 6]], junior: [[7, 9], [7, 8], [8, 9]] };

/** Slots that a late sign-up list pushed past their capacity (the bureau allowed a few extra pupils). */
const OVERBOOKED = new Set(["C007-1", "C023-1", "C036-2"]);

const courses = [];
let n = 0;
for (const school of SCHOOLS) {
  const categories = [...CATEGORIES].sort(() => random() - 0.5).slice(0, COURSES_PER_SCHOOL);
  for (const category of categories) {
    n++;
    const id = `C${String(n).padStart(3, "0")}`;
    const [surname, pinyin] = SURNAMES[between(0, SURNAMES.length - 1)];
    const range = GRADE_RANGES[school.level][between(0, GRADE_RANGES[school.level].length - 1)];
    const slotCount = random() < 0.45 ? 2 : 1;
    const firstDay = between(1, 5);
    const slots = [];
    for (let k = 0; k < slotCount; k++) {
      const weekday = ((firstDay - 1 + k * 2) % 5) + 1;
      const [start, end] = TIMES[between(0, TIMES.length - 1)];
      const slotId = `${id}-${k + 1}`;
      const capacity = between(12, 30);
      const taken = OVERBOOKED.has(slotId) ? capacity + between(1, 3) : between(Math.floor(capacity * 0.3), capacity);
      slots.push({ id: slotId, weekday, start, end, capacity, taken });
    }
    const building = between(1, 4);
    const roomNumber = between(101, 312);
    courses.push({
      id,
      school: school.code,
      category: category.code,
      name: COURSE_NAMES[category.code][between(0, 1)],
      teacher: { zh: `${surname}老师`, en: `Teacher ${pinyin}` },
      grades: range,
      room: { zh: `${building}号楼 ${roomNumber} 室`, en: `Building ${building}, room ${roomNumber}` },
      fee: category.code === "homework" ? 0 : between(2, 6) * 50,
      slots,
    });
  }
}

const dataset = {
  term: { zh: "2026—2027学年第一学期", en: "Autumn term 2026–2027" },
  schools: SCHOOLS.map(({ code, name, level }) => ({ code, name, level })),
  categories: CATEGORIES,
  courses,
};

mkdirSync(DATA_DIR, { recursive: true });
writeFileSync(join(DATA_DIR, "courses.json"), `${JSON.stringify(dataset, null, 1)}\n`);
console.log(`wrote ${courses.length} courses with ${courses.reduce((sum, c) => sum + c.slots.length, 0)} slots`);
