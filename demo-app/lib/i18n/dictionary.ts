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
  homeExplore: "Explore",
  navQuery: "Sales query",
  queryTitle: "Sales query",
  querySummary: "Daily sales by store and product category. Filter, then read the totals at the bottom.",
  queryStore: "Store",
  queryAllStores: "All stores",
  queryCategory: "Category",
  queryAllCategories: "All categories",
  queryFrom: "From",
  queryTo: "To",
  queryQuickRanges: "Quick ranges:",
  queryRangeYear: "Full year",
  queryRangeQ4: "Q4",
  queryRangeDecember: "December",
  queryRangeLast30: "Last 30 days",
  queryApply: "Apply",
  queryReset: "Reset",
  querySwapped: "The start date was after the end date, so the two were swapped.",
  queryEmpty: "No sales match these filters.",
  queryColDate: "Date",
  queryColStore: "Store",
  queryColCategory: "Category",
  queryColUnits: "Units sold",
  queryColRevenue: "Revenue",
  queryTotal: "Total of all {count} matching rows",
  queryPages: "Result pages",
  queryPage: "Page {page} of {pages}",
  queryPrevious: "← Previous",
  queryNext: "Next →",
  trendTitle: "Sales trend",
  trendSummary: "Monthly revenue of the whole chain, and how each month compares with the one before.",
  trendChartLabel: "Monthly revenue, all stores",
  trendBest: "Best month: {month}, with {revenue}.",
  trendColMonth: "Month",
  trendColRevenue: "Revenue",
  trendColUnits: "Units sold",
  trendColChange: "vs. previous month",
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
  homeExplore: "开始探索",
  navQuery: "销售查询",
  queryTitle: "销售查询",
  querySummary: "按门店和商品品类查看每日销售。先筛选，再看底部的合计。",
  queryStore: "门店",
  queryAllStores: "全部门店",
  queryCategory: "品类",
  queryAllCategories: "全部品类",
  queryFrom: "开始日期",
  queryTo: "结束日期",
  queryQuickRanges: "快捷范围：",
  queryRangeYear: "全年",
  queryRangeQ4: "第四季度",
  queryRangeDecember: "12 月",
  queryRangeLast30: "最近 30 天",
  queryApply: "查询",
  queryReset: "重置",
  querySwapped: "开始日期晚于结束日期，已自动对调。",
  queryEmpty: "没有符合条件的销售记录。",
  queryColDate: "日期",
  queryColStore: "门店",
  queryColCategory: "品类",
  queryColUnits: "销量（件）",
  queryColRevenue: "销售额",
  queryTotal: "全部 {count} 行合计",
  queryPages: "结果分页",
  queryPage: "第 {page} 页，共 {pages} 页",
  queryPrevious: "← 上一页",
  queryNext: "下一页 →",
  trendTitle: "销售趋势",
  trendSummary: "全连锁每月销售额，以及每月与上月相比的变化。",
  trendChartLabel: "全部门店每月销售额",
  trendBest: "最佳月份：{month}，销售额 {revenue}。",
  trendColMonth: "月份",
  trendColRevenue: "销售额",
  trendColUnits: "销量（件）",
  trendColChange: "环比",
};

export const dictionary: Record<Locale, Messages> = { en, zh };

export type Translate = (key: MessageKey, values?: Readonly<Record<string, string | number>>) => string;

/** Looks up a string and fills placeholders such as {count}. */
export function translator(locale: Locale): Translate {
  const messages = dictionary[locale];
  return (key, values = {}) =>
    Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), messages[key]);
}
