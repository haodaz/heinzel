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
  nameTitle: "Who is sending?",
  nameLabel: "Your name",
  nameHint: "Saved on this device only.",
  nameSave: "Save",
  nameCancel: "Cancel",
  nameInvalid: "Enter a name of 1 to 60 characters.",
  nameSendingAs: "Sending as",
  nameChange: "Change",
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
  nameTitle: "你是谁？",
  nameLabel: "你的名字",
  nameHint: "只保存在这台设备上。",
  nameSave: "保存",
  nameCancel: "取消",
  nameInvalid: "请输入 1 到 60 个字符的名字。",
  nameSendingAs: "提交人",
  nameChange: "修改",
};

export const dictionary = { en, zh } satisfies Record<string, Messages>;
