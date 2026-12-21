// The analyst's data (themes over ALL requests) and the morning report (JSON + bilingual markdown).

import { hz } from "./log.ts";
import { projectName } from "./projects.ts";
import type { CrewRequest, RunRow, StepRow, TriageResult } from "./types.ts";

export interface Theme {
  theme: string;
  projectId: string;
  kind: string;
  count: number;
  askedBy: string[];
  requests: string[];
  quotes: string[];
}

export interface Recommendation {
  rank: number;
  title: string;
  why: string;
  evidence: string[];
  effort: string;
}

export interface InsightBrief {
  totalRequests: number;
  themes: Theme[];
  signals: string[];
  conflicts: string[];
  insights: string[];
  recommendations: Recommendation[];
}

export type Outcome = "shipped" | "needs_you" | "failed" | "waiting" | "in_progress" | "untouched";

export interface RequestDetail {
  hz: string;
  sender: string;
  projectId: string;
  kind: string;
  status: string;
  outcome: Outcome;
  reason: string;
  question: string | null;
  branch: string | null;
  compareUrl: string | null;
  previewUrl: string | null;
  checks: string | null;
  sonar: string | null;
  tries: number;
}

export interface MorningReport {
  runId: string;
  night: string;
  generatedAt: string;
  headline: { zh: string; en: string };
  insight: InsightBrief;
  summary: {
    done: number;
    needsYou: number;
    failed: number;
    waiting: number;
    untouched: number;
    costUsd: number;
    budgetUsd: number;
    budgetStopped: boolean;
    fixerCostUsd: number;
    failures: { hz: string; why: string }[];
  };
  details: RequestDetail[];
}

const quote = (text: string) => {
  const clean = text.replace(/—— 产品 \/ Product: .*$/m, "").replace(/\s+/g, " ").trim();
  return clean.length > 90 ? `${clean.slice(0, 90)}…` : clean;
};

/** The latest finished triage of each request. */
export function triageOf(steps: StepRow[], requestId: string): TriageResult | null {
  const done = steps.filter((s) => s.requestId === requestId && s.step === "triage" && s.status === "done").sort((a, b) => a.attempt - b.attempt);
  return ((done.at(-1)?.output as { triage?: TriageResult } | undefined)?.triage ?? null) as TriageResult | null;
}

/** Themes: requests grouped by product and kind, biggest first, with who asked and quotes. Uses every request so far. */
export function buildThemes(requests: CrewRequest[], steps: StepRow[]): Theme[] {
  const groups = new Map<string, Theme>();
  for (const r of requests) {
    const t = triageOf(steps, r.id);
    const projectId = t?.projectId ?? r.projectId ?? "other";
    const kind = t?.kind ?? "untriaged";
    const key = `${projectId}:${kind}`;
    const theme = groups.get(key) ?? { theme: `${projectName(projectId, "zh")} / ${projectName(projectId, "en")} · ${kind}`, projectId, kind, count: 0, askedBy: [], requests: [], quotes: [] };
    theme.count += 1;
    if (!theme.askedBy.includes(r.sender)) theme.askedBy.push(r.sender);
    theme.requests.push(hz(r.requestNumber));
    if (theme.quotes.length < 3) theme.quotes.push(`${hz(r.requestNumber)} ${r.sender}: "${quote(r.text)}"`);
    groups.set(key, theme);
  }
  return [...groups.values()].sort((a, b) => b.count - a.count || a.theme.localeCompare(b.theme));
}

export function analystData(requests: CrewRequest[], steps: StepRow[]) {
  return {
    themes: buildThemes(requests, steps),
    requests: requests.map((r) => {
      const t = triageOf(steps, r.id);
      return { hz: hz(r.requestNumber), sender: r.sender, createdAt: r.createdAt, kind: t?.kind ?? null, projectId: t?.projectId ?? r.projectId, status: r.status, text: quote(r.text) };
    }),
  };
}

const strs = (v: unknown, max = 8) => (Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, max) : []) as string[];

export function insightBrief(requests: CrewRequest[], steps: StepRow[], analyst: Record<string, unknown>): InsightBrief {
  const recs = Array.isArray(analyst.recommendations) ? (analyst.recommendations as Record<string, unknown>[]) : [];
  return {
    totalRequests: requests.length,
    themes: buildThemes(requests, steps),
    signals: strs(analyst.signals),
    conflicts: strs(analyst.conflicts),
    insights: strs(analyst.insights, 5),
    recommendations: recs.slice(0, 5).map((r, i) => ({
      rank: typeof r.rank === "number" ? r.rank : i + 1,
      title: String(r.title ?? ""),
      why: String(r.why ?? ""),
      evidence: strs(r.evidence, 5),
      effort: String(r.effort ?? "?"),
    })),
  };
}

