// The ticket the receptionist drafts at the request desk (/desk): its shape (also the JSON schema the model answers
// in), who handles it and which release rule applies, and the request text it becomes on Submit. Pure, tested.

import { z } from "zod";
import type { Locale } from "../i18n/locale";
import { PROJECT_IDS, projectById, type ProjectId } from "../projects";

export const TICKET_TYPES = ["bug", "copy", "feature", "taste", "data", "document", "question", "message"] as const;
export type TicketType = (typeof TICKET_TYPES)[number];

/**
 * What the visitor came for: a request, a message for 好大壮, a progress question, a question about 好大壮's intent ("why is
 * it like this?", "is this planned?": answered from her note, never a ticket), or small talk.
 */
export const DESK_INTENTS = ["request", "message", "progress", "intent", "chat"] as const;
export type DeskIntent = (typeof DESK_INTENTS)[number];

/** The draft as the model (or the rules) writes it. Kept plain so it converts to a strict JSON schema. */
export const ticketDraftSchema = z.object({
  title: z.string(),
  type: z.enum(TICKET_TYPES),
  projectId: z.enum(PROJECT_IDS),
  summary: z.string(),
  done: z.string(),
  details: z.array(z.string()),
  openQuestions: z.array(z.string()),
});
export type TicketDraft = z.infer<typeof ticketDraftSchema>;

/** One turn of the receptionist: what she says (at most one question), the intent, and a draft once actionable. */
export const deskTurnSchema = z.object({
  reply: z.string(),
  intent: z.enum(DESK_INTENTS),
  ticket: ticketDraftSchema.nullable(),
});
export type DeskTurn = z.infer<typeof deskTurnSchema>;

/** Who handles a ticket: an elf of the night crew, or 好大壮 herself (messages). */
export type Handler = "fixer" | "analyst" | "reporter" | "creator";
/** direct: a small checked fix goes live by itself; owner: waits for 好大壮; answer: answered in the morning report. */
export type ReleaseRule = "direct" | "owner" | "answer";

/**
 * Mirrors crew/release-policy.json (tests keep them in step): products whose small fixes the crew releases itself,
 * and the kinds that count as small fixes.
 */
export const AUTO_RELEASE_PROJECTS: readonly ProjectId[] = ["edu-dashboard", "notice", "afterschool"];
export const AUTO_RELEASE_TYPES: readonly TicketType[] = ["bug", "copy"];

const HANDLERS: Record<TicketType, Handler> = {
  bug: "fixer",
  copy: "fixer",
  feature: "fixer",
  taste: "fixer",
  data: "analyst",
  document: "reporter",
  question: "reporter",
  message: "creator",
};

export function routeTicket(type: TicketType, projectId: ProjectId): { handler: Handler; release: ReleaseRule } {
  const handler = HANDLERS[type];
  if (handler === "analyst" || handler === "reporter") return { handler, release: "answer" };
  const direct = AUTO_RELEASE_TYPES.includes(type) && AUTO_RELEASE_PROJECTS.includes(projectId);
  return { handler, release: direct ? "direct" : "owner" };
}

export interface Ticket extends TicketDraft {
  /** File names attached in the conversation since the last ticket. */
  attachments: string[];
  handler: Handler;
  release: ReleaseRule;
}

const LIMITS = { title: 80, summary: 1500, done: 600, item: 400, items: 8 } as const;

function clip(text: string, max: number): string {
  const chars = Array.from(text.replaceAll("\u0000", "").trim());
  return chars.length > max ? `${chars.slice(0, max - 1).join("")}…` : chars.join("");
}

function clipList(items: readonly string[]): string[] {
  return items.map((item) => clip(item, LIMITS.item)).filter(Boolean).slice(0, LIMITS.items);
}

/** A draft trimmed to sane lengths, with its routing and the attachments; a message always goes to the workshop. */
export function finishTicket(draft: TicketDraft, attachments: readonly string[]): Ticket {
  const type = draft.type;
  const projectId: ProjectId = type === "message" && draft.projectId !== "other" ? "heinzel" : draft.projectId;
  const summary = clip(draft.summary, LIMITS.summary);
  return {
    title: clip(draft.title, LIMITS.title) || clip(summary, 40) || "—",
    type,
    projectId,
    summary,
    done: clip(draft.done, LIMITS.done),
    details: clipList(draft.details),
    openQuestions: clipList(draft.openQuestions),
    attachments: attachments.slice(0, 5),
    ...routeTicket(type, projectId),
  };
}

export const TYPE_LABELS: Record<TicketType, { zh: string; en: string }> = {
  bug: { zh: "故障", en: "Bug" },
  copy: { zh: "文案", en: "Copy" },
  feature: { zh: "新功能", en: "Feature" },
  taste: { zh: "界面与审美", en: "Look & feel" },
  data: { zh: "数据问题", en: "Data question" },
  document: { zh: "文档", en: "Document" },
  question: { zh: "提问", en: "Question" },
  message: { zh: "给好大壮的留言", en: "Message for Hao Dazhuang" },
};

export const HANDLER_LABELS: Record<Handler, { zh: string; en: string }> = {
  fixer: { zh: "修理精灵", en: "the fixer elf" },
  analyst: { zh: "分析老法师", en: "the old analyst" },
  reporter: { zh: "晨报精灵", en: "the reporter elf" },
  creator: { zh: "好大壮", en: "Hao Dazhuang" },
};

export const RELEASE_LABELS: Record<ReleaseRule, { zh: string; en: string }> = {
  direct: { zh: "小修过了全部检查就直接上线", en: "A small fix that passes every check goes live directly" },
  owner: { zh: "新功能、界面审美和大改动，等好大壮点头再上线", en: "Features, look-and-feel and big changes wait for Hao Dazhuang's yes" },
  answer: { zh: "答案写进明早的晨报，也会回到这张单子下面", en: "The answer goes into the morning report and under this ticket" },
};

const HEADINGS = {
  done: { zh: "完成标准", en: "Done when" },
  details: { zh: "细节", en: "Details" },
  open: { zh: "待确认", en: "Open questions" },
  files: { zh: "附件", en: "Attachments" },
  meta: { zh: "类型 {type} · 交给 {handler} · {release}", en: "Type {type} · goes to {handler} · {release}" },
} as const;

/** The request text a ticket becomes (what the night crew reads). */
export function ticketText(ticket: Ticket, locale: Locale): string {
  const list = (items: readonly string[]) => items.map((item) => `- ${item}`).join("\n");
  const parts = [ticket.title, ticket.summary];
  if (ticket.done) parts.push(`${HEADINGS.done[locale]}: ${ticket.done}`);
  if (ticket.details.length > 0) parts.push(`${HEADINGS.details[locale]}:\n${list(ticket.details)}`);
  if (ticket.openQuestions.length > 0) parts.push(`${HEADINGS.open[locale]}:\n${list(ticket.openQuestions)}`);
  if (ticket.attachments.length > 0) parts.push(`${HEADINGS.files[locale]}: ${ticket.attachments.join(", ")}`);
  parts.push(
    HEADINGS.meta[locale]
      .replace("{type}", TYPE_LABELS[ticket.type][locale])
      .replace("{handler}", HANDLER_LABELS[ticket.handler][locale])
      .replace("{release}", RELEASE_LABELS[ticket.release][locale]),
  );
  return parts.filter(Boolean).join("\n\n");
}

/** The product's short name for the card's tag. */
export function ticketProductName(ticket: Pick<Ticket, "projectId">, locale: Locale): string {
  return projectById(ticket.projectId).short[locale];
}
