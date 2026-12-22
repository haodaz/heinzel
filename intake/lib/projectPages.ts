// What the project pages (/projects, /projects/[id]) and the dashboard's projects panel say about each product: its
// introduction, its requests and counts, the crew's report lines and releases about it and its latest checks. Built
// only from data that already exists (the request list, crew_reports, crew_steps "check"). Pure, so tested.

import type { Locale } from "./i18n/locale";
import { PRODUCTS, isProjectId, projectById, type Project, type ProjectId } from "./projects";
import type { CheckRun, MorningReport } from "./reports";
import { formatRequestNumber } from "./receipt";
import { isMessage, projectOf } from "./requestProject";
import type { IntakeRequest } from "./types";

/** The repository the products live in (each one in its own folder). */
export const REPO_TREE_URL = "https://github.com/haodaz/heinzel/tree/main";

/** The products with a page of their own: every registered product, "other" left out (the workshop included). */
export const PROJECT_PAGE_IDS: readonly ProjectId[] = PRODUCTS.map((project) => project.id);

/** 2–4 sentences per product: what it is, who uses it, its AI feature. */
export const PROJECT_INTROS: Record<ProjectId, Record<Locale, string>> = {
  "edu-dashboard": {
    zh: "云溪学情雷达是云溪区教育局的学情驾驶舱：成绩查询、成绩趋势、学校对比和反馈主题都在一块深色屏幕上。教研员、校长和局里的分析人员用它看各校各年级各科的表现。它的 AI 功能是「问数据」：用一句中文或英文提问，比如「初二数学哪所学校进步最大」，它读出学校、年级、科目和学期，给出答案、图表和背后的表格。",
    en: "Yunxi Learning Radar is the district education bureau's analytics cockpit: score lookup, score trends, school comparison and feedback themes on one dark screen. Subject advisors, head teachers and the bureau's analysts use it to see how each school, grade and subject is doing. Its AI feature is \"Ask the data\": ask one question in Chinese or English, such as which school improved most in Grade 8 maths, and it reads the school, grade, subject and term and answers with a sentence, a chart and the table behind it.",
  },
  notice: {
    zh: "云溪家校信使是学校给家长发通知、家长确认已读的家校通知应用。老师写通知、看每个班的已读回执，家长（也包括爷爷奶奶）在手机上看通知并点「我已阅读」。它的 AI 功能是「一键整理」：把老师的草稿整理成三条要点、给老人看的大字版和英文版；回执页还会列出没读的家长，一键生成提醒。",
    en: "Yunxi Parent Messenger is where schools send notices to parents and parents confirm they have read them. Teachers write notices and follow each class's read receipts; parents (grandparents too) read them on their phones and tap \"Confirm read\". Its AI feature is \"Tidy up\": it turns a teacher's draft into three key points, a big-type version for grandparents and an English version; the receipts page lists the parents who have not read yet and drafts a reminder in one tap.",
  },
  afterschool: {
    zh: "云溪课后伙伴是家长给孩子报名课后服务和兴趣班的地方：按学校、年级和星期几找课，看剩余名额，报名或取消。主要用户是家长，也给学校看各课的报名情况。它的 AI 功能是「帮我配课」：选两三个兴趣和有空的日子，它按兴趣、空闲日、名额和价格排出推荐，每门课附一句理由，并排出一张不冲突的周课表。",
    en: "Yunxi After-school Buddy is where parents sign their children up for after-school care and clubs: find courses by school, grade and weekday, see the seats left, sign up or cancel. Parents use it most, and schools see how full each course is. Its AI feature is \"Match me\": pick two or three interests and the free days, and it ranks courses by interest, free day, seats and price, gives each a one-line reason and lays out a clash-free weekly timetable.",
  },
  heinzel: {
    zh: "Heinzel 夜班工坊就是这里：团队白天把需求、截图和文档投进来，夜里一队 AI 精灵分诊、修理、检查、写晨报。提需求的同事和产品主创好大壮都在用它。它的 AI 功能是需求精灵（一次问一个问题，把想法写成清楚的工单）和夜班小队（交给编码 AI 修，用检查和 SonarQube 把关，早上给出晨报）。",
    en: "Heinzel Night Workshop is this place: by day the team drops in requests, screenshots and documents, and overnight a crew of AI elves triages, fixes, checks and writes the morning report. Colleagues who bring requests and the product creator Hao Dazhuang both use it. Its AI features are the Requirements elf (one question at a time until the idea is a clear ticket) and the night crew (hands the work to a coding AI, checks it with tests and SonarQube, and reports in the morning).",
  },
  other: {
    zh: "不属于任何一个产品的需求。",
    en: "Requests that belong to none of the products.",
  },
};

/** The product named in an address (`/projects/<id>`, `/desk?project=<id>`), or null; "other" has no page. */
export function parseProjectParam(value: string | string[] | undefined | null): ProjectId | null {
  const first = Array.isArray(value) ? value[0] : value;
  return isProjectId(first) && first !== "other" ? first : null;
}

