// The analyst's data (themes over ALL requests) and the morning report (JSON + bilingual markdown).

import { hz } from "./log.ts";
import { projectName } from "./projects.ts";
import type { CrewRequest, ForYou, ModelUse, ReleaseInfo, ReportRow, RunRow, StepRow, TriageResult } from "./types.ts";

export interface Theme {
  /** The underlying need (analyst), or "product · kind" when the rules grouped it. */
  theme: string;
  projectId: string;
  kind: string;
  count: number;
  askedBy: string[];
  requests: string[];
  /** Verbatim from the requests (the crew takes them from the texts, never from the model). */
  quotes: string[];
  /** The analyst's one-line reading of the need, when there is one. */
  summary?: string;
}

export interface Recommendation {
  rank: number;
  title: string;
  why: string;
  evidence: string[];
  effort: string;
  risk?: string;
}

export interface InsightBrief {
  totalRequests: number;
  /** Who grouped the themes: the analyst by underlying need, or the rules by product and kind. */
  grouping?: "needs" | "rules";
  themes: Theme[];
  /** Requests since the previous morning report (all of them on the first night), and what the analyst says changed. */
  newSinceLastNight?: { since: string | null; requests: string[]; notes: string[] };
  signals: string[];
  conflicts: string[];
  insights: string[];
  recommendations: Recommendation[];
}

export type Outcome = "released" | "awaiting_approval" | "reverted" | "needs_you" | "failed" | "waiting" | "in_progress" | "untouched";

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
  /** The release decision (auto / approve, why) and what became of it; null before a passing check. */
  release: ReleaseInfo | null;
}

export interface MorningReport {
  runId: string;
  night: string;
  generatedAt: string;
  headline: { zh: string; en: string };
  insight: InsightBrief;
  summary: {
    /** Released live by the crew (auto tier). */
    done: number;
    /** Passed every check, waiting for 好大壮's approval on its branch. */
    awaitingApproval: number;
    /** Released, then reverted because SonarQube's gate on main failed. */
    reverted: number;
    needsYou: number;
    failed: number;
    waiting: number;
    untouched: number;
    /** Everything the night's model calls cost (Meta, Claude and Qwen), inside the budget. */
    costUsd: number;
    /** The Claude API part of costUsd (every call a Claude hop answered or tried, all agents). */
    claudeCostUsd?: number;
    /** The Qwen (DashScope) part of costUsd: every call a Qwen hop answered or tried. */
    qwenCostUsd?: number;
    /** The prices behind the cost are the built-in assumptions (not set from the consoles). */
    pricesAssumed?: boolean;
    budgetUsd: number;
    budgetStopped: boolean;
    fixerCostUsd: number;
    failures: { hz: string; why: string }[];
    /** Which model wrote the insight brief and the report top, and any fallback. */
    models?: { analyst: ModelUse; reporter: ModelUse };
    /** What 好大壮 should do this morning (the reporter). */
    forYou?: ForYou[];
  };
  details: RequestDetail[];
}

const quote = (text: string, max = 90) => {
  const clean = text.replace(/—— 产品 \/ Product: .*$/m, "").replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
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

/**
 * What the analyst reads: every request so far (with what the crew did), the rule themes, and the previous morning
 * report's brief, so it can say what is new. `since` is when that report was written (null on the first night).
 */
export function analystData(requests: CrewRequest[], steps: StepRow[], previous: ReportRow | null = null) {
  const since = previous?.createdAt ?? null;
  const prev = (previous?.insight ?? null) as Partial<InsightBrief> | null;
  return {
    since,
    themes: buildThemes(requests, steps),
    previousBrief: prev
      ? {
          writtenAt: since,
          needs: (prev.themes ?? []).map((t) => ({ need: t.theme, count: t.count, requests: t.requests })),
          recommendations: (prev.recommendations ?? []).map((r) => r.title),
        }
      : null,
    requests: requests.map((r) => {
      const t = triageOf(steps, r.id);
      const d = t ? detailOf(r, steps) : null;
      return {
        hz: hz(r.requestNumber),
        sender: r.sender,
        createdAt: r.createdAt,
        new: since === null || r.createdAt > since,
        kind: t?.kind ?? null,
        projectId: t?.projectId ?? r.projectId,
        status: r.status,
        crew: d ? `${d.outcome}${d.reason ? `: ${d.reason.slice(0, 160)}` : ""}` : null,
        text: quote(r.text, 400),
      };
    }),
  };
}

const strs = (v: unknown, max = 8, len = 600) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.trim()).slice(0, max).map((x) => x.slice(0, len)) : []) as string[];

