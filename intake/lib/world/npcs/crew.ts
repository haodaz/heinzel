// The crew at their stations (one data block per elf), the Product Creator, the brass mail slot, the closed doors
// and the little creatures. Each elf opens with its one-line job, then talks about live work; it has the follow-up
// question it asks when the receptionist sends a visitor over, and the always-available topics. Everyone here serves
// the people who bring requests: the Product Creator is just an NPC who sleeps or works and does not chat.

import { crewLine, inboxLine, sayNumbers } from "../dialogue";
import { cardLabel, textWithoutNotes } from "../../requestProject";
import { CREATURES, type CreatureId } from "../creatures";
import { jobLine } from "../roles";
import { choice, commonChoices, followUpNode, go, LEAVE, progressNode, thanksNode, type NpcDef, type Say, type TalkContext, type Text } from "../talkTypes";
import { countKinds, type RequestKind } from "../triage";

function excerpt(text: string, max = 24): string {
  const body = text.split("\n").filter((line) => !/^(页面|Page):/.test(line.trim())).join(" ").trim();
  const chars = Array.from(body);
  return chars.length > max ? `${chars.slice(0, max).join("")}…` : body;
}

const live = (ctx: TalkContext) => ({ stacks: ctx.stacks, creatorAwake: ctx.creatorAwake, locale: ctx.locale });

/** The release rule, in one friendly sentence (said by the fixer and the receptionist). */
export const RELEASE_RULE: Text = {
  zh: "小修小补过了全部检查就直接上线；新功能、界面和审美上的改动、大改动，会等好大壮点头再上。",
  en: "Small fixes that pass every check go live right away; new features, look-and-feel changes and big changes wait for Hao Dazhuang's yes.",
};

export const FIXER: NpcDef = {
  id: "fixer",
  name: { zh: "修理精灵", en: "Fixer elf" },
  heading: { zh: "工作台", en: "Workbench" },
  color: "#f2a65a",
  portrait: "fixer",
  nodes: {
    root: (ctx, say) => ({
      lines: [jobLine(FIXER.name, "fixer", ctx.locale), crewLine("fixer", live(ctx), ctx.t)],
      choices: [
        choice(say({ zh: "你在修什么？", en: "What are you fixing?" }), go("working")),
        choice(say({ zh: "你怎么修东西？", en: "How do you fix things?" }), go("how")),
        ...commonChoices(say),
      ],
    }),
    working: (ctx, say) => {
      const cards = ctx.stacks.fixer;
      return {
        lines:
          cards.length === 0
            ? [say({ zh: "台上空空的。新活儿一来，我马上动手。", en: "The bench is empty. As soon as a job comes in, I'm on it." })]
            : [
                say(
                  { zh: "台上有 {count} 件。手上这件是 {number}：「{text}」", en: "{count} on the bench. In my hands: {number}, \"{text}\"" },
                  { count: cards.length, number: cardLabel(cards[0], ctx.locale), text: excerpt(textWithoutNotes(cards[0].text)) },
                ),
              ],
        choices: commonChoices(say, true),
      };
    },
    how: (_ctx, say) => ({
      lines: [
        say({
          zh: "每件活我都在单独的分支上动手，出一个预览给你看，检查精灵再过一遍。",
          en: "I work on each job on its own branch with a preview you can look at, and the checker goes over it.",
        }),
        say(RELEASE_RULE),
      ],
      choices: commonChoices(say, true),
    }),
    followup: (ctx, say) =>
      followUpNode(
        ctx,
        say,
        { zh: "前台说 {number} 是个故障？我来看看。", en: "Reception says {number} is a bug? Let me see." },
        { zh: "在哪个页面、按了哪几步出的问题？本来应该怎样？", en: "Which page, which steps, and what should have happened instead?" },
      ),
    progress: progressNode,
    thanks: thanksNode,
  },
};

