// Every UI string lives here, once per language.

const en = {
  appName: "Heinzel",
  appTagline: "Drop a request today. The night crew works on it while you sleep.",
  languageSwitchLabel: "Language",
  gateTitle: "Enter the team code",
  gateCodeLabel: "Team code",
  gateSubmit: "Open inbox",
  gateChecking: "Checking…",
  gateWrongCode: "That code is not right. Ask your team lead for it.",
  gateFailed: "Something went wrong. Please try again.",
  inboxTitle: "Inbox",
  signOut: "Sign out",
} as const;

export type MessageKey = keyof typeof en;
export type Messages = Record<MessageKey, string>;

const zh: Messages = {
  appName: "Heinzel",
  appTagline: "白天提交请求，夜班会在你睡觉时处理。",
  languageSwitchLabel: "语言",
  gateTitle: "输入团队口令",
  gateCodeLabel: "团队口令",
  gateSubmit: "打开收件箱",
  gateChecking: "正在验证…",
  gateWrongCode: "口令不正确，请向团队负责人确认。",
  gateFailed: "出错了，请重试。",
  inboxTitle: "收件箱",
  signOut: "退出",
};

export const dictionary = { en, zh } satisfies Record<string, Messages>;
