// The 需求精灵 (Requirements elf) without a model: the last link of the chain (Claude → Qwen → these rules). She works like an
// intake person with a checklist: what kind of request it is, which product (confirmed), then ONE question at a time
// from the kind's checklist until it is actionable, then a ticket draft. Pure: the whole state is read back from the
// conversation (which of her questions were already asked, and what came after each). Tested.

import type { Locale } from "../i18n/locale";
import { fill } from "../office/bubbles";
import { INTENT_QUESTION, intentReply, type OwnerIntent } from "../ownerIntent";
import { guessProject } from "../projectGuess";
import { PRODUCTS, projectById, type ProjectId } from "../projects";
import { classifyRequest } from "../world/triage";
import type { DeskTurn, TicketDraft, TicketType } from "./ticket";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface DeskContext {
  locale: Locale;
  /** The product page the visitor came from (?from=, already checked), or null. */
  source: string | null;
  /** File names attached in this conversation. */
  attachments: readonly string[];
  /** The product chosen on its project page (/desk?project=<id>), or null: then she does not ask which one. */
  project?: ProjectId | null;
  /** 好大壮's product intent (content/owner-intent.md), or null when the note is missing. */
  ownerIntent?: OwnerIntent | null;
}

type Text = { zh: string; en: string };

/** Every question she can ask, by id. Placeholders are filled; matching uses the text before the first one. */
export const QUESTIONS = {
  product: { zh: "这是关于哪个产品的：{list}，还是别的？", en: "Which product is it about: {list}, or something else?" },
  productConfirm: { zh: "听起来是「{name}」的事，对吗？", en: "Sounds like it's about {name}, right?" },
  where: { zh: "是在哪个页面、哪个位置出的问题？", en: "Which page, and where on it, does it happen?" },
  steps: { zh: "你是怎么操作的，按了哪几步才出现？", en: "What did you do, step by step, before it happened?" },
  expected: { zh: "本来应该是什么样子？", en: "What should have happened instead?" },
  doneCheck: { zh: "修好以后，我们怎么确认它真的好了？", en: "Once fixed, how will we know it really works?" },
  featureWhat: { zh: "想让它具体做什么，谁会用到？", en: "What exactly should it do, and who will use it?" },
  featureDone: { zh: "做好以后是什么样子，怎么算完成？", en: "What does it look like when it's done; how do we know it's finished?" },
  reference: { zh: "有喜欢的参考吗？截图或链接都行。", en: "Is there an example you like? A screenshot or a link is fine." },
  why: { zh: "为什么想这样改，想解决什么感受？", en: "Why would you change it; what feeling should it fix?" },
  dataWhich: { zh: "要看哪些数据，哪个学校、哪段时间？", en: "Which data should we look at: which school, which period?" },
  dataAnswer: { zh: "什么样的结果，算是回答了你的问题？", en: "What result would count as answering your question?" },
  docTask: { zh: "这份文件要我们拿它做什么？", en: "What should we do with this file?" },
  docReader: { zh: "做出来给谁看，一定要包含哪些内容？", en: "Who will read the result, and what must it cover?" },
  questionWhat: { zh: "你最想知道的是什么？", en: "What do you most want to know?" },
  questionUse: { zh: "答案会用在哪里？", en: "Where will you use the answer?" },
  messageBody: { zh: "想跟好大壮说什么？我原话转给她。", en: "What would you like to tell Hao Dazhuang? I'll pass it on word for word." },
  vague: { zh: "能多说一点吗：是哪里的事、想要什么结果？", en: "Could you tell me a bit more: where is it, and what result would you like?" },
} as const satisfies Record<string, Text>;
export type QuestionId = keyof typeof QUESTIONS;