/** What happened to one request, from its steps. */
export function detailOf(r: CrewRequest, steps: StepRow[]): RequestDetail {
  const mine = steps.filter((s) => s.requestId === r.id);
  const last = (step: string) => mine.filter((s) => s.step === step && s.status === "done").sort((a, b) => a.attempt - b.attempt).at(-1);
  const t = triageOf(steps, r.id);
  const brief = last("brief")?.output as { brief?: { branch?: string } } | undefined;
  const push = last("push")?.output as { push?: { compareUrl?: string; previewUrl?: string } } | undefined;
  const check = last("check");
  const checkOut = check?.output as { pass?: boolean; reasons?: string[]; sonar?: string; commands?: { name: string; ok: boolean }[] } | undefined;
  const fix = last("fix");
  const fixOut = fix?.output as { fix?: { ok?: boolean; summary?: string } } | undefined;
  let outcome: Outcome = "untouched";
  let reason = t?.reason ?? "";
  if (t) {
    const route = (last("triage")?.output as { route?: string } | undefined)?.route;
    if (route === "dispatch") {
      if (checkOut?.pass === true) outcome = "shipped";
      else if (check && check.attempt >= 2 && checkOut?.pass === false) {
        outcome = "failed";
        reason = `checks failed twice: ${(checkOut.reasons ?? []).join("; ")}`;
      } else if (fix && fix.attempt >= 2 && fixOut?.fix?.ok === false) {
        outcome = "failed";
        reason = `Claude Code did not finish twice: ${fixOut.fix.summary ?? ""}`;
      } else outcome = "in_progress";
    } else if (t.kind === "vague") outcome = "waiting";
    else outcome = "needs_you";
  }
  return {
    hz: hz(r.requestNumber),
    sender: r.sender,
    projectId: t?.projectId ?? r.projectId ?? "other",
    kind: t?.kind ?? "-",
    status: r.status,
    outcome,
    reason,
    question: t?.question ?? null,
    branch: brief?.brief?.branch ?? null,
    compareUrl: push?.push?.compareUrl ?? null,
    previewUrl: push?.push?.previewUrl ?? null,
    checks: checkOut?.commands ? checkOut.commands.map((c) => `${c.name} ${c.ok ? "✓" : "✗"}`).join(", ") : null,
    sonar: checkOut?.sonar ?? null,
    tries: mine.filter((s) => s.step === "fix").reduce((m, s) => Math.max(m, s.attempt), 0),
  };
}

export function buildReport(input: {
  run: RunRow;
  requests: CrewRequest[];
  steps: StepRow[];
  analyst: Record<string, unknown>;
  headline: { zh: string; en: string } | null;
  costUsd: number;
  budgetStopped: boolean;
}): MorningReport {
  const { run, requests, steps } = input;
  const touched = new Set(steps.filter((s) => s.runId === run.id && s.requestId).map((s) => s.requestId));
  const details = requests.filter((r) => touched.has(r.id)).map((r) => detailOf(r, steps));
  const count = (o: Outcome) => details.filter((d) => d.outcome === o).length;
  const summary = {
    done: count("shipped"),
    needsYou: count("needs_you"),
    failed: count("failed"),
    waiting: count("waiting"),
    untouched: requests.filter((r) => r.status === "new" && !touched.has(r.id)).length + count("in_progress") + count("untouched"),
    costUsd: Number(input.costUsd.toFixed(4)),
    budgetUsd: run.budgetUsd,
    budgetStopped: input.budgetStopped,
    fixerCostUsd: Number(
      steps
        .filter((s) => s.runId === run.id && s.step === "fix")
        .reduce((sum, s) => sum + ((s.output as { fix?: { costUsd?: number } } | null)?.fix?.costUsd ?? 0), 0)
        .toFixed(4),
    ),
    failures: details.filter((d) => d.outcome === "failed").map((d) => ({ hz: d.hz, why: d.reason })),
  };
  const headline = input.headline ?? {
    zh: `夜班完成 ${summary.done} 件，${summary.needsYou + summary.failed} 件等你决定，${summary.waiting} 件在等提问人回复。`,
    en: `The crew shipped ${summary.done}, ${summary.needsYou + summary.failed} wait for you, ${summary.waiting} wait for the requester.`,
  };
  return { runId: run.id, night: run.night, generatedAt: new Date().toISOString(), headline, insight: insightBrief(requests, steps, input.analyst), summary, details };
}

