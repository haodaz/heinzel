# Heinzel demo app: 云溪家校通知 / Yunxi School Notices

A small notices app on fictional data for the schools of the fictional Yunxi District Education Bureau, one of the
products the Heinzel night crew works on (deployed at notice.aiyeban.com). It has a few planted problems for the
crew to find; see [PLANTED.md](PLANTED.md).

- **Data:** `data/notices.json` holds 8 schools, 3 classes each (with the number of parents) and 60 notices of the
  autumn term 2026–2027 (title and text in Chinese and English, the classes they go to, an optional attachment name,
  sent or draft, read receipts per class). `npm run generate-data` rebuilds it from a fixed seed. No database, no
  login, no AI at runtime.
- **Pages:** `/teacher` lists every notice (by school and status, with read rates); `/teacher/new` writes a notice
  and keeps the draft in this browser (localStorage); `/parent?class=<code>` shows a class's notices with
  "我已阅读 / Confirm read" (remembered in this browser); `/notices/<id>` shows a notice and `/notices/<id>/reads` its
  read receipts per class.
- **Feedback:** "提需求 / Send feedback" in the header and the footer opens
  `https://www.aiyeban.com/inbox?from=<current page URL>`, like every Yunxi demo product.
- **Languages:** all UI strings live in `lib/i18n/dictionary.ts` (en + zh). The choice is saved in a cookie; without
  one, the app is in Chinese.
- **China-friendly:** no web fonts, CDNs or third-party scripts.

## Commands

```sh
npm install
npm run dev        # http://localhost:3000
npm run lint && npm run typecheck && npm test && npm run build
```