const LINES = {
  greet: {
    zh: "你好！我是需求精灵。把你的想法告诉我，我帮你写成清楚的工单；也可以给好大壮留言，或者问问你的需求进度。",
    en: "Hi! I'm the Requirements elf. Tell me your idea and I'll turn it into a clear ticket; you can also leave Hao Dazhuang a message or ask how your requests are doing.",
  },
  progress: { zh: "我把你的需求进度放在右边了。", en: "Here is how your requests are doing: I've opened them on the right." },
  draft: {
    zh: "我整理成了一张需求单，你看看对不对？没问题就点「确认提交」，要改就点「修改」。",
    en: "I've put it on a ticket. Does it look right? Press Submit if so, or Edit to change it.",
  },
  messageDraft: {
    zh: "我把留言写成了一张单子，确认后就放到好大壮桌上。",
    en: "I've written your message on a ticket; once you confirm, it goes on Hao Dazhuang's desk.",
  },
  ack: { zh: "好的。", en: "Got it." },
} as const;

/** Answers to each question's labels in the draft's details. */
const DETAIL_LABELS: Partial<Record<QuestionId, Text>> = {
  where: { zh: "位置", en: "Where" },
  steps: { zh: "步骤", en: "Steps" },
  expected: { zh: "应该是", en: "Expected" },
  featureWhat: { zh: "要做的事", en: "What it should do" },
  reference: { zh: "参考", en: "Reference" },
  why: { zh: "原因", en: "Why" },
  dataWhich: { zh: "数据", en: "Data" },
  docTask: { zh: "要做的事", en: "Task" },
  docReader: { zh: "读者与内容", en: "Reader and contents" },
  questionWhat: { zh: "问题", en: "Question" },
  questionUse: { zh: "用途", en: "Use" },
};
const DONE_FROM: readonly QuestionId[] = ["doneCheck", "featureDone", "dataAnswer", "docReader", "questionUse"];
const DEFAULT_DONE: Record<TicketType, Text> = {
  bug: { zh: "按原来的步骤操作，问题不再出现", en: "Following the same steps, the problem no longer happens" },
  copy: { zh: "文字改好并上线", en: "The text is corrected and live" },
  feature: { zh: "功能可以用，符合上面的描述", en: "The feature works as described above" },
  taste: { zh: "好大壮看过并点头", en: "Hao Dazhuang has seen it and agrees" },
  data: { zh: "给出回答问题所需的数字和说明", en: "The numbers and explanation that answer the question" },
  document: { zh: "文档写好，可以直接用", en: "The document is written and ready to use" },
  question: { zh: "问题得到清楚的回答", en: "The question has a clear answer" },
  message: { zh: "好大壮读到留言", en: "Hao Dazhuang has read the message" },
};

const CHECKLIST: Record<TicketType, readonly QuestionId[]> = {
  bug: ["where", "steps", "expected", "doneCheck"],
  copy: ["where", "expected"],
  feature: ["featureWhat", "featureDone"],
  taste: ["reference", "why"],
  data: ["dataWhich", "dataAnswer"],
  document: ["docTask", "docReader"],
  question: ["questionWhat", "questionUse"],
  message: [],
};

