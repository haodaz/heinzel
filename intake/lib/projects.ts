// The products Heinzel serves: every request says which one it is about, so the night crew (Claude Code) opens the
// right project folder. This is the one registry; `projects.json` at the repository root is the same list for the
// night crew (kept in step by tests/projects.test.ts; regenerate with `UPDATE_PROJECTS_JSON=1 npm test`).
//
// Feedback links: every product's "提需求 / Send feedback" button opens
//   https://www.aiyeban.com/inbox?from=<the current page URL, encoded>
// (build it with `feedbackLinkFor`). The intake accepts `from` only for https URLs on a registered product's host,
// prefills "页面: <url>" and the receptionist guesses the product from that host. A new product (demo-notice,
// demo-afterschool) only needs its entry here, with its `url`, and the same link in its header and footer.

import type { Locale } from "./i18n/locale";

export const PROJECT_IDS = ["edu-dashboard", "notice", "afterschool", "heinzel", "other"] as const;
export type ProjectId = (typeof PROJECT_IDS)[number];

/** Whether the project was guessed by the receptionist (and accepted) or picked by the visitor. */
export const PROJECT_SOURCES = ["guessed", "picked"] as const;
export type ProjectSource = (typeof PROJECT_SOURCES)[number];

export interface Project {
  id: ProjectId;
  name: Record<Locale, string>;
  /** A short name for tags and crew lines. */
  short: Record<Locale, string>;
  description: Record<Locale, string>;
  /** Where it runs (https), or null for "other". */
  url: string | null;
  /** Its folder, relative to the repository root, or null for "other". */
  folder: string | null;
  /** Words in a request that point at this product (matched case-insensitively). */
  keywords: readonly string[];
  /** The tag colour. */
  color: string;
}

export const PROJECTS: readonly Project[] = [
  {
    id: "edu-dashboard",
    name: { zh: "云溪区教育数据看板", en: "Yunxi Education Dashboard" },
    short: { zh: "教育看板", en: "Dashboard" },
    description: {
      zh: "云溪区教育局的数据看板：成绩查询、成绩趋势、学校对比和反馈主题。",
      en: "The Yunxi district education bureau's dashboard: scores, score trends, school comparison and feedback themes.",
    },
    url: "https://demo.aiyeban.com",
    folder: "demo-app/",
    keywords: ["看板", "成绩", "平均分", "及格率", "出勤", "学校对比", "成绩趋势", "反馈主题", "dashboard", "scores", "grades", "attendance", "pass rate"],
    color: "#e2b04a",
  },
  {
    id: "notice",
    name: { zh: "云溪家校通知", en: "Yunxi School Notices" },
    short: { zh: "家校通知", en: "Notices" },
    description: {
      zh: "学校给家长发通知、家长确认已读的小程序。",
      en: "Schools send notices to parents, and parents confirm they have read them.",
    },
    url: "https://notice.aiyeban.com",
    folder: "demo-notice/",
    keywords: ["通知", "家校", "公告", "已读", "推送", "notice", "notices", "announcement", "read receipt"],
    color: "#7fd1c7",
  },
  {
    id: "afterschool",
    name: { zh: "云溪课后服务报名", en: "Yunxi After-school Sign-up" },
    short: { zh: "课后服务", en: "After-school" },
    description: {
      zh: "家长为孩子报名课后服务和兴趣班。",
      en: "Parents sign their children up for after-school care and clubs.",
    },
    url: "https://afterschool.aiyeban.com",
    folder: "demo-afterschool/",
    keywords: ["课后服务", "课后", "报名", "兴趣班", "托管", "after-school", "afterschool", "sign-up", "sign up", "enrol", "enroll", "club"],
    color: "#b9a3f0",
  },
  {
    id: "heinzel",
    name: { zh: "Heinzel 夜班工坊", en: "Heinzel Night Workshop" },
    short: { zh: "夜班工坊", en: "Workshop" },
    description: {
      zh: "就是这里：投递需求、看回执的夜班工坊。",
      en: "This place: the night workshop where requests are dropped in and receipts kept.",
    },
    url: "https://www.aiyeban.com",
    folder: "intake/",
    keywords: ["工坊", "夜班", "精灵", "回执", "前台", "heinzel", "workshop", "elf", "elves", "receipt"],
    color: "#f29bb8",
  },
  {
    id: "other",
    name: { zh: "其他 / 不确定", en: "Other / not sure" },
    short: { zh: "不确定", en: "Not sure" },
    description: {
      zh: "不属于上面任何一个，或者还说不清。",
      en: "None of the above, or not clear yet.",
    },
    url: null,
    folder: null,
    keywords: [],
    color: "#a88f6c",
  },
];

/** The products a visitor can name (everything but "other"). */
export const PRODUCTS: readonly Project[] = PROJECTS.filter((project) => project.id !== "other");

export function isProjectId(value: unknown): value is ProjectId {
  return typeof value === "string" && (PROJECT_IDS as readonly string[]).includes(value);
}

export function projectById(id: ProjectId): Project {
  return PROJECTS.find((project) => project.id === id) ?? PROJECTS[PROJECTS.length - 1];
}

/** The hosts whose pages may send visitors here with ?from= (every product with a URL, except the intake itself). */
export const FEEDBACK_HOSTS: readonly string[] = PRODUCTS.filter((project) => project.id !== "heinzel" && project.url)
  .map((project) => new URL(project.url as string).host);

/** The product a page URL belongs to, by its host, or null. */
export function projectForUrl(href: string): ProjectId | null {
  if (!URL.canParse(href)) return null;
  const host = new URL(href).host;
  return PRODUCTS.find((project) => project.url !== null && new URL(project.url).host === host)?.id ?? null;
}

/** The feedback link a product page puts behind its "提需求 / Send feedback" button. */
export function feedbackLinkFor(pageUrl: string): string {
  return `https://www.aiyeban.com/inbox?${new URLSearchParams({ from: pageUrl })}`;
}