/** The product's folder on GitHub, or null. */
export function repoFolderUrl(project: Pick<Project, "folder">): string | null {
  return project.folder ? `${REPO_TREE_URL}/${project.folder.replace(/\/+$/, "")}` : null;
}

/** The product's live host ("demo.aiyeban.com"), or null. */
export function projectHost(project: Pick<Project, "url">): string | null {
  return project.url ? new URL(project.url).host : null;
}

/** The product's requests (messages for 好大壮 left out), newest first. */
export function requestsForProject(requests: readonly IntakeRequest[], id: ProjectId): IntakeRequest[] {
  return requests
    .filter((request) => !isMessage(request) && projectOf(request) === id)
    .sort((a, b) => b.requestNumber - a.requestNumber);
}

export interface ProjectCounts {
  /** Still with the crew: new, triaged, fixing, in progress, checking. */
  open: number;
  /** Waiting for 好大壮's decision (needs_you). */
  waiting: number;
  done: number;
  total: number;
}

export function countRequests(requests: readonly IntakeRequest[]): ProjectCounts {
  const waiting = requests.filter((request) => request.status === "needs_you").length;
  const done = requests.filter((request) => request.status === "done").length;
  return { open: requests.length - waiting - done, waiting, done, total: requests.length };
}

/** The newest moment anything happened to these requests (sent or moved on), or null. */
export function lastActivity(requests: readonly IntakeRequest[]): string | null {
  let best: string | null = null;
  for (const request of requests) {
    for (const at of [request.createdAt, request.updatedAt]) {
      if (Number.isFinite(Date.parse(at)) && (best === null || Date.parse(at) > Date.parse(best))) best = at;
    }
  }
  return best;
}

export interface ProjectSummary {
  project: Project;
  counts: ProjectCounts;
  lastActivity: string | null;
}

/** One summary per product with a page, in the registry's order. */
export function projectSummaries(requests: readonly IntakeRequest[]): ProjectSummary[] {
  return PROJECT_PAGE_IDS.map((id) => {
    const own = requestsForProject(requests, id);
    return { project: projectById(id), counts: countRequests(own), lastActivity: lastActivity(own) };
  });
}

export interface ProjectActivity {
  /** "report": a line in a morning report; "release": the crew's release decision on a request. */
  kind: "report" | "release";
  at: string;
  hz: string;
  /** The report's night and run (for its link), when it came from a report. */
  night: string | null;
  runId: string | null;
  outcome: string;
  reason: string;
  previewUrl: string | null;
  compareUrl: string | null;
  liveUrl: string | null;
}

/**
 * The crew's activity on a product, newest first: every morning report line about it (by its projectId, or by a
 * request number of its requests) and the release decisions on its requests. At most `limit` lines.
 */
export function projectActivity(
  id: ProjectId,
  requests: readonly IntakeRequest[],
  reports: readonly MorningReport[],
  limit = 12,
): ProjectActivity[] {
  const own = requestsForProject(requests, id);
  const numbers = new Set(own.map((request) => formatRequestNumber(request.requestNumber)));
  const lines: ProjectActivity[] = [];
  for (const report of reports) {
    for (const detail of report.details) {
      if (detail.projectId !== id && !numbers.has(detail.hz)) continue;
      lines.push({
        kind: "report",
        at: report.createdAt,
        hz: detail.hz,
        night: report.night,
        runId: report.runId,
        outcome: detail.outcome,
        reason: detail.reason,
        previewUrl: detail.previewUrl,
        compareUrl: detail.compareUrl,
        liveUrl: null,
      });
    }
  }
  for (const request of own) {
    const release = request.crewRelease;
    if (!release?.state) continue;
    lines.push({
      kind: "release",
      at: request.updatedAt,
      hz: formatRequestNumber(request.requestNumber),
      night: null,
      runId: null,
      outcome: release.state,
      reason: "",
      previewUrl: release.previewUrl,
      compareUrl: release.compareUrl,
      liveUrl: release.liveUrl,
    });
  }
  return lines
    .sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0) || b.hz.localeCompare(a.hz))
    .slice(0, Math.max(0, limit));
}

/** The latest check runs on a product's requests (by request id or number), newest first. */
export function projectChecks(id: ProjectId, requests: readonly IntakeRequest[], checks: readonly CheckRun[], limit = 8): CheckRun[] {
  const own = requestsForProject(requests, id);
  const ids = new Set(own.map((request) => request.id));
  const numbers = new Set(own.map((request) => request.requestNumber));
  return checks
    .filter((check) => (check.requestId !== null && ids.has(check.requestId)) || (check.requestNumber !== null && numbers.has(check.requestNumber)))
    .sort((a, b) => (Date.parse(b.startedAt) || 0) - (Date.parse(a.startedAt) || 0))
    .slice(0, Math.max(0, limit));
}

/** The request desk with the product preselected. */
export function deskHrefFor(id: ProjectId): string {
  return `/desk?${new URLSearchParams({ project: id })}`;
}