export const CHECKER: NpcDef = {
  id: "checker",
  name: { zh: "检查精灵", en: "Checker elf" },
  heading: { zh: "检查站", en: "Inspection" },
  color: "#7fd1c7",
  portrait: "checker",
  nodes: {
    root: (ctx, say) => ({
      lines: [jobLine(CHECKER.name, "checker", ctx.locale), crewLine("checker", live(ctx), ctx.t)],
      choices: [
        choice(say({ zh: "今晚查了什么？", en: "What did you check tonight?" }), go("checked")),
        choice(say({ zh: "看检查记录", en: "See the check log" }), { kind: "panel", panel: "checks" }),
        choice(say({ zh: "SonarQube 是什么？", en: "What is SonarQube?" }), go("sonar")),
        ...commonChoices(say),
      ],
    }),
    checked: (ctx, say) => {
      const done = ctx.stacks.reporter;
      return {
        lines:
          done.length === 0
            ? [say({ zh: "今晚还没有改动走到我这里。我先把放大镜擦亮。", en: "No change has reached me yet tonight. I'm polishing the magnifier." })]
            : [
                say(
                  { zh: "过了我这关的有 {count} 件：{numbers}。", en: "{count} passed my inspection: {numbers}." },
                  { count: done.length, numbers: sayNumbers(done, ctx.t) },
                ),
              ],
        choices: commonChoices(say, true),
      };
    },
    sonar: (_ctx, say) => ({
      lines: [
        say({
          zh: "SonarQube 是一位一丝不苟的代码检查员：每次改动，它都把代码从头读一遍，找出可能的 bug、安全隐患和写得别扭的地方。",
          en: "SonarQube is a very thorough code inspector: on every change it reads the code through and points out likely bugs, security risks and clumsy spots.",
        }),
        say({
          zh: "它亮红灯，我们就修好再交；它点头了，我再请 Tirion 复查一遍。",
          en: "If it shows red, we fix it first; once it nods, I ask Tirion for a second look.",
        }),
      ],
      choices: commonChoices(say, true),
    }),
    progress: progressNode,
    thanks: thanksNode,
  },
};

const KIND_NAMES: Record<RequestKind, { zh: string; en: string }> = {
  bug: { zh: "故障", en: "bugs" },
  taste: { zh: "界面和品味", en: "look and taste" },
  data: { zh: "数据问题", en: "data questions" },
  document: { zh: "文档", en: "documents" },
  question: { zh: "提问", en: "questions" },
  vague: { zh: "还说不清的", en: "not yet clear" },
};

export const ANALYST: NpcDef = {
  id: "analyst",
  name: { zh: "分析老法师", en: "Old analyst" },
  heading: { zh: "分析墙", en: "Analysis wall" },
  color: "#b9a3f0",
  portrait: "analyst",
  nodes: {
    root: (ctx, say) => ({
      lines: [jobLine(ANALYST.name, "analyst", ctx.locale), crewLine("analyst", live(ctx), ctx.t)],
      choices: [
        choice(say({ zh: "看分析墙", en: "Show me the analysis wall" }), { kind: "panel", panel: "themes" }),
        choice(say({ zh: "现在有哪些主题？", en: "What themes are there so far?" }), go("themes")),
        choice(say({ zh: "你怎么读反馈？", en: "How do you read feedback?" }), go("how")),
        ...commonChoices(say),
      ],
    }),
    themes: (ctx, say: Say) => {
      const counts = countKinds(ctx.all.map((request) => request.text));
      const parts = (Object.entries(counts) as [RequestKind, number][])
        .filter(([, n]) => n > 0)
        .sort((a, b) => b[1] - a[1])
        .map(([kind, n]) => `${say(KIND_NAMES[kind])} ${n}`);
      return {
        lines:
          parts.length === 0
            ? [say({ zh: "墙上还空着，等第一批反馈。", en: "The wall is still empty, waiting for the first feedback." })]
            : [
                say(
                  { zh: "到目前为止，墙上钉着：{list}。", en: "So far the wall holds: {list}." },
                  { list: parts.join(ctx.locale === "zh" ? "，" : ", ") },
                ),
              ],
        choices: [choice(say({ zh: "看分析墙", en: "Show me the analysis wall" }), { kind: "panel", panel: "themes" }), ...commonChoices(say, true)],
      };
    },
    how: (_ctx, say) => ({
      lines: [
        say({
          zh: "我把每条反馈钉上墙，相似的用红线连起来。一条是个声音，五条连成一串，就是一个该认真对待的主题。",
          en: "I pin every piece of feedback to the wall and tie similar ones together with red string. One is a voice; five in a row is a theme worth taking seriously.",
        }),
      ],
      choices: commonChoices(say, true),
    }),
    followup: (ctx, say) =>
      followUpNode(
        ctx,
        say,
        { zh: "前台说 {number} 是个数据问题。坐，我们细说。", en: "Reception says {number} is a data question. Sit down, let's go through it." },
        {
          zh: "要看哪些数据？什么样的结果，算是回答了你的问题？",
          en: "Which data should I look at, and what result would count as answering your question?",
        },
      ),
    progress: progressNode,
    thanks: thanksNode,
  },
};