const PROGRESS = /(进度|进展|怎么样了|到哪(一步|了)|状态|处理了吗|做好了吗|\bstatus\b|\bprogress\b|how (is|are) my|my requests?)/i;
const MESSAGE = /(留言|转告|告诉好大壮|给好大壮|跟好大壮说|message (for|to)|tell (hao|the owner|her))/i;
const FEATURE = /(加一个|新增|增加|希望能|想要|能不能(加|支持|做)|可以加|新功能|feature|add (a|an)\b|would like|it would be nice|could you (add|make))/i;
const COPY = /(错别字|文案|措辞|翻译|写错|typo|wording|translation|misspel)/i;
const YES = /^\s*(对|是|嗯|没错|好|对的|是的|yes|yep|yeah|right|correct|sure|ok)/i;
const NOT_SURE = /(不确定|不知道|别的|其他|not sure|don'?t know|something else|other)/i;

function textBefore(template: string): string {
  const at = template.indexOf("{");
  return (at < 0 ? template : template.slice(0, at)).trim();
}

/** Which of her questions an earlier reply asked (the last one in it), or null. */
export function askedIn(reply: string): QuestionId | null {
  let found: { id: QuestionId; at: number } | null = null;
  for (const id of Object.keys(QUESTIONS) as QuestionId[]) {
    for (const template of [QUESTIONS[id].zh, QUESTIONS[id].en]) {
      const prefix = textBefore(template);
      if (prefix.length < 4) continue;
      const at = reply.lastIndexOf(prefix);
      if (at >= 0 && (found === null || at > found.at)) found = { id, at };
    }
  }
  return found?.id ?? null;
}

/** Her questions so far, each with the visitor's answer after it (null while unanswered). */
export function askedQuestions(messages: readonly ChatMessage[]): Map<QuestionId, string | null> {
  const asked = new Map<QuestionId, string | null>();
  messages.forEach((message, index) => {
    if (message.role !== "assistant") return;
    const id = askedIn(message.content);
    if (id === null) return;
    const next = messages[index + 1];
    asked.set(id, next?.role === "user" ? next.content.trim() : null);
  });
  return asked;
}

function excerpt(text: string, max: number): string {
  const line = text.split("\n").find((part) => part.trim() && !/^(页面|Page)\s*[:：]/.test(part.trim())) ?? text;
  const chars = Array.from(line.trim());
  return chars.length > max ? `${chars.slice(0, max - 1).join("")}…` : chars.join("");
}

function kindOf(text: string, attachments: readonly string[], message: boolean): TicketType | "vague" {
  if (message) return "message";
  if (COPY.test(text)) return "copy";
  const kind = classifyRequest(text);
  if (kind === "vague" || kind === "question") {
    if (FEATURE.test(text)) return "feature";
    if (kind === "vague" && attachments.some((name) => /\.(pdf|docx|md|xlsx|csv)$/i.test(name))) return "document";
  }
  return kind;
}

function productFromAnswer(answer: string): ProjectId | null {
  const guess = guessProject(answer);
  if (guess.project) return guess.project;
  const lower = answer.toLowerCase();
  const named = PRODUCTS.find((p) => [p.short.zh, p.short.en, p.name.zh, p.name.en].some((n) => lower.includes(n.toLowerCase())));
  return named?.id ?? null;
}

type ProductStep = { ask: QuestionId; values: Record<string, string> } | { project: ProjectId };

function productStep(all: string, ctx: DeskContext, asked: Map<QuestionId, string | null>): ProductStep {
  const guess = guessProject(all, ctx.source);
  const confirm = asked.get("productConfirm");
  if (typeof confirm === "string") {
    if (YES.test(confirm) && guess.project) return { project: guess.project };
    return { project: productFromAnswer(confirm) ?? "other" };
  }
  const pick = asked.get("product");
  if (typeof pick === "string") {
    return { project: productFromAnswer(pick) ?? "other" };
  }
  if (ctx.project) return { project: ctx.project };
  if (guess.confident && guess.project) {
    return { ask: "productConfirm", values: { name: projectById(guess.project).name[ctx.locale] } };
  }
  const list = PRODUCTS.map((p) => p.short[ctx.locale]).join(ctx.locale === "zh" ? "、" : ", ");
  return { ask: "product", values: { list } };
}

function question(id: QuestionId, locale: Locale, values: Record<string, string> = {}, lead = true): string {
  const asked = fill(QUESTIONS[id][locale], values);
  return lead ? `${LINES.ack[locale]}${locale === "zh" ? "" : " "}${asked}` : asked;
}

/** The receptionist's next turn, from the conversation so far. */
export function rulesTurn(messages: readonly ChatMessage[], ctx: DeskContext): DeskTurn {
  const { locale } = ctx;
  const userTexts = messages.filter((m) => m.role === "user").map((m) => m.content.trim()).filter(Boolean);
  if (userTexts.length === 0) return { reply: LINES.greet[locale], intent: "chat", ticket: null };

  const asked = askedQuestions(messages);
  const first = userTexts[0];
  const all = userTexts.join("\n");
  if (asked.size === 0 && userTexts.length === 1 && PROGRESS.test(first) && !MESSAGE.test(first)) {
    return { reply: LINES.progress[locale], intent: "progress", ticket: null };
  }
  // "why is it like this?" / "is it planned?": answered from 好大壮's note, no ticket
  const latest = userTexts.at(-1) ?? first;
  if (ctx.ownerIntent && asked.size === 0 && INTENT_QUESTION.test(latest) && !MESSAGE.test(latest)) {
    const project = ctx.project ?? guessProject(all, ctx.source).project;
    return { reply: intentReply(ctx.ownerIntent, latest, project, locale), intent: "intent", ticket: null };
  }

  const message = MESSAGE.test(first);
  // a request too vague to sort: ask once, then sort it with the answer included
  let kind = kindOf(all, ctx.attachments, message);
  if (kind === "vague") {
    if (typeof asked.get("vague") !== "string") return { reply: question("vague", locale, {}, false), intent: "request", ticket: null };
    // still unclear after one more line: treat it as a wish for something new, or a question
    kind = FEATURE.test(all) ? "feature" : "question";
  }

  if (kind === "message") {
    const stripped = first.replace(MESSAGE, "").replace(/[，,。.!！:：\s]/g, "");
    if (Array.from(stripped).length < 6 && !asked.has("messageBody")) {
      return { reply: question("messageBody", locale, {}, false), intent: "message", ticket: null };
    }
    const body = asked.get("messageBody") ?? first;
    const project: ProjectId = guessProject(all, ctx.source).project === "heinzel" ? "heinzel" : "other";
    const draft: TicketDraft = {
      title: excerpt(body, 40),
      type: "message",
      projectId: project,
      summary: userTexts.slice(asked.has("messageBody") ? 1 : 0).join("\n"),
      done: DEFAULT_DONE.message[locale],
      details: [],
      openQuestions: [],
    };
    return { reply: LINES.messageDraft[locale], intent: "message", ticket: draft };
  }

  const product = productStep(all, ctx, asked);
  if ("ask" in product) return { reply: question(product.ask, locale, product.values, asked.size > 0), intent: "request", ticket: null };

  // skip "where" when the page is already known
  const known = ctx.source !== null || /https?:\/\//.test(all);
  const checklist = CHECKLIST[kind].filter((id) => !(id === "where" && known));
  const next = checklist.find((id) => !asked.has(id));
  if (next) return { reply: question(next, locale), intent: "request", ticket: null };
  const waiting = checklist.find((id) => asked.get(id) === null);
  if (waiting) return { reply: question(waiting, locale, {}, false), intent: "request", ticket: null };

  return { reply: LINES.draft[locale], intent: "request", ticket: draftFrom(kind, product.project, messages, asked, ctx) };
}

function draftFrom(
  kind: TicketType,
  project: ProjectId,
  messages: readonly ChatMessage[],
  asked: Map<QuestionId, string | null>,
  ctx: DeskContext,
): TicketDraft {
  const { locale } = ctx;
  const userTexts = messages.filter((m) => m.role === "user").map((m) => m.content.trim());
  const first = userTexts[0];
  const answers = new Set([...asked.values()].filter((a): a is string => typeof a === "string"));
  const details: string[] = [];
  if (ctx.source) details.push(`${locale === "zh" ? "页面" : "Page"}: ${ctx.source}`);
  for (const [id, answer] of asked) {
    const label = DETAIL_LABELS[id];
    if (label && answer && !DONE_FROM.includes(id)) details.push(`${label[locale]}: ${answer}`);
  }
  // anything said beyond the first message and the answers (an addition after the draft)
  for (const extra of userTexts.slice(1)) {
    if (!answers.has(extra)) details.push(`${locale === "zh" ? "补充" : "Added"}: ${extra}`);
  }
  const doneId = DONE_FROM.find((id) => typeof asked.get(id) === "string" && CHECKLIST[kind].includes(id));
  const done = doneId ? (asked.get(doneId) as string) : DEFAULT_DONE[kind][locale];
  const open = [...asked].filter(([, answer]) => answer !== null && NOT_SURE.test(answer)).map(([id]) => fill(QUESTIONS[id][locale], {}));
  return {
    title: excerpt(first, 40),
    type: kind,
    projectId: project,
    summary: first,
    done,
    details,
    openQuestions: open,
  };
}
