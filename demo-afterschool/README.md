# Heinzel demo app: 云溪课后伙伴 / Yunxi After-school Buddy

A playful helper for parents choosing after-school courses for their child, on fictional data for the schools of the
fictional Yunxi District Education Bureau, one of the products the Heinzel night crew works on (deployed at
afterschool.aiyeban.com). It has a few planted problems for the crew to find; see [PLANTED.md](PLANTED.md).

- **Data:** `data/courses.json` holds 8 schools and 40 courses (art, coding, football, choir, homework club, go,
  calligraphy, science lab), five per school, each with a teacher, room, grade range, fee and one or two weekly time
  slots with capacity and pupils already signed up. `npm run generate-data` rebuilds it from a fixed seed. No
  database, no login.
- **Pages:**
  - `/`: the intro: what the product is, who it is for, three features, "在这里你可以 / What you can try", and the
    ways in (Match me, the course list, a ready-made example) and to feedback.
  - `/match`: 帮我配课 / Match me. Pick 2–3 interests, the free weekdays, the grade and optionally the school (a plain
    GET form: `?interest=sport&interest=tech&day=3&grade=4&school=P01`); get up to 6 ranked courses, each with a
    score, a one-line reason ("喜欢运动 + 周三有空 + 还剩 4 个名额") and a sign-up link, plus a Monday–Friday week plan of
    the top picks that don't clash.
  - `/courses`: every course by school, grade and weekday with the seats left per slot.
  - `/signup?slot=<id>`: signs a child up (name, grade, slot), kept in this browser (localStorage).
  - `/mine`: the sign-ups made in this browser, with cancel.
- **Match me is rule-based, not AI at runtime** (labelled "演示版：规则生成 / Demo: rule-based"): `lib/match.ts` scores
  each course that fits the grade, school and an interest: +50 for an interest (+10 more for two), +20 on a free day,
  +1 per seat left (up to +10), +10 if free or +5 up to ¥150; ties go to more seats. The week plan walks down the
  ranking and keeps a course when one of its slots clashes with nothing kept (top pick's school, one per kind, 4 at
  most). Reasons are sentence templates from the dictionary.
- **Look:** bright sports-and-arts style: sunny yellow, tomato, electric blue and grass green on white; chunky cards
  with thick ink borders and offset shadows; die-cut stickers; inline SVG logo, kind icons and illustrations.
- **Feedback:** "提需求 / Send feedback" in the header, the footer and on the intro opens
  `https://www.aiyeban.com/inbox?from=<current page URL>`, like every Yunxi demo product.
- **Languages:** all UI strings live in `lib/i18n/dictionary.ts` (en + zh). The choice is saved in a cookie; without
  one, the app is in Chinese.
- **China-friendly:** no web fonts, CDNs, image files or third-party scripts.

## Commands

```sh
npm install
npm run dev        # http://localhost:3000
npm run lint && npm run typecheck && npm test && npm run build
```
