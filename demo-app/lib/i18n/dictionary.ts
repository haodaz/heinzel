// Every UI string of the demo app lives here, once per language.

import type { Locale } from "./locale";

const en = {
  appName: "Morning Basket Insights",
  appTagline: "Sales and customer feedback of the Morning Basket store chain.",
  navHome: "Home",
  languageLabel: "Language",
  footerNote: "All stores, sales figures and comments are fictional, made for the Heinzel demo.",
  homeTitle: "Overview",
  homeRevenue: "Revenue, all stores",
  homeStores: "Stores",
  homeCategories: "Product categories",
  homeComments: "Customer comments",
  homeDataRange: "Daily sales from {start} to {end}.",
} as const;

export type MessageKey = keyof typeof en;
export type Messages = Record<MessageKey, string>;

const zh: Messages = {
  appName: "晨篮数据洞察",
  appTagline: "晨篮连锁超市的销售与顾客反馈。",
  navHome: "首页",
  languageLabel: "语言",
  footerNote: "所有门店、销售数字和评论均为虚构，仅用于 Heinzel 演示。",
  homeTitle: "概览",
  homeRevenue: "全部门店销售额",
  homeStores: "门店",
  homeCategories: "商品品类",
  homeComments: "顾客评论",
  homeDataRange: "每日销售数据：{start} 至 {end}。",
};

export const dictionary: Record<Locale, Messages> = { en, zh };

export type Translate = (key: MessageKey, values?: Readonly<Record<string, string | number>>) => string;

/** Looks up a string and fills placeholders such as {count}. */
export function translator(locale: Locale): Translate {
  const messages = dictionary[locale];
  return (key, values = {}) =>
    Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), messages[key]);
}