const mostCommon = (values: string[], fallback: string) => {
  const n = new Map<string, number>();
  for (const v of values) n.set(v, (n.get(v) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? fallback;
};

/**
 * Themes from the analyst's needs, checked against the data: only real request numbers count (each once), counts,
 * senders and quotes come from the requests themselves. Requests the analyst left out keep their rule theme.
 * Null when the analyst gave no usable needs.
 */
export function themesFromNeeds(needs: unknown, requests: CrewRequest[], steps: StepRow[]): Theme[] | null {
  if (!Array.isArray(needs)) return null;
  const byHz = new Map(requests.map((r) => [hz(r.requestNumber), r]));
  const seen = new Set<string>();
  const themes: Theme[] = [];
  for (const n of needs as Record<string, unknown>[]) {
    const title = typeof n?.need === "string" ? n.need.trim() : "";
    const members = strs(n?.requests, 500, 20).filter((h) => byHz.has(h) && !seen.has(h));
    if (!title || members.length === 0) continue;
    for (const h of members) seen.add(h);
    const rs = members.map((h) => byHz.get(h) as CrewRequest);
    const triages = rs.map((r) => triageOf(steps, r.id));
    themes.push({
      theme: title.slice(0, 160),
      projectId: mostCommon(rs.map((r, i) => triages[i]?.projectId ?? r.projectId ?? "other"), "other"),
      kind: mostCommon(triages.map((t) => t?.kind ?? "untriaged"), "untriaged"),
      count: rs.length,
      askedBy: [...new Set(rs.map((r) => r.sender))],
      requests: members,
      quotes: rs.slice(0, 3).map((r) => `${hz(r.requestNumber)} ${r.sender}: "${quote(r.text)}"`),
      ...(typeof n.summary === "string" && n.summary.trim() ? { summary: n.summary.slice(0, 400) } : {}),
    });
  }
  if (themes.length === 0) return null;
  const leftOver = requests.filter((r) => !seen.has(hz(r.requestNumber)));
  return [...themes, ...buildThemes(leftOver, steps)].sort((a, b) => b.count - a.count);
}

export function insightBrief(requests: CrewRequest[], steps: StepRow[], analyst: Record<string, unknown>, since: string | null = null): InsightBrief {
  const recs = Array.isArray(analyst.recommendations) ? (analyst.recommendations as Record<string, unknown>[]) : [];
  const needs = themesFromNeeds(analyst.needs, requests, steps);
  return {
    totalRequests: requests.length,
    grouping: needs ? "needs" : "rules",
    themes: needs ?? buildThemes(requests, steps),
    newSinceLastNight: {
      since,
      requests: requests.filter((r) => since === null || r.createdAt > since).map((r) => hz(r.requestNumber)),
      notes: strs(analyst.newSinceLastNight, 6),
    },
    signals: strs(analyst.signals),
    conflicts: strs(analyst.conflicts),
    insights: strs(analyst.insights, 5),
    recommendations: recs
      .filter((r) => r && typeof r === "object")
      .slice(0, 5)
      .map((r, i) => ({
        rank: typeof r.rank === "number" ? r.rank : i + 1,
        title: String(r.title ?? "").slice(0, 200),
        why: String(r.why ?? "").slice(0, 800),
        evidence: strs(r.evidence, 5),
        effort: ["S", "M", "L"].includes(String(r.effort)) ? String(r.effort) : "?",
        ...(typeof r.risk === "string" && r.risk.trim() ? { risk: r.risk.slice(0, 400) } : {}),
      }))
      .sort((a, b) => a.rank - b.rank),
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
  let release: ReleaseInfo | null = null;
  for (const name of ["revert", "sonar", "release", "decide"]) {
    release ??= (last(name)?.output as { info?: ReleaseInfo } | undefined)?.info ?? null;
  }
  let outcome: Outcome = "untouched";
  let reason = t?.reason ?? "";
  if (t) {
    const route = (last("triage")?.output as { route?: string } | undefined)?.route;
    if (route === "dispatch") {
      if (checkOut?.pass === true && release) {
        reason = `${release.tier === "auto" ? "auto release" : "needs approval"}: ${release.reasons.join("; ")}`;
        if (release.state === "released") outcome = "released";
        else if (release.state === "reverted") {
          outcome = "reverted";
          reason = `released, then reverted: ${release.sonar ?? "SonarQube gate failed"}`;
        } else if (release.state === "awaiting_approval") outcome = "awaiting_approval";
        else if (release.state === "release_failed") outcome = "needs_you";
        else outcome = "in_progress";
      } else if (checkOut?.pass === true) outcome = "in_progress";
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
    sonar: release?.sonar ?? checkOut?.sonar ?? null,
    tries: mine.filter((s) => s.step === "fix").reduce((m, s) => Math.max(m, s.attempt), 0),
    release,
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
  /** When the previous morning report was written (what counts as new), null on the first night. */
  since?: string | null;
  claudeCostUsd?: number;
  qwenCostUsd?: number;
  pricesAssumed?: boolean;
  models?: { analyst: ModelUse; reporter: ModelUse };
  forYou?: ForYou[];
}): MorningReport {
  const { run, requests, steps } = input;
  const touched = new Set(steps.filter((s) => s.runId === run.id && s.requestId).map((s) => s.requestId));
  const details = requests.filter((r) => touched.has(r.id)).map((r) => detailOf(r, steps));
  const count = (o: Outcome) => details.filter((d) => d.outcome === o).length;
  const summary = {
    done: count("released"),
    awaitingApproval: count("awaiting_approval"),
    reverted: count("reverted"),
    needsYou: count("needs_you"),
    failed: count("failed"),
    waiting: count("waiting"),
    untouched: requests.filter((r) => r.status === "new" && !touched.has(r.id)).length + count("in_progress") + count("untouched"),
    costUsd: Number(input.costUsd.toFixed(4)),
    claudeCostUsd: Number((input.claudeCostUsd ?? 0).toFixed(4)),
    qwenCostUsd: Number((input.qwenCostUsd ?? 0).toFixed(4)),
    pricesAssumed: input.pricesAssumed ?? false,
    budgetUsd: run.budgetUsd,
    budgetStopped: input.budgetStopped,
    fixerCostUsd: Number(
      steps
        .filter((s) => s.runId === run.id && s.step === "fix")
        .reduce((sum, s) => sum + ((s.output as { fix?: { costUsd?: number } } | null)?.fix?.costUsd ?? 0), 0)
        .toFixed(4),
    ),
    failures: details.filter((d) => d.outcome === "failed").map((d) => ({ hz: d.hz, why: d.reason })),
    models: input.models ?? { analyst: RULES_USE, reporter: RULES_USE },
    forYou: input.forYou ?? [],
  };
  const headline = input.headline ?? {
    zh: `夜班直接上线 ${summary.done} 件，${summary.awaitingApproval} 件等你批准上线，${summary.needsYou + summary.failed + summary.reverted} 件等你决定，${summary.waiting} 件在等提问人回复。`,
    en: `The crew released ${summary.done}, ${summary.awaitingApproval} wait for your approval, ${summary.needsYou + summary.failed + summary.reverted} wait for your decision, ${summary.waiting} wait for the requester.`,
  };
  return {
    runId: run.id,
    night: run.night,
    generatedAt: new Date().toISOString(),
    headline,
    insight: insightBrief(requests, steps, input.analyst, input.since ?? null),
    summary,
    details,
  };
}

export const RULES_USE: ModelUse = { model: "rules", note: null, claudeCostUsd: 0 };

/** What the reporter reads: the exact counts, each touched request in short, and the top of the insight brief. */
export function reporterData(draft: MorningReport) {
  const summary: Record<string, unknown> = { ...draft.summary };
  delete summary.forYou;
  delete summary.models;
  return {
    summary,
    details: draft.details.map((d) => ({
      hz: d.hz,
      sender: d.sender,
      product: projectName(d.projectId, "en"),
      kind: d.kind,
      outcome: d.outcome,
      why: d.reason.slice(0, 300),
      question: d.question,
      previewUrl: d.previewUrl,
      liveUrl: d.release?.liveUrl ?? null,
    })),
    insight: {
      needs: draft.insight.themes.slice(0, 6).map((t) => ({ need: t.theme, count: t.count, requests: t.requests })),
      newSinceLastNight: draft.insight.newSinceLastNight?.notes ?? [],
      conflicts: draft.insight.conflicts,
      recommendations: draft.insight.recommendations.map((r) => ({ rank: r.rank, title: r.title, effort: r.effort })),
    },
  };
}

const OUTCOME_LABEL: Record<Outcome, string> = {
  released: "🚀 已直接上线 / released live",
  awaiting_approval: "👀 等你批准上线 / waiting for your approval",
  reverted: "↩️ 上线后撤回 / released, then reverted",
  needs_you: "🙋 等你 / needs you",
  failed: "❌ 没做成 / failed",
  waiting: "💬 等回复 / waiting for the requester",
  in_progress: "⏳ 未完成 / not finished",
  untouched: "· 未处理 / untouched",
};

/** One table cell: no pipes or line breaks. */
const cell = (text: string) => text.replace(/\|/g, "/").replace(/\r?\n/g, " ");

function linksOf(d: RequestDetail): string {
  const out: string[] = [];
  if (d.release?.liveUrl && (d.outcome === "released" || d.release.state === "released")) out.push(`[线上 / live](${d.release.liveUrl})`);
  if (d.previewUrl) out.push(`[预览 / preview](${d.previewUrl})`);
  if (d.compareUrl) out.push(`[对比 / diff](${d.compareUrl})`);
  return out.length ? ` · ${out.join(" · ")}` : "";
}

export function reportMarkdown(r: MorningReport): string {
  const L: string[] = [];
  const s = r.summary;
  const ins = r.insight;
  L.push(`# Heinzel 晨报 / Morning report — ${r.night}`, "", `> ${r.headline.zh}`, ">", `> ${r.headline.en}`, "");

  // 1. The insight brief leads.
  L.push("## 1. 洞察简报 / Insight brief", "");
  const fresh = ins.newSinceLastNight;
  const freshText = fresh
    ? fresh.since
      ? ` · 上次晨报后新增 / new since the last report: **${fresh.requests.length}**${fresh.requests.length ? ` (${fresh.requests.slice(0, 12).join(", ")}${fresh.requests.length > 12 ? ", …" : ""})` : ""}`
      : " · 第一份晨报 / first morning report"
    : "";
  L.push(`所有需求 / All requests so far: **${ins.totalRequests}**${freshText}`);
  const list = (title: string, items: string[]) => {
    L.push("", `### ${title}`, "");
    if (items.length === 0) L.push("- （无 / none）");
    for (const i of items) L.push(`- ${i}`);
  };
  if (fresh) list("自上次以来 / New since last night", fresh.notes);
  const byNeed = ins.grouping === "needs";
  L.push(
    "",
    byNeed ? "### 需求 / Underlying needs" : "### 主题 / Themes",
    "",
    byNeed ? "按背后的需求归类，引用取自原文。/ Grouped by the need behind them; quotes are verbatim." : "按产品和类型归类（规则）。/ Grouped by product and kind (rules).",
    "",
    `| ${byNeed ? "需求 / Need" : "主题 / Theme"} | 数量 / Count | 谁提的 / Asked by | 引用 / Quotes |`,
    "|---|---|---|---|",
  );
  for (const t of ins.themes) {
    L.push(`| ${cell(t.theme)}${t.summary ? `<br><sub>${cell(t.summary)}</sub>` : ""} | ${t.count} | ${cell(t.askedBy.join(", "))} | ${cell(t.quotes.join("<br>"))} |`);
  }
  list("冲突 / Conflicts", ins.conflicts);
  list("产品洞察 / Product insights", ins.insights);
  L.push("", "### 给好大壮的建议 / Recommendations for 好大壮", "");
  if (ins.recommendations.length === 0) L.push("- （无 / none）");
  for (const rec of ins.recommendations) {
    L.push(`${rec.rank}. **${rec.title}** · 工作量 / effort: **${rec.effort}**`, `   ${rec.why}`);
    for (const e of rec.evidence) L.push(`   - ${e}`);
    if (rec.risk) L.push(`   - ⚠️ ${rec.risk}`);
  }
  list("信号 / Signals", ins.signals);

  // 2. The work summary: for you this morning, then what went live, what waits, what failed, cost.
  L.push("", "## 2. 工作总结 / Work summary", "");
  const forYou = s.forYou ?? [];
  if (forYou.length) {
    L.push("**今早请你 / For you this morning**", "");
    forYou.forEach((f, i) => L.push(`${i + 1}. ${f.hz ? `**${f.hz}** ` : ""}${f.zh}`, `   ${f.en}`));
    L.push("");
  }
  const group = (title: string, n: number, outcomes: Outcome[], line: (d: RequestDetail) => string) => {
    L.push(`- ${title}: **${n}**`);
    for (const d of r.details.filter((x) => outcomes.includes(x.outcome))) L.push(`  - ${line(d)}`);
  };
  const who = (d: RequestDetail) => `${d.hz} · ${projectName(d.projectId, "zh")} / ${projectName(d.projectId, "en")} · ${d.sender}`;
  group("🚀 已直接上线 / Released live", s.done, ["released"], (d) => `${who(d)}${linksOf(d)}`);
  group("👀 等好大壮批准上线 / Waiting for 好大壮's approval (preview ready)", s.awaitingApproval, ["awaiting_approval"], (d) => `${who(d)}${linksOf(d)}`);
  group("🙋 等好大壮决定 / Needs 好大壮's decision", s.needsYou, ["needs_you"], (d) => `${who(d)}: ${d.reason}${linksOf(d)}`);
  group("↩️ 上线后被 SonarQube 拦下、已撤回 / Reverted after SonarQube on main", s.reverted, ["reverted"], (d) => `${who(d)}: ${d.reason}${linksOf(d)}`);
  L.push(`- ❌ 没做成 / Failed: **${s.failed}**`);
  for (const f of s.failures) L.push(`  - ${f.hz}: ${f.why}`);
  L.push(`- 💬 等提问人回复 / Waiting for the requester: **${s.waiting}**`);
  L.push(`- ⏳ 未处理 / Not reached: **${s.untouched}**`);
  const claude = s.claudeCostUsd ?? 0;
  const qwen = s.qwenCostUsd ?? 0;
  L.push(
    `- 💰 花费 / Cost of the night: **$${s.costUsd.toFixed(4)}** of $${s.budgetUsd.toFixed(2)} (Meta $${Math.max(0, s.costUsd - claude - qwen).toFixed(4)} · Claude API $${claude.toFixed(4)} · Qwen $${qwen.toFixed(4)})` +
      `${s.pricesAssumed ? " — 按假设单价估算，请对照控制台 / at assumed prices, check the consoles" : ""}` +
      `${s.budgetStopped ? " — 预算用完，提前停止 / budget reached, model work stopped" : ""}; Claude Code: subscription (reported $${s.fixerCostUsd.toFixed(2)} equivalent)`,
  );
  if (s.models) {
    L.push(`- ✍️ 洞察简报 / Insight brief: ${s.models.analyst.model} · 晨报开头 / Report top: ${s.models.reporter.model}`);
    for (const [part, use] of [
      ["洞察简报 / insight brief", s.models.analyst],
      ["晨报开头 / report top", s.models.reporter],
    ] as const) {
      if (use.note) {
        const counted = use.claudeCostUsd > 0 ? ` (Claude 已计入预算 / Claude counted in the budget: $${use.claudeCostUsd.toFixed(4)})` : "";
        L.push(`  - ⚠️ ${part}: ${use.note}; 改用 / used ${use.model}${counted}`);
      }
    }
  }
  L.push(
    "",
    "SonarQube: 免费版没有分支分析，合并后 main 上的 Sonar 是最终关口：直接上线的改动如果没过质量门，会自动撤回。/ Branch analysis is not on the free plan; Sonar on main after merge is the final gate: an auto release whose quality gate fails is reverted.",
  );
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
    if (d.release) {
      const rel = d.release;
      L.push(`- 发布决定 / Release decision: **${rel.tier === "auto" ? "直接上线 / auto" : "等批准 / approve"}** — ${rel.reasons.join("; ")}`);
      if (rel.mergeSha) L.push(`- 合并 / Merged into main: \`${rel.mergeSha.slice(0, 10)}\`${rel.liveUrl ? ` · 线上 / Live: ${rel.liveUrl}` : ""}`);
      if (rel.revertSha) L.push(`- 撤回 / Reverted: \`${rel.revertSha.slice(0, 10)}\``);
    }
    if (d.sonar) L.push(`- SonarQube: ${d.sonar}`);
    L.push("");
  }
  return L.join("\n");
}
