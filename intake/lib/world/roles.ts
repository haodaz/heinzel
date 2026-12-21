// Who does what in the workshop, in one plain sentence each, for the people who bring requests: shown under the zone
// signs, in the hover card over each NPC and as the first thing an NPC says. Pure data, tested in both languages.

export interface Text {
  zh: string;
  en: string;
}

export const ROLE_IDS = ["reception", "fixer", "checker", "analyst", "reporter", "creator"] as const;
export type RoleId = (typeof ROLE_IDS)[number];

/** Each role's job, in one line. */
export const ROLE_JOBS: Record<RoleId, Text> = {
  reception: {
    zh: "迎接大家、回答工坊的问题、给好大壮捎留言、帮你看进度；有新需求，我交给需求精灵",
    en: "Welcoming you, answering questions about the workshop, taking messages for Hao Dazhuang, showing your progress, and handing new requests to the Requirements elf",
  },
  fixer: {
    zh: "改代码：修 bug、做小改动，开分支出预览",
    en: "Changes the code: fixes bugs and makes small changes on a branch, with a preview",
  },
  checker: {
    zh: "每个改动都过一遍测试、SonarQube 和 Tirion 审查",
    en: "Runs every change through the tests, SonarQube and a Tirion review",
  },
  analyst: {
    zh: "把所有人的反馈汇总成主题和建议，给好大壮看",
    en: "Gathers everyone's feedback into themes and suggestions for Hao Dazhuang",
  },
  reporter: {
    zh: "每天早上写一份晨报：做了什么、要好大壮定什么",
    en: "Writes the morning report every day: what got done and what Hao Dazhuang needs to decide",
  },
  creator: {
    zh: "产品主创，拍板方向和审美",
    en: "The Product Creator: decides the direction and the look",
  },
};

/** The one-line subtitles of the zones without a crew member of their own. */
export const ZONE_JOBS = {
  meeting: { zh: "精灵们碰头、分活的地方", en: "Where the elves meet and share out the work" },
  pantry: { zh: "泡茶歇脚，小火龙在炉子上睡觉", en: "Tea and a rest; the baby dragon sleeps on the stove" },
  lounge: { zh: "坐下歇一歇，翻翻书", en: "Sit down, rest, read a little" },
  bedroom: { zh: "好大壮睡觉的地方", en: "Where Hao Dazhuang sleeps" },
} satisfies Record<string, Text>;

/** The first line an NPC says: who they are and what they do. */
export function jobLine(name: Text, role: RoleId, locale: "zh" | "en"): string {
  const job = ROLE_JOBS[role][locale];
  return locale === "zh" ? `我是${name.zh}：${job}。` : `${name.en} here. My job: ${job.charAt(0).toLowerCase()}${job.slice(1)}.`;
}
