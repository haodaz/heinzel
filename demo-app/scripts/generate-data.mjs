// Generates the fictional demo data in data/. Deterministic: the same seed always gives the same files.
// Run with `npm run generate-data`; the output is committed, so the app never generates anything at runtime.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DATA_DIR = join(import.meta.dirname, "..", "data");
const YEAR = 2025;
const DAYS = 365;
const DAY_MS = 86_400_000;
const FEEDBACK_COUNT = 320;

function createRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const random = createRandom(20_251_220);
const between = (min, max) => min + (max - min) * random();
const pick = (items) => items[Math.floor(random() * items.length)];

const STORES = [
  { code: "S01", name: { zh: "上海徐汇店", en: "Shanghai Xuhui" }, city: { zh: "上海", en: "Shanghai" }, size: 1.35, growth: 0.08 },
  { code: "S02", name: { zh: "上海浦东店", en: "Shanghai Pudong" }, city: { zh: "上海", en: "Shanghai" }, size: 1.1, growth: 0.03 },
  { code: "S03", name: { zh: "北京朝阳店", en: "Beijing Chaoyang" }, city: { zh: "北京", en: "Beijing" }, size: 1.25, growth: 0.12 },
  { code: "S04", name: { zh: "北京海淀店", en: "Beijing Haidian" }, city: { zh: "北京", en: "Beijing" }, size: 0.95, growth: -0.06 },
  { code: "S05", name: { zh: "杭州西湖店", en: "Hangzhou West Lake" }, city: { zh: "杭州", en: "Hangzhou" }, size: 1, growth: 0.05 },
  { code: "S06", name: { zh: "南京鼓楼店", en: "Nanjing Gulou" }, city: { zh: "南京", en: "Nanjing" }, size: 0.8, growth: -0.1 },
  { code: "S07", name: { zh: "苏州园区店", en: "Suzhou Industrial Park" }, city: { zh: "苏州", en: "Suzhou" }, size: 0.9, growth: 0.02 },
  { code: "S08", name: { zh: "成都锦江店", en: "Chengdu Jinjiang" }, city: { zh: "成都", en: "Chengdu" }, size: 0.7, growth: 0.15 },
];

const CATEGORIES = [
  { code: "fresh", name: { zh: "生鲜", en: "Fresh produce" }, dailyRevenue: 9000, unitPrice: 12 },
  { code: "dairy", name: { zh: "乳制品", en: "Dairy" }, dailyRevenue: 4000, unitPrice: 9 },
  { code: "bakery", name: { zh: "烘焙", en: "Bakery" }, dailyRevenue: 2500, unitPrice: 8 },
  { code: "beverages", name: { zh: "饮料", en: "Beverages" }, dailyRevenue: 5000, unitPrice: 6 },
  { code: "snacks", name: { zh: "零食", en: "Snacks" }, dailyRevenue: 3500, unitPrice: 10 },
  { code: "household", name: { zh: "日用品", en: "Household" }, dailyRevenue: 3000, unitPrice: 25 },
];

/** Seasonal peaks, keyed by category; each entry covers month*100+day from..to (inclusive). */
const SEASONS = {
  fresh: [
    { from: 120, to: 128, factor: 1.6 },
    { from: 129, to: 204, factor: 0.75 },
  ],
  snacks: [
    { from: 115, to: 128, factor: 1.8 },
    { from: 129, to: 204, factor: 0.8 },
  ],
  beverages: [
    { from: 601, to: 831, factor: 1.35 },
    { from: 1201, to: 1231, factor: 0.85 },
    { from: 101, to: 228, factor: 0.85 },
  ],
  household: [{ from: 1108, to: 1112, factor: 1.5 }],
  bakery: [{ from: 1220, to: 1225, factor: 1.3 }],
  dairy: [],
};

const WEEKDAY_FACTORS = [1.2, 1, 1, 1, 1, 1.08, 1.25];

function dateOf(dayIndex) {
  return new Date(Date.UTC(YEAR, 0, 1) + dayIndex * DAY_MS);
}

function isoDate(dayIndex) {
  return dateOf(dayIndex).toISOString().slice(0, 10);
}

