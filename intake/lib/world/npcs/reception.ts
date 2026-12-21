// The pink-braided elf at the reception desk: she checks visitors in (name and look), takes their request, gives the
// receipt, makes a first read of what kind of request it is and walks them to the crew member who asks the details.
// She also tells who the Heinzel are and what each of them does.

import { PRODUCTS, projectById, type ProjectId } from "../../projects";
import { formatRequestNumber } from "../../receipt";
import { followUpNode, go, choice, commonChoices, LEAVE, progressNode, thanksNode, type NpcDef, type Text } from "../talkTypes";
import { jobLine } from "../roles";
import { KIND_GUIDE, type RequestKind } from "../triage";
import { RELEASE_RULE } from "./crew";

const S = {
  firstVisit: {
    zh: "欢迎来到夜班工坊！你是第一次来吧？先登记一下：怎么称呼你，想以什么样子在工坊里走动？",
    en: "Welcome to the night workshop! First time here? Let me check you in: what should we call you, and how would you like to look while you walk around?",
  },
  firstVisitLogin: {
    zh: "欢迎来到夜班工坊！你是第一次来吧？先登记一下：起一个登录名（建议用邮箱，只用来登录，别人看不到），再告诉我怎么称呼你、想以什么样子在工坊里走动。",
    en: "Welcome to the night workshop! First time here? Let me check you in: pick a login (an email address works well; it is only for signing in and nobody else sees it), then tell me what we should call you and how you would like to look while you walk around.",
  },
  welcomeBack: { zh: "{name}，欢迎回来！有什么需要？", en: "Welcome back, {name}! What can we do for you?" },
  registered: { zh: "记好了，{name}！有什么需要？", en: "All set, {name}! What can we do for you?" },
  register: { zh: "登记", en: "Check in" },
  send: { zh: "登记需求", en: "Drop a request" },
  who: { zh: "你们是谁？", en: "Who are you?" },
  what: { zh: "你们能做什么？", en: "What can you do?" },
  whoLines: [
    {
      zh: "我们是 Heinzel，科隆老传说里的家务小精灵。从前，城里的人睡着了，我们就悄悄出来，把木匠、面包师没干完的活全做好。",
      en: "We are the Heinzel, the household elves of the old Cologne legend. Long ago, when the town fell asleep, we crept out and finished the carpenters' and bakers' work.",
    },
    {
      zh: "现在我们在这里给好大壮干活。白天你把需求放进来，好大壮睡觉的时候我们开工，等她早上醒来，大部分活已经做完了。",
      en: "Now we work here for Hao Dazhuang, the Product Creator. You drop your requests in by day; while she sleeps we get to work, and by morning most of it is done.",
    },
  ],
  crewLines: [
    {
      zh: "我在前台登记、分诊，看看每件事该找谁。修理精灵修 bug、做小改动，每件都在单独的分支上，出预览给你看。",
      en: "I check people in and sort each request to the right elf. The fixer fixes bugs and makes small changes, each on its own branch with a preview.",
    },
    RELEASE_RULE,
    {
      zh: "检查精灵用 SonarQube 和 Tirion 把每一处改动都过一遍。分析墙的老法师把大家的反馈整理成洞察。",
      en: "The checker goes over every change with SonarQube and Tirion. The old analyst at the analysis wall turns everyone's feedback into insights.",
    },
    {
      zh: "晨报精灵把一夜的进展写成晨报，好大壮醒来第一眼就能看到。",
      en: "And the reporter writes the night's progress into the morning report, the first thing Hao Dazhuang reads when she wakes.",
    },
    {
      zh: "工坊里的家具也各有用处：我桌边的前台铃可以给好大壮留言，前门外的信槽投递需求，后墙的看板墙看每件需求走到哪一步。",
      en: "The furniture works too: the bell on my desk leaves Hao Dazhuang a message, the mail slot outside the front door takes requests, and the board on the back wall shows how far every request has got.",
    },
    {
      zh: "印刷机印着最新的晨报，档案架上有往期晨报和做完的需求，老法师的软木板上是大家反馈的主题，检查站的记录板写着最近的检查。",
      en: "The printing press has the latest morning report, the archive shelf the past ones and the finished requests, the old analyst's cork board the themes of all the feedback, and the inspection log the latest checks.",
    },
  ],
  received: { zh: "收到！回执号 {number}，我先替你收好。", en: "Got it! Your receipt number is {number}; I'll keep it safe." },
  read: {
    bug: {
      zh: "这听起来像个故障。去工作台找修理精灵，告诉他怎么复现吧。",
      en: "That sounds like a bug. Go to the workbench and tell the fixer how to make it happen.",
    },
    taste: {
      zh: "这像是界面和品味的事，要等好大壮拍板。我把它放到她桌上，她醒来会看到。有参考的例子可以补充一下。",
      en: "That is a question of look and taste; Hao Dazhuang decides those. I'll put it on her desk for when she wakes. Add an example you like if you have one.",
    },
    data: {
      zh: "这像是个数据问题，去分析墙找老法师聊聊细节吧。",
      en: "That looks like a data question. Go and talk the details over with the old analyst at the analysis wall.",
    },
    document: {
      zh: "这像是要写一份文档，晨报编辑部的晨报精灵最会写。去找他吧。",
      en: "That sounds like a document to write; the reporter in the morning-report corner writes best. Go and see him.",
    },
    question: {
      zh: "这是个问题，晨报精灵会在晨报里回答。去跟他说说你最想知道什么吧。",
      en: "That is a question; the reporter will answer it in the morning report. Tell him what you most want to know.",
    },
    vague: {
      zh: "我还不太确定要做什么。能再补充一点吗？",
      en: "I'm not quite sure what to do yet. Could you tell me a little more?",
    },
  } satisfies Record<RequestKind, Text>,
  takeMe: { zh: "带我去", en: "Take me there" },
  whichProduct: { zh: "是哪个产品的？", en: "Which product is it about?" },
  whichOf: { zh: "里面提到了{names}。是哪个产品的？", en: "You mention {names}. Which product is it about?" },
  soundsLike: { zh: "听起来是{name}的问题，对吗？", en: "Sounds like it's about {name}, right?" },
  yes: { zh: "对，是{name}", en: "Yes, {name}" },
  no: { zh: "不，是{name}", en: "No, {name}" },
  notSure: { zh: "不确定", en: "Not sure" },
  addMore: { zh: "补充一下", en: "Add more" },
  receipt: { zh: "查看回执", en: "See the receipt" },
  noThanks: { zh: "不用了", en: "No, thanks" },
  vagueIntro: { zh: "关于 {number}：", en: "About {number}:" },
  vagueQuestion: {
    zh: "能具体说说是哪个页面、想要什么结果吗？",
    en: "Which page is it about, and what result would you like?",
  },
  tasteQuestion: {
    zh: "有参考的例子吗？为什么想这样改？",
    en: "Is there an example you like, and why would you change it?",
  },
};