export const REPORTER: NpcDef = {
  id: "reporter",
  name: { zh: "晨报精灵", en: "Reporter elf" },
  heading: { zh: "晨报编辑部", en: "Morning report" },
  color: "#e2b04a",
  portrait: "reporter",
  nodes: {
    root: (ctx, say) => ({
      lines: [jobLine(REPORTER.name, "reporter", ctx.locale), crewLine("reporter", live(ctx), ctx.t)],
      choices: [
        choice(say({ zh: "看晨报", en: "Read the morning report" }), { kind: "panel", panel: "report" }),
        choice(say({ zh: "晨报什么时候好？", en: "When is the report ready?" }), go("when")),
        choice(ctx.t("choiceList"), { kind: "list" }),
        ...commonChoices(say),
      ],
    }),
    report: (ctx, say) => ({
      lines: [
        say({ zh: "今晚开工后这里出第一份晨报。", en: "The first morning report comes out here after tonight's shift." }),
        say(
          { zh: "眼下的进展：完成 {done} 件，进行中 {working} 件，等好大壮决定 {waiting} 件。", en: "So far: {done} done, {working} in progress, {waiting} waiting for Hao Dazhuang's decision." },
          {
            done: ctx.stacks.reporter.length,
            working: ctx.stacks.triage.length + ctx.stacks.fixer.length + ctx.stacks.checker.length + ctx.stacks.analyst.length,
            waiting: ctx.stacks.creator.length,
          },
        ),
      ],
      choices: commonChoices(say, true),
    }),
    when: (_ctx, say) => ({
      lines: [
        say({
          zh: "每天早上，在好大壮醒来之前。晨报里写着夜里做了什么、哪些要她来定。",
          en: "Every morning, before Hao Dazhuang wakes up: what got done overnight and what she needs to decide.",
        }),
      ],
      choices: commonChoices(say, true),
    }),
    followup: (ctx, say) =>
      followUpNode(
        ctx,
        say,
        { zh: "前台让你来找我？关于 {number}，我记一下。", en: "Reception sent you? About {number}, let me take notes." },
        ctx.last?.kind === "document"
          ? { zh: "这份文档给谁看？一定要写进去的是哪些内容？", en: "Who will read it, and what must it cover?" }
          : { zh: "你最想知道的是什么？答案会用在哪里？", en: "What do you most want to know, and where will you use the answer?" },
      ),
    progress: progressNode,
    thanks: thanksNode,
  },
};

const LEAVE_HER_A_NOTE = { zh: "给她留言", en: "Leave her a message" };
const OK = { zh: "好的", en: "OK" };
const ASLEEP_LINE = {
  zh: "好大壮在睡觉。有事可以摇前台的铃给她留言，她醒来会看到。",
  en: "Hao Dazhuang is asleep. Ring the reception bell to leave her a message; she'll see it when she wakes.",
};
const BUSY_LINE = {
  zh: "好大壮正在埋头干活，有事请摇前台的铃留言。",
  en: "Hao Dazhuang is working heads-down. Please ring the reception bell to leave a message.",
};

/**
 * The Product Creator as a visitor meets her. Asleep (the default) she lies in bed and mumbles; awake she works
 * heads-down at her desk and does not chat. Either way the way to reach her is the reception bell's message card.
 */
