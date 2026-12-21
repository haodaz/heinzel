// The fake model's answers: simple, deterministic rules in place of the LLM, so the whole night can run and be
// tested without a key. The live model gets the same data and the same JSON shapes to answer in.

import type { Kind } from "./types.ts";

const BUG = /报错|错误|出错|不对|不正确|算错|bug|broken|crash|error|wrong|fails?\b|失败|(?<!能)不能|无法|不更新|打不开|崩|坏了|空白|显示不了|没反应|不显示|doesn'?t work|not working|404|500/i;
const TASTE = /颜色|配色|好看|难看|丑|风格|字体|感觉|大气|高级|美观|喜欢|不喜欢|colou?r|font|style|look(s)? (better|nicer|ugly|old)|prettier|ugly|vibe|design feel/i;
const ITERATION = /加一个|增加|添加|新增|希望|能不能|可以.*吗|改成|改为|换成|支持|导出|排序|筛选|add\b|please add|could you add|would be nice|change .* to|rename|export|sort|filter|allow|support/i;
const ASKS = /^(怎么|如何|为什么|是不是|请问|有没有|how\b|what\b|why\b|where\b|when\b|is it\b|can i\b|do you\b)/i;
const ENDS_WITH_QUESTION_MARK = /[?？]\s*$/;
const MESSAGE = /好大壮|谢谢|辛苦|晚安|早上好|致产品|thank|thanks|good night|hi boss|to the owner|dear product creator/i;
const COPY = /翻译|译文|文案|错别字|错字|措辞|用词|拼写|typo|translation|mistranslat|wording|spelling|misspell|copy text/i;
const BIG = /重做|重构|全部|整个|新页面|新模块|大改|redesign|rewrite|whole|entire|new page|new module|overhaul/i;

/** Is this a copy or translation fix (wording, typo, translation)? */
export function isCopyFix(text: string): boolean {
  return COPY.test(text);
}

/** Rule-based classification of a request text (the fake triage; also the fallback when the live answer is unusable). */
export function classifyText(text: string): { kind: Kind; small: boolean } {
  const t = text.replace(/—— 产品 \/ Product: .*$/m, "").replace(/(页面|Page)\s*[:：]\s*https?:\/\/\S+/g, "").trim();
  const small = !BIG.test(t);
  if (COPY.test(t) && small) return { kind: "bug", small };
  if (MESSAGE.test(t) && !BUG.test(t) && !ITERATION.test(t)) return { kind: "message", small };
  if (ASKS.test(t) && !BUG.test(t)) return { kind: "question", small };
  if (t.length < 12 && !BUG.test(t)) return { kind: "vague", small };
  if (BUG.test(t)) return { kind: "bug", small };
  if (TASTE.test(t)) return { kind: "taste", small };
  if (ASKS.test(t)) return { kind: "question", small };
  if (ITERATION.test(t)) return { kind: "iteration", small };
  if (ENDS_WITH_QUESTION_MARK.test(t)) return { kind: "question", small };
  return { kind: "vague", small };
}

interface FakeAnswer {
  json: unknown;
  handoff?: { agent: string; reason: string; payload?: Record<string, unknown> };
}

type Data = Record<string, unknown>;
const obj = (v: unknown): Data => (v && typeof v === "object" ? (v as Data) : {});

function triage(data: Data): FakeAnswer {
  const request = obj(data.request);
  const text = String(request.text ?? "");
  const { kind, small } = classifyText(text);
  const projectId = String(data.suggestedProject ?? request.projectId ?? "other");
  const zh = request.language !== "en";
  let question: string | null = null;
  if (kind === "vague") {
    question = zh
      ? "能再说具体一点吗？是在哪个页面或哪一步？你希望它变成什么样？我们怎么知道它改好了？"
      : "Could you say a bit more? Where (which page or step)? What should it do instead? How will we know it is done?";
  } else if (kind === "taste") {
    question = zh
      ? "这是审美上的选择，会交给产品主创好大壮决定。有参考的例子（截图或链接）吗？"
      : "This is a matter of taste for the Product Creator (好大壮) to decide. Do you have references (screenshots or links)?";
  }
  const reason = `${kind}${kind === "iteration" ? (small ? " (small)" : " (large)") : ""}: rule match on the request text`;
  const fixable = (kind === "bug" || (kind === "iteration" && small)) && projectId !== "other";
  return {
    json: { kind, projectId, small, copy: isCopyFix(text), reason, question },
    ...(fixable ? { handoff: { agent: "dispatcher", reason, payload: { kind, projectId } } } : {}),
  };
}

