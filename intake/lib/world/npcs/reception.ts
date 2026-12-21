// The pink-braided elf at the reception desk: THE place to bring anything (requests, messages for 好大壮, progress
// questions). Talking to her in the workshop opens the request desk (/desk), where she takes it from there; this tree
// is what she says when shown in a dialogue box (who the Heinzel are, what each does), always leading to the desk.

import { choice, commonChoices, go, LEAVE, progressNode, type NpcDef } from "../talkTypes";
import { jobLine } from "../roles";
import { RELEASE_RULE } from "./crew";

const S = {
  hello: {
    zh: "{name}有什么事都可以跟我说：要夜班做的事、给好大壮的留言、问问需求进度。我们去前台慢慢聊。",
    en: "{name}Tell me anything: work for the night crew, a message for Hao Dazhuang, or how your requests are doing. Let's talk it over at the desk.",
  },
  desk: { zh: "去前台说", en: "Talk at the desk" },
  who: { zh: "你们是谁？", en: "Who are you?" },
  what: { zh: "你们能做什么？", en: "What can you do?" },
  whoLines: [
    {
      zh: "我们是 Heinzel，科隆老传说里的家务小精灵。从前，城里的人睡着了，我们就悄悄出来，把木匠、面包师没干完的活全做好。",
      en: "We are the Heinzel, the household elves of the old Cologne legend. Long ago, when the town fell asleep, we crept out and finished the carpenters' and bakers' work.",
    },
    {
      zh: "现在我们在这里给好大壮干活。白天你把需求交给我，好大壮睡觉的时候我们开工，等她早上醒来，大部分活已经做完了。",
      en: "Now we work here for Hao Dazhuang, the Product Creator. You bring me your requests by day; while she sleeps we get to work, and by morning most of it is done.",
    },
  ],
  crewLines: [
    {
      zh: "我在前台把你的事问清楚、写成需求单，交给对的精灵。修理精灵修 bug、做小改动，每件都在单独的分支上，出预览给你看。",
      en: "I ask about your request, write it up as a ticket and hand it to the right elf. The fixer fixes bugs and makes small changes, each on its own branch with a preview.",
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
      choices: [choice(say(S.desk), { kind: "desk" }), choice(say(S.who), go("who")), choice(say(S.what), go("what")), ...commonChoices(say)],
    }),
    who: (_ctx, say) => ({
      lines: S.whoLines.map((line) => say(line)),
      choices: [choice(say(S.what), go("what")), choice(say(S.desk), { kind: "desk" }), choice(say({ zh: "再见", en: "Goodbye" }), LEAVE)],
    }),
    what: (_ctx, say) => ({
      lines: S.crewLines.map((line) => say(line)),
      choices: [choice(say(S.desk), { kind: "desk" }), ...commonChoices(say)],
    }),
    progress: progressNode,
  },
};
