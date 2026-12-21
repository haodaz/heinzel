// A morning report row and its insight brief, as the night crew writes them (crew/src/report.ts).

export const BRIEF = {
  totalRequests: 4,
  themes: [
    { theme: "Read button does nothing", projectId: "notice", kind: "bug", count: 3, askedBy: ["Ada", "Grace"], requests: ["HZ-0003", "HZ-0004"], quotes: ["点了没反应"], summary: "Parents cannot confirm" },
    { theme: "Darker colours", projectId: "edu-dashboard", kind: "taste", count: 1, askedBy: ["Lin"], requests: ["HZ-0001"], quotes: ["太暗了"] },
    { nope: true },
  ],
  newSinceLastNight: { since: null, requests: ["HZ-0004"], notes: ["read receipts came up again"] },
  signals: ["phones"],
  conflicts: [],
  insights: ["Parents read on phones"],
  recommendations: [
    { rank: 1, title: "Fix the read button", why: "3 parents", evidence: ["HZ-0003: 点了没反应"], effort: "S", risk: "low" },
    { rank: 2, title: "Try a darker theme", why: "1 teacher", evidence: ["HZ-0001"], effort: "M" },
  ],
};

export const REPORT_ROW = {
  run_id: "night-2026-12-21",
  created_at: "2026-12-21T06:00:00Z",
  insight: BRIEF,
  markdown: "# Morning report",
  report: {
    night: "2026-12-21",
    headline: { zh: "两件上线，一件等你", en: "Two live, one waits for you" },
    summary: {
      done: 2,
      awaitingApproval: 1,
      needsYou: 0,
      failed: 1,
      failures: [{ hz: "HZ-0002", why: "tests" }],
      forYou: [{ hz: "HZ-0005", zh: "看一下预览", en: "Look at the preview" }],
      costUsd: 0.42,
      budgetUsd: 5,
    },
    details: [
      { hz: "HZ-0003", sender: "Ada", projectId: "notice", kind: "bug", outcome: "released", reason: "fixed the handler", previewUrl: "https://p.example", compareUrl: "http://not-https", tries: 1 },
      { nope: 1 },
    ],
  },
};