const OUTCOME_LABEL: Record<Outcome, string> = {
  shipped: "✅ 已完成 / shipped",
  needs_you: "🙋 等你 / needs you",
  failed: "❌ 没做成 / failed",
  waiting: "💬 等回复 / waiting for the requester",
  in_progress: "⏳ 未完成 / not finished",
  untouched: "· 未处理 / untouched",
};

export function reportMarkdown(r: MorningReport): string {
  const L: string[] = [];
  L.push(`# Heinzel 晨报 / Morning report — ${r.night}`, "", `> ${r.headline.zh}`, `> ${r.headline.en}`, "");
  L.push("## 1. 洞察简报 / Insight brief", "", `所有需求 / All requests so far: **${r.insight.totalRequests}**`, "");
  L.push("### 主题 / Themes", "", "| 主题 / Theme | 数量 / Count | 谁提的 / Asked by | 引用 / Quotes |", "|---|---|---|---|");
  for (const t of r.insight.themes) L.push(`| ${t.theme} | ${t.count} | ${t.askedBy.join(", ")} | ${t.quotes.join("<br>").replace(/\|/g, "/")} |`);
  const list = (title: string, items: string[]) => {
    L.push("", `### ${title}`, "");
    if (items.length === 0) L.push("- （无 / none）");
    for (const i of items) L.push(`- ${i}`);
  };
  list("信号 / Signals", r.insight.signals);
  list("冲突 / Conflicts", r.insight.conflicts);
  list("产品洞察 / Product insights", r.insight.insights);
  L.push("", "### 给好大壮的建议 / Recommendations for 好大壮", "");
  if (r.insight.recommendations.length === 0) L.push("- （无 / none）");
  for (const rec of r.insight.recommendations) {
    L.push(`${rec.rank}. **${rec.title}** — ${rec.why} (effort / 工作量: ${rec.effort})`);
    for (const e of rec.evidence) L.push(`   - ${e}`);
  }
  const s = r.summary;
  L.push("", "## 2. 工作总结 / Work summary", "");
  L.push(`- 已完成 / Done: **${s.done}**`);
  L.push(`- 等你决定 / Needs you: **${s.needsYou}**`);
  L.push(`- 没做成 / Failed: **${s.failed}**${s.failures.length ? "" : ""}`);
  for (const f of s.failures) L.push(`  - ${f.hz}: ${f.why}`);
  L.push(`- 等提问人回复 / Waiting for the requester: **${s.waiting}**`);
  L.push(`- 未处理 / Not reached: **${s.untouched}**`);
  L.push(
    `- 花费 / Cost of the night: **$${s.costUsd.toFixed(4)}** of $${s.budgetUsd.toFixed(2)} (Meta API)${s.budgetStopped ? " — 预算用完，提前停止 / budget reached, model work stopped" : ""}; Claude Code: subscription (reported $${s.fixerCostUsd.toFixed(2)} equivalent)`,
  );
  L.push("", "SonarQube: 免费版没有分支分析，合并后 main 上的 Sonar 是最终关口。/ Branch analysis is not on the free plan; Sonar on main after merge is the final gate.");
  L.push("", "## 3. 每个需求 / Each request", "");
  if (r.details.length === 0) L.push("今晚没有处理需求。/ No requests were handled tonight.");
  for (const d of r.details) {
    L.push(`### ${d.hz} · ${projectName(d.projectId, "zh")} / ${projectName(d.projectId, "en")} · ${d.sender}`, "");
    L.push(`- ${OUTCOME_LABEL[d.outcome]} · kind: ${d.kind} · status: ${d.status}${d.tries ? ` · tries: ${d.tries}` : ""}`);
    if (d.reason) L.push(`- 原因 / Why: ${d.reason}`);
    if (d.question) L.push(`- 追问 / Follow-up asked: ${d.question}`);
    if (d.branch) L.push(`- 分支 / Branch: \`${d.branch}\``);
    if (d.compareUrl) L.push(`- 对比 / Compare: ${d.compareUrl}`);
    if (d.previewUrl) L.push(`- 预览 / Preview: ${d.previewUrl}`);
    if (d.checks) L.push(`- 检查 / Checks: ${d.checks}`);
    if (d.sonar) L.push(`- SonarQube: ${d.sonar}`);
    L.push("");
  }
  return L.join("\n");
}
