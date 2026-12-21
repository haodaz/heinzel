// The pink-braided elf at the reception desk: talking to her opens a normal drago-style conversation (who the Heinzel
// are, what they do, your requests' progress, a message for 好大壮). Only "我要提需求" leads to the request desk
// (/desk), and she hands over to the 需求精灵 (Requirements elf), the AI intake specialist who runs it: the AI work
// is not something the receptionist decides by herself.

import { choice, go, LEAVE, progressNode, type NpcDef, type Say, type TalkChoice } from "../talkTypes";
import { jobLine } from "../roles";
import { RELEASE_RULE } from "./crew";

const S = {
  hello: {
    zh: "{name}欢迎来到夜班工坊！我是前台精灵。想知道什么、想给好大壮留言，还是有新需求，都可以跟我说。",
    en: "{name}Welcome to the night workshop! I'm the reception elf. Ask me anything, leave Hao Dazhuang a message, or bring a new request.",
  },
  who: { zh: "你们是谁？", en: "Who are you?" },
  what: { zh: "你们能做什么？", en: "What can you do?" },
  progress: { zh: "我的需求进度", en: "How are my requests?" },
  message: { zh: "给好大壮留言", en: "Leave Hao Dazhuang a message" },
  request: { zh: "我要提需求 / I have a request", en: "I have a request / 我要提需求" },
  bye: { zh: "再见", en: "Goodbye" },
  back: { zh: "还有别的", en: "Something else" },
  handoff: {
    zh: "我请需求精灵来帮你把需求理清楚，稍等～",
    en: "I'll ask the Requirements elf to help you get your request clear. One moment~",
  },
  handoffGo: { zh: "好的，去找需求精灵", en: "OK, take me to the Requirements elf" },
  messageAsk: {
    zh: "想对好大壮说什么？写在上面的卡片里，我放到她桌上，她醒来就能看到。",
    en: "What would you like to tell Hao Dazhuang? Write it on the card above; I'll put it on her desk for when she wakes up.",
  },
  messageSent: {
    zh: "收到！留言已经放在好大壮桌上了，编号 {number}。她会在「我的需求」里回你。",
    en: "Got it! Your message is on Hao Dazhuang's desk, number {number}. She will answer you in My requests.",
  },
  whoLines: [
    {
      zh: "我们是 Heinzel，科隆老传说里的家务小精灵。从前，城里的人睡着了，我们就悄悄出来，把木匠、面包师没干完的活全做好。",
      en: "We are the Heinzel, the household elves of the old Cologne legend. Long ago, when the town fell asleep, we crept out and finished the carpenters' and bakers' work.",
    },
    {
      zh: "现在我们在这里给好大壮干活。白天你把需求交给我们，好大壮睡觉的时候我们开工，等她早上醒来，大部分活已经做完了。",
      en: "Now we work here for Hao Dazhuang, the Product Creator. You bring us your requests by day; while she sleeps we get to work, and by morning most of it is done.",
    },
  ],
  crewLines: [
    {
      zh: "我在前台迎接大家、回答关于工坊的问题、替好大壮收留言，也帮你看需求走到哪一步了。",
      en: "At reception I welcome you, answer questions about the workshop, take messages for Hao Dazhuang and show you how far your requests have got.",
    },
    {
      zh: "有新需求，我就交给需求精灵：她在需求台陪你把想法问清楚、写成工单，交给夜班。修理精灵修 bug、做小改动，每件都在单独的分支上，出预览给你看。",
      en: "New requests I hand to the Requirements elf: at the request desk she helps you get your idea clear and writes the ticket for the night crew. The fixer fixes bugs and makes small changes, each on its own branch with a preview.",
    },
    RELEASE_RULE,
    {
      zh: "检查精灵用 SonarQube 和 Tirion 把每一处改动都过一遍。分析墙的老法师把大家的反馈整理成洞察。晨报精灵把一夜的进展写成晨报。",
      en: "The checker goes over every change with SonarQube and Tirion. The old analyst at the analysis wall turns feedback into insights. The reporter writes the night's progress into the morning report.",
    },
    {
      zh: "工坊里每件家具只做一件事：项目看板看每件需求走到哪一步，分析墙看反馈主题，印刷机看晨报，档案架看往期，检查架看检查记录。前门的意见箱只收对 Heinzel 本身的意见；产品的事和给好大壮的留言，跟我说就好。",
      en: "Each thing in the workshop does one job: the project board shows how far every request has got, the analysis wall the feedback themes, the printing press the morning report, the archive shelf past issues, the check rack the check log. The feedback box by the door takes feedback on Heinzel itself; anything about the products, or a message for Hao Dazhuang, tell me.",
    },
  ],
};

/** Her six choices: 你们是谁？ · 你们能做什么？ · 我的需求进度 · 给好大壮留言 · 我要提需求 · 再见. */
export function receptionChoices(say: Say): TalkChoice[] {
  return [
    choice(say(S.who), go("who")),
    choice(say(S.what), go("what")),
    choice(say(S.progress), { kind: "mine" }),
    choice(say(S.message), { kind: "message" }),
    choice(say(S.request), go("handoff")),
    choice(say(S.bye), LEAVE),
  ];
}

export const RECEPTION: NpcDef = {
  id: "reception",
  name: { zh: "前台精灵", en: "Reception elf" },
  heading: { zh: "前台 · 登记与分诊", en: "Reception & triage" },
  color: "#f29bb8",
  portrait: "triage",
  nodes: {
    root: (ctx, say) => ({
      lines: [
        jobLine(RECEPTION.name, "reception", ctx.locale),
        say(S.hello, { name: ctx.name ? (ctx.locale === "zh" ? `${ctx.name}，` : `${ctx.name}, `) : "" }),
      ],
      choices: receptionChoices(say),
    }),
    who: (_ctx, say) => ({
      lines: S.whoLines.map((line) => say(line)),
      choices: receptionChoices(say),
    }),
    what: (_ctx, say) => ({
      lines: S.crewLines.map((line) => say(line)),
      choices: receptionChoices(say),
    }),
    // "我要提需求": a short hand-off line, then the desk page, run by the 需求精灵
    handoff: (_ctx, say) => ({
      lines: [say(S.handoff)],
      choices: [choice(say(S.handoffGo), { kind: "desk" }), choice(say(S.back), go("root"))],
    }),
    // the message card is open above the box
    message: (_ctx, say) => ({
      lines: [say(S.messageAsk)],
      choices: [choice(say(S.back), go("root"))],
    }),
    messageSent: (ctx, say) => ({
      lines: [say(S.messageSent, { number: ctx.lastNumber ?? "" })],
      choices: [choice(say(S.progress), { kind: "mine" }), choice(say(S.back), go("root")), choice(say(S.bye), LEAVE)],
    }),
    progress: progressNode,
  },
};
