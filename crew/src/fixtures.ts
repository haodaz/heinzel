// Sample requests for dry runs (`--dry-run` / `--local`): one of each kind, across the products.

import type { CrewRequest } from "./types.ts";

const base = (n: number, sender: string, text: string, projectId: string | null, language: "zh" | "en" = "zh"): CrewRequest => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  requestNumber: n,
  createdAt: new Date(Date.UTC(2026, 11, 21, 9, n)).toISOString(),
  sender,
  text,
  language,
  status: "new",
  statusNote: null,
  projectId,
  attachments: [],
  messages: [],
});

export const SAMPLE_REQUESTS: CrewRequest[] = [
  base(101, "李老师", "页面: https://demo.aiyeban.com/scores\n成绩查询里三年级数学的及格率算错了，明明 30 人里 27 人及格，显示 85%。", "edu-dashboard"),
  base(102, "王主任", "学校对比页面能不能加一个按出勤率排序？", "edu-dashboard"),
  base(103, "张妈妈", "通知页面颜色太暗了，不好看，能不能换个更温暖的风格", "notice"),
  base(104, "Tom", "it's weird", null, "en"),
  base(105, "陈老师", "课后服务报名的时候，选了周三的课，提交后显示报错 500，无法报名。", "afterschool"),
  base(106, "刘校长", "好大壮，辛苦了，谢谢你们这周的工作！", null),
  base(107, "Amy", "How do I export the read receipts of a notice?", "notice", "en"),
  base(108, "赵老师", "整个看板重做一下，加一个新模块，全部改成大屏展示", "edu-dashboard"),
  base(109, "孙老师", "成绩趋势图的平均分在切换学期以后不更新，还是显示上学期的数据。", "edu-dashboard"),
  base(110, "Lily", "The English translation on the parents' notice page has a typo: 'Recieved' should be 'Received'.", "notice", "en"),
  base(111, "周老师", "工坊里的投递按钮点了没反应，需求发不出去。", "heinzel"),
];
