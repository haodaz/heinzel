// Every UI string lives here, once per language.

const en = {
  appName: "Heinzel",
  appTagline: "Drop a request today. The night crew works on it while you sleep.",
  languageSwitchLabel: "Language",
} as const;

export type MessageKey = keyof typeof en;
export type Messages = Record<MessageKey, string>;

const zh: Messages = {
  appName: "Heinzel",
  appTagline: "白天提交请求，夜班会在你睡觉时处理。",
  languageSwitchLabel: "语言",
};

export const dictionary = { en, zh } satisfies Record<string, Messages>;