export const CREATOR: NpcDef = {
  id: "creator",
  name: { zh: "好大壮", en: "Hao Dazhuang" },
  heading: { zh: "产品主创办公室", en: "Product Creator's office" },
  color: "#9fb8ff",
  portrait: "creator",
  nodes: {
    // her desk: awake she is busy there; asleep the desk is empty
    root: (ctx, say) => ({
      lines: ctx.creatorAwake
        ? [say(BUSY_LINE)]
        : [say({ zh: "书桌空着，台灯还温着。", en: "The desk is empty; the lamp is still warm." }), say(ASLEEP_LINE)],
      choices: [
        choice(say(ctx.creatorAwake ? { zh: "留言", en: "Leave a message" } : LEAVE_HER_A_NOTE), { kind: "panel", panel: "message" }),
        choice(say(OK), LEAVE),
      ],
    }),
    bed: (ctx, say) => ({
      heading: say({ zh: "产品主创的卧室", en: "The Product Creator's bedroom" }),
      lines: ctx.creatorAwake
        ? [say({ zh: "床铺整整齐齐。", en: "The bed is made." }), say(BUSY_LINE)]
        : [say({ zh: "（嘟囔）唔……再睡五分钟…… z z", en: "(mumbling) Mmh… five more minutes… z z" }), say(ASLEEP_LINE)],
      choices: [choice(say(LEAVE_HER_A_NOTE), { kind: "panel", panel: "message" }), choice(say(OK), LEAVE)],
    }),
    progress: progressNode,
    thanks: thanksNode,
  },
};

export const MAILSLOT: NpcDef = {
  id: "mailslot",
  name: { zh: "铜信槽", en: "Brass mail slot" },
  heading: { zh: "前门", en: "Front door" },
  color: "#d9a43a",
  portrait: null,
  nodes: {
    root: (ctx, say) => ({
      lines: [inboxLine(live(ctx), ctx.t)],
      choices: [
        choice(ctx.t("choiceSend"), { kind: "send" }),
        choice(say({ zh: "带我去前台", en: "Take me to reception" }), { kind: "guide", to: "reception", node: "root" }),
        choice(ctx.t("choiceLeave"), LEAVE),
      ],
    }),
    progress: progressNode,
    thanks: thanksNode,
  },
};

/** The two closed "即将开放" doors on the hallway: knocking gets a friendly answer from behind. */
export const DOOR: NpcDef = {
  id: "door",
  name: { zh: "关着的门", en: "Closed door" },
  heading: { zh: "走廊", en: "Hallway" },
  color: "#c9a27a",
  portrait: null,
  nodes: {
    root: (_ctx, say) => ({
      lines: [say({ zh: "（咚咚。）门锁着，里面还在装修。", en: "(Knock knock.) It's locked; they're still fitting it out." })],
      choices: [choice(say(OK), LEAVE)],
    }),
    press: (_ctx, say) => ({
      heading: say({ zh: "晨报印刷所", en: "Morning-report press" }),
      lines: [
        say({
          zh: "（咚咚。）门里传来刨木头的声音：“晨报印刷所即将开放！现在的晨报在大厅的印刷机上。”",
          en: "(Knock knock.) Planing sounds from inside: “The morning-report press opens soon! Today's report is on the printing press in the hall.”",
        }),
      ],
      choices: [choice(say(OK), LEAVE)],
    }),
    archive: (_ctx, say) => ({
      heading: say({ zh: "档案馆", en: "Archive" }),
      lines: [
        say({
          zh: "（咚咚。）没人应门，门缝里飘出旧纸的味道。档案馆即将开放；往期的东西先在大厅的档案架上找。",
          en: "(Knock knock.) No answer, only a smell of old paper. The archive opens soon; for now, past things are on the archive shelf in the hall.",
        }),
      ],
      choices: [choice(say(OK), LEAVE)],
    }),
  },
};

const CREATURE_COLOURS: Record<CreatureId, string> = {
  dragon: "#e8a050",
  fox: "#f4f1ea",
  owl: "#c89a6a",
  rabbit: "#7fd1a8",
};

function creatureNpc(id: CreatureId): NpcDef {
  const c = CREATURES.find((candidate) => candidate.id === id) ?? CREATURES[0];
  return {
    id,
    name: c.name,
    heading: c.name,
    color: CREATURE_COLOURS[id],
    portrait: null,
    nodes: {
      root: (_ctx: TalkContext, say: Say) => ({ lines: [say(c.line)], choices: [choice(say({ zh: "再见", en: "Goodbye" }), LEAVE)] }),
    },
  };
}

/** Each little creature says its one line. */
export const CREATURE_NPCS: Record<CreatureId, NpcDef> = {
  dragon: creatureNpc("dragon"),
  fox: creatureNpc("fox"),
  owl: creatureNpc("owl"),
  rabbit: creatureNpc("rabbit"),
};
