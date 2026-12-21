// The receptionist's quick first read of a request: what kind it is and which crew member to see about the details.
// Simple keyword rules for now (the night crew's triage agent replaces this later). Pure, so tested.

export const REQUEST_KINDS = ["bug", "taste", "data", "document", "question", "vague"] as const;
export type RequestKind = (typeof REQUEST_KINDS)[number];

/** Who asks the follow-up for each kind ("reception" keeps it at the desk). */
/** Taste questions stay at the desk: the Product Creator decides them, but she does not chat in the workshop. */
export const KIND_GUIDE: Record<RequestKind, "fixer" | "analyst" | "reporter" | "reception"> = {
  bug: "fixer",
  taste: "reception",
  data: "analyst",
  document: "reporter",
  question: "reporter",
  vague: "reception",
};

// Checked in this order: the first kind with a match wins.
const RULES: readonly [RequestKind, RegExp][] = [
  [
    "bug",
    /(bug|报错|错误|出错|不能用|无法|失败|崩溃|闪退|打不开|没反应|点不了|卡住|白屏|不显示|显示不对|算错|error|broken|crash|doesn'?t work|not working|fails?\b|exception|404|500)/i,
  ],
  [
    "data",
    /(数据|统计|报表|多少|平均|比例|占比|趋势|排名|对比|导出|分析|指标|data|report|average|how many|trend|chart|stats?|export|metric|percentage|ranking)/i,
  ],
  [
    "taste",
    /(颜色|配色|样式|好看|难看|丑|字体|字号|布局|排版|界面|图标|风格|动画|ui\b|ux\b|design|colou?r|font|layout|style|looks?\b|icon|ugly|pretty|spacing)/i,
  ],
  ["document", /(文档|说明|手册|写一份|写个|总结|文章|教程|介绍|周报|docs?\b|document|write[- ]?up|summary|manual|guide|tutorial|readme)/i],
  ["question", /(怎么|如何|为什么|是什么|能不能|可以吗|吗[？?]|请问|\?|？|^(how|why|what|can|could|is|are|does)\b)/i],
];

/** Fewer characters than this, with nothing recognised, is too vague to act on. */
const SHORT = 8;

/** The kind of a request, from its text (the "页面: …" line from a demo page is ignored). */
export function classifyRequest(text: string): RequestKind {
  const body = text
    .split("\n")
    .filter((line) => !/^(页面|Page):\s*https?:\/\//.test(line.trim()))
    .join("\n")
    .trim();
  if (Array.from(body).length < SHORT) return "vague";
  for (const [kind, rule] of RULES) {
    if (rule.test(body)) return kind;
  }
  return "vague";
}

/** How many requests there are of each kind (the analyst's live themes). */
export function countKinds(texts: readonly string[]): Record<RequestKind, number> {
  const counts = Object.fromEntries(REQUEST_KINDS.map((kind) => [kind, 0])) as Record<RequestKind, number>;
  for (const text of texts) counts[classifyRequest(text)]++;
  return counts;
}