function seasonFactor(category, date) {
  const key = (date.getUTCMonth() + 1) * 100 + date.getUTCDate();
  const season = SEASONS[category].find((entry) => key >= entry.from && key <= entry.to);
  return season ? season.factor : 1;
}

function saleLine(dayIndex, store, category) {
  const date = dateOf(dayIndex);
  const trend = 1 + store.growth * (dayIndex / (DAYS - 1) - 0.5);
  const revenue =
    category.dailyRevenue *
    store.size *
    trend *
    WEEKDAY_FACTORS[date.getUTCDay()] *
    seasonFactor(category.code, date) *
    between(0.88, 1.12);
  const units = Math.round((revenue / category.unitPrice) * between(0.95, 1.05));
  return `${isoDate(dayIndex)},${store.code},${category.code},${units},${revenue.toFixed(2)}`;
}

function salesCsv() {
  const lines = ["date,store,category,units,revenue"];
  for (let day = 0; day < DAYS; day += 1) {
    for (const store of STORES) {
      for (const category of CATEGORIES) {
        lines.push(saleLine(day, store, category));
      }
    }
  }
  return `${lines.join("\n")}\n`;
}

/** Comment sentences per theme, language and tone. Each one contains a keyword of its theme. */
const TEMPLATES = {
  price: {
    zh: {
      positive: ["价格很实惠，比附近的超市便宜。", "周末优惠力度很大，买了不少。", "会员价很划算，每周都来。", "水果价格公道，性价比高。"],
      negative: ["最近价格涨得太厉害了。", "同样的东西比网上贵不少。", "优惠活动太少，价格偏贵。", "蔬菜越来越贵，有点买不起。"],
    },
    en: {
      positive: ["Prices are fair and cheaper than other stores nearby.", "Great weekend discounts, I stocked up.", "Member prices are a real bargain.", "Good value for money on fruit."],
      negative: ["Prices went up too much lately.", "Too expensive compared with online shops.", "Hardly any discounts anymore, everything feels pricey.", "Vegetables are getting expensive."],
    },
  },
  freshness: {
    zh: {
      positive: ["蔬菜水果都很新鲜。", "海鲜很新鲜，当天到货。", "面包每天新鲜出炉。", "肉类新鲜，品质稳定。"],
      negative: ["买到的草莓有一半是烂的。", "牛奶快过期了还在卖。", "青菜都蔫了，不新鲜。", "面包放了好几天，不新鲜。"],
    },
    en: {
      positive: ["Fruit and vegetables are always fresh.", "The fish counter is really fresh.", "Bread is baked fresh every morning.", "Meat is fresh and good quality."],
      negative: ["Half of the strawberries were rotten.", "Milk on the shelf was close to expired.", "The lettuce was wilted.", "The bread was stale."],
    },
  },
  staff: {
    zh: {
      positive: ["店员很热情，主动帮我找东西。", "收银员服务态度很好。", "工作人员很耐心地回答问题。", "服务周到，体验很好。"],
      negative: ["店员态度很差，问问题爱答不理。", "收银员一直在玩手机。", "工作人员不太专业。", "服务太冷淡了。"],
    },
    en: {
      positive: ["The staff are friendly and helpful.", "The cashier was very kind.", "An employee walked me to the right shelf.", "Friendly service every time."],
      negative: ["The staff were rude when I asked for help.", "The cashier was on her phone the whole time.", "No employee around to ask.", "Unfriendly service at the counter."],
    },
  },
  queue: {
    zh: {
      positive: ["结账很快，几乎不用排队。", "自助收银台很方便。", "开了很多收银台，不用等。", "高峰期排队也不长。"],
      negative: ["排队结账等了二十分钟。", "只开了一个收银台，队伍很长。", "周末排队太久了。", "结账太慢了。"],
    },
    en: {
      positive: ["Checkout is quick, almost no queue.", "Self-checkout saves a lot of time.", "Plenty of tills open, no waiting.", "Short queues even at rush hour."],
      negative: ["I had to wait 20 minutes to pay.", "Only one checkout open and a long line.", "The queue on Saturday was terrible.", "Waiting at the checkout takes forever."],
    },
  },
  stock: {
    zh: {
      positive: ["想买的东西都有货，补货很及时。", "货架总是满的，补货快。", "进口商品种类多，很少缺货。", "促销商品也没有断货。"],
      negative: ["常买的酸奶又缺货了。", "鸡蛋经常没货。", "货架空了一半，补货太慢。", "促销商品一早就断货了。"],
    },
    en: {
      positive: ["Everything I need is in stock.", "Shelves are restocked quickly.", "Rarely anything sold out, even on weekends.", "Good range, always in stock."],
      negative: ["My usual yogurt is out of stock again.", "Eggs are sold out every evening.", "Empty shelves in the snack aisle.", "They never restock the oat milk."],
    },
  },
  cleanliness: {
    zh: {
      positive: ["店里很干净，购物很舒服。", "货架整洁，东西好找。", "卫生做得很好。", "地面一直很干净。"],
      negative: ["地面很脏，没人打扫。", "生鲜区有异味。", "购物车很脏。", "卫生间不太卫生。"],
    },
    en: {
      positive: ["The store is clean and bright.", "Aisles are tidy and easy to browse.", "Always clean, even late in the evening.", "Very tidy produce section."],
      negative: ["The floor was dirty.", "The seafood area has a bad smell.", "Shopping carts are dirty.", "The aisles were messy and cluttered."],
    },
  },
};

