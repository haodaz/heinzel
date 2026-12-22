import { describe, expect, it } from "vitest";
import { QUESTIONS, askedIn, rulesTurn, type ChatMessage, type DeskContext } from "@/lib/desk/rules";

const zh: DeskContext = { locale: "zh", source: null, attachments: [] };
const en: DeskContext = { locale: "en", source: null, attachments: [] };

/** Plays a conversation: the visitor's lines in order, the rules answering each. */
function play(lines: string[], ctx: DeskContext) {
  const messages: ChatMessage[] = [];
  let turn = rulesTurn(messages, ctx);
  for (const line of lines) {
    messages.push({ role: "user", content: line });
    turn = rulesTurn(messages, ctx);
    messages.push({ role: "assistant", content: turn.reply });
  }
  return { turn, messages };
}

function questionCount(reply: string): number {
  return (reply.match(/[？?]/g) ?? []).length;
}

describe("rulesTurn: a product preselected on its project page (/desk?project=)", () => {
  it("does not ask which product it is and drafts the ticket for the preselected one", () => {
    const ctx: DeskContext = { ...zh, project: "notice" };
    const first = play(["家校通知的已读按钮点了没反应"], ctx).turn;
    expect(askedIn(first.reply)).toBe("where");
    const { turn } = play(["家校通知的已读按钮点了没反应", "通知详情页底部", "打开通知，点「我已读」", "应该变成已读"], ctx);
    expect(turn.ticket).toBeNull();
    const done = play(["家校通知的已读按钮点了没反应", "通知详情页底部", "打开通知，点「我已读」", "应该变成已读", "家长端显示已读"], ctx).turn;
    expect(done.ticket).toMatchObject({ type: "bug", projectId: "notice" });
  });

  it("still asks without a preselected product", () => {
    expect(askedIn(play(["家校通知的已读按钮点了没反应"], zh).turn.reply)).toBe("productConfirm");
  });
});

describe("rulesTurn: one question at a time until actionable", () => {
  it("greets an empty conversation", () => {
    expect(rulesTurn([], zh)).toMatchObject({ intent: "chat", ticket: null });
  });

  it("walks a bug through product, where, steps, expected and done, then drafts the ticket", () => {
    const steps = ["家校通知的已读按钮点了没反应", "对", "通知详情页底部", "打开通知，点「我已读」", "应该变成已读", "家长端显示已读"];
    const asked: string[] = [];
    const messages: ChatMessage[] = [];
    for (const line of steps) {
      messages.push({ role: "user", content: line });
      const turn = rulesTurn(messages, zh);
      messages.push({ role: "assistant", content: turn.reply });
      asked.push(turn.reply);
      if (turn.ticket === null) expect(questionCount(turn.reply)).toBeLessThanOrEqual(1);
    }
    // the old name still points at the renamed product
    expect(asked[0]).toContain("家校信使");
    expect(askedIn(asked[0])).toBe("productConfirm");
    expect(askedIn(asked[1])).toBe("where");
    expect(askedIn(asked[2])).toBe("steps");
    expect(askedIn(asked[3])).toBe("expected");
    expect(askedIn(asked[4])).toBe("doneCheck");
    const ticket = rulesTurn(messages.slice(0, -1), zh).ticket;
    expect(ticket).toMatchObject({ type: "bug", projectId: "notice", done: "家长端显示已读" });
    expect(ticket?.details).toEqual(["位置: 通知详情页底部", "步骤: 打开通知，点「我已读」", "应该是: 应该变成已读"]);
  });

  it("asks which product when it cannot tell, and skips 'where' when the page is known", () => {
    const first = play(["The export button crashes"], en).turn;
    expect(askedIn(first.reply)).toBe("product");
    const withPage = play(["The export button crashes", "Dashboard"], { ...en, source: "https://demo.aiyeban.com/scores" }).turn;
    expect(askedIn(withPage.reply)).toBe("steps");
  });

  it("asks taste requests for a reference and why", () => {
    const { turn } = play(["看板的配色太暗了", "对", "像 Notion 那样", "看久了眼睛累"], zh);
    expect(turn.ticket).toMatchObject({ type: "taste", projectId: "edu-dashboard" });
  });

  it("asks data questions which data and what counts as an answer", () => {
    const { messages, turn } = play(["各学校的平均分对比", "对", "去年两个学期", "排名和差距"], zh);
    expect(askedIn(messages[3].content)).toBe("dataWhich");
    expect(askedIn(messages[5].content)).toBe("dataAnswer");
    expect(turn.ticket).toMatchObject({ type: "data", done: "排名和差距" });
  });

  it("asks once more when it is vague, then sorts it", () => {
    const first = play(["嗯"], zh).turn;
    expect(askedIn(first.reply)).toBe("vague");
  });

  it("takes a message for 好大壮 word for word, asking for it when only the wish to leave one was said", () => {
    const short = play(["给好大壮留言"], zh);
    expect(askedIn(short.turn.reply)).toBe("messageBody");
    const { turn } = play(["给好大壮留言", "下周三能一起过一下新首页吗"], zh);
    expect(turn.intent).toBe("message");
    expect(turn.ticket).toMatchObject({ type: "message", summary: "下周三能一起过一下新首页吗" });
  });

  it("answers progress questions with the progress intent and no ticket", () => {
    expect(play(["我的需求进度怎么样了"], zh).turn).toMatchObject({ intent: "progress", ticket: null });
    expect(play(["How are my requests?"], en).turn.intent).toBe("progress");
  });

  it("recognises every question in both languages, each asking exactly one thing", () => {
    for (const [id, text] of Object.entries(QUESTIONS)) {
      expect(questionCount(text.zh)).toBe(1);
      expect(questionCount(text.en)).toBe(1);
      expect(askedIn(text.zh.replaceAll(/\{\w+\}/g, "X"))).toBe(id);
      expect(askedIn(text.en.replaceAll(/\{\w+\}/g, "X"))).toBe(id);
    }
  });
});