function dispatcher(data: Data): FakeAnswer {
  const request = obj(data.request);
  const text = String(request.text ?? "").slice(0, 600);
  const first = (text.split(/\n/).find((line) => line.trim() && !/^(页面|Page)\s*[:：]/.test(line)) ?? "").slice(0, 70);
  return {
    json: {
      title: first || "Fix the reported problem",
      brief: `Request ${data.hz} (${data.kind}) for ${data.projectId}, from ${request.sender}:\n${text}\n\nMake one focused change that resolves it. Add or update a test that shows it is fixed.`,
      doneWhen: ["The described problem no longer happens", "A test covers the change", "lint, typecheck and tests pass"],
    },
    handoff: { agent: "fixer", reason: `brief ready for ${data.hz}` },
  };
}

function checker(data: Data): FakeAnswer {
  const commands = Array.isArray(data.commands) ? (data.commands as Data[]) : [];
  const failed = commands.filter((c) => !c.ok).map((c) => `${c.name} failed`);
  const review = obj(data.review);
  const reviewReasons = review.verdict === "fail" && Array.isArray(review.reasons) ? (review.reasons as string[]) : [];
  const reasons = [...failed, ...reviewReasons];
  const pass = reasons.length === 0;
  return {
    json: { pass, confident: true, reasons, summary: pass ? "Checks and review passed." : `Not yet: ${reasons.join("; ")}` },
    ...(pass ? {} : { handoff: { agent: "fixer", reason: reasons.join("; ").slice(0, 300) } }),
  };
}

function analyst(data: Data): FakeAnswer {
  const themes = Array.isArray(data.themes) ? (data.themes as { theme: string; count: number; askedBy: string[]; quotes: string[] }[]) : [];
  const top = themes.slice(0, 5);
  return {
    json: {
      insights: top.slice(0, 4).map((t) => `${t.theme}: ${t.count} request(s) from ${t.askedBy.length} person(s).`),
      signals: top.filter((t) => t.askedBy.length > 1).map((t) => `${t.theme} is raised by more than one person.`),
      conflicts: [],
      recommendations: top.slice(0, 3).map((t, i) => ({
        rank: i + 1,
        title: `Look at ${t.theme}`,
        why: `${t.count} request(s) point here.`,
        evidence: t.quotes.slice(0, 2),
        effort: t.count > 2 ? "M" : "S",
      })),
    },
  };
}

function reporter(data: Data): FakeAnswer {
  const s = obj(data.summary);
  return {
    json: {
      headline: {
        zh: `夜班直接上线 ${s.done ?? 0} 件，${s.awaitingApproval ?? 0} 件等你批准上线，${s.needsYou ?? 0} 件等你决定，${s.failed ?? 0} 件没做成，${s.reverted ?? 0} 件上线后被撤回。`,
        en: `The crew released ${s.done ?? 0}, ${s.awaitingApproval ?? 0} wait for your approval, ${s.needsYou ?? 0} need your decision, ${s.failed ?? 0} did not work out, ${s.reverted ?? 0} were reverted.`,
      },
    },
  };
}

export function fakeAnswer(agentId: string, data: Data): FakeAnswer {
  // "analyst-meta" and "reporter-meta" are the Meta fallbacks of the Claude agents: same answers.
  switch (agentId.replace(/-meta$/, "")) {
    case "triage":
      return triage(data);
    case "dispatcher":
      return dispatcher(data);
    case "checker":
      return checker(data);
    case "analyst":
      return analyst(data);
    case "reporter":
      return reporter(data);
    default:
      return { json: {} };
  }
}