export const RECEPTION: NpcDef = {
  id: "reception",
  name: { zh: "前台精灵", en: "Reception elf" },
  heading: { zh: "前台 · 登记与分诊", en: "Reception & triage" },
  color: "#f29bb8",
  portrait: "triage",
  nodes: {
    root: (ctx, say) =>
      ctx.name === null
        ? {
            lines: [jobLine(RECEPTION.name, "reception", ctx.locale), say(ctx.logins ? S.firstVisitLogin : S.firstVisit)],
            choices: [choice(say(S.register), { kind: "register" }), choice(say(S.who), go("who")), choice(ctx.t("choiceLeave"), LEAVE)],
          }
        : {
            lines: [jobLine(RECEPTION.name, "reception", ctx.locale), say(S.welcomeBack, { name: ctx.name })],
            choices: [
              choice(say(S.send), { kind: "send" }),
              choice(say(S.who), go("who")),
              choice(say(S.what), go("what")),
              ...commonChoices(say),
            ],
          },
    registered: (ctx, say) => ({
      lines: [say(S.registered, { name: ctx.name ?? "" })],
      choices: [choice(say(S.send), { kind: "send" }), choice(say(S.who), go("who")), ...commonChoices(say)],
    }),
    who: (ctx, say) => ({
      lines: S.whoLines.map((line) => say(line)),
      choices: [
        choice(say(S.what), go("what")),
        ctx.name === null ? choice(say(S.register), { kind: "register" }) : choice(say(S.send), { kind: "send" }),
        choice(ctx.t("choiceLeave"), LEAVE),
      ],
    }),
    what: (ctx, say) => ({
      lines: S.crewLines.map((line) => say(line)),
      choices: [
        ctx.name === null ? choice(say(S.register), { kind: "register" }) : choice(say(S.send), { kind: "send" }),
        ...commonChoices(say),
      ],
    }),
    received: (ctx, say) => {
      const last = ctx.last;
      if (!last) return { lines: [say(S.welcomeBack, { name: ctx.name ?? "" })], choices: commonChoices(say) };
      const number = formatRequestNumber(last.request.requestNumber);
      const to = KIND_GUIDE[last.kind];
      const receipt = choice(say(S.receipt), { kind: "receipt", requestId: last.request.id });
      const question = last.kind === "taste" ? S.tasteQuestion : S.vagueQuestion;
      const onward =
        to === "reception"
          ? choice(say(S.addMore), { kind: "answer", requestId: last.request.id, question: say(question) })
          : choice(say(S.takeMe), { kind: "guide", to, node: "followup" });
      return {
        lines: [say(S.received, { number }), say(S.read[last.kind])],
        choices: [onward, receipt, choice(say(S.noThanks), LEAVE)],
      };
    },
    followup: (ctx, say) => followUpNode(ctx, say, S.vagueIntro, S.vagueQuestion),
    // while sending: which product is it about? A confident guess is said aloud for the visitor to confirm or change
    project: (ctx, say) => {
      const guess = ctx.asking ?? null;
      const pick = (project: ProjectId, source: "guessed" | "picked") => ({ kind: "project" as const, project, source });
      const notSure = choice(say(S.notSure), pick("other", "picked"));
      if (guess?.confident && guess.project) {
        const name = projectById(guess.project).short[ctx.locale];
        return {
          lines: [say(S.soundsLike, { name })],
          choices: [
            choice(say(S.yes, { name }), pick(guess.project, "guessed")),
            ...PRODUCTS.filter((p) => p.id !== guess.project).map((p) =>
              choice(say(S.no, { name: p.short[ctx.locale] }), pick(p.id, "picked")),
            ),
            notSure,
          ],
        };
      }
      const names = (guess?.candidates ?? []).map((id) => projectById(id).short[ctx.locale]);
      return {
        lines: [names.length > 1 ? say(S.whichOf, { names: names.join(ctx.locale === "zh" ? "和" : " and ") }) : say(S.whichProduct)],
        choices: [...PRODUCTS.map((p) => choice(p.short[ctx.locale], pick(p.id, "picked"))), notSure],
      };
    },
    progress: progressNode,
    thanks: thanksNode,
  },
};