/** Comments that fit no theme yet (parking, location, delivery): material for a new mining request. */
const OTHER = {
  zh: ["停车很方便。", "离地铁站很近。", "营业时间很长，下班也能来。", "希望能增加线上配送。"],
  en: ["Parking is easy.", "Close to the metro station.", "Open late, which suits me.", "Please add home delivery."],
};

const THEMES = Object.keys(TEMPLATES);

/** Stores with a known weak spot get more comments, and more negative ones, about it. */
const WEAK_SPOTS = { S04: "queue", S06: "freshness", S08: "stock" };

function pickTheme(storeCode, exclude) {
  const weakSpot = WEAK_SPOTS[storeCode];
  if (weakSpot && weakSpot !== exclude && random() < 0.4) {
    return weakSpot;
  }
  return pick(THEMES.filter((theme) => theme !== exclude));
}

function pickSentiment(storeCode) {
  const negativeShare = WEAK_SPOTS[storeCode] ? 0.5 : 0.28;
  const roll = random();
  if (roll < negativeShare) {
    return "negative";
  }
  return roll < negativeShare + 0.15 ? "neutral" : "positive";
}

const RATINGS = { positive: [4, 5], neutral: [3], negative: [1, 2] };

function makeComment() {
  const store = pick(STORES).code;
  const language = random() < 0.55 ? "zh" : "en";
  const date = isoDate(Math.floor(random() * DAYS));
  if (random() < 0.1) {
    return { date, store, rating: pick([3, 4, 5]), language, text: pick(OTHER[language]) };
  }
  const sentiment = pickSentiment(store);
  const themes = [pickTheme(store)];
  if (random() < 0.15) {
    themes.push(pickTheme(store, themes[0]));
  }
  const tones = sentiment === "neutral" ? ["positive", "negative"] : [sentiment, sentiment];
  const sentences = themes.map((theme, index) => pick(TEMPLATES[theme][language][tones[index]]));
  return { date, store, rating: pick(RATINGS[sentiment]), language, text: sentences.join(language === "zh" ? "" : " ") };
}

function feedback() {
  const comments = Array.from({ length: FEEDBACK_COUNT }, makeComment);
  comments.sort((a, b) => a.date.localeCompare(b.date) || a.store.localeCompare(b.store));
  return comments.map((comment, index) => ({ id: `F${String(index + 1).padStart(3, "0")}`, ...comment }));
}

function writeJson(name, value) {
  writeFileSync(join(DATA_DIR, name), `${JSON.stringify(value, null, 2)}\n`);
}

mkdirSync(DATA_DIR, { recursive: true });
writeJson("stores.json", STORES.map(({ code, name, city }) => ({ code, name, city })));
writeJson("categories.json", CATEGORIES.map(({ code, name }) => ({ code, name })));
writeFileSync(join(DATA_DIR, "sales.csv"), salesCsv());
writeJson("feedback.json", feedback());
