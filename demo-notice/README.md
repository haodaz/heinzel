# Heinzel demo app: 云溪家校信使 / Yunxi Parent Messenger

Teachers write one long notice, every family understands it. A school–home messenger on fictional data for the schools
of the fictional Yunxi District Education Bureau, one of the products the Heinzel night crew works on (deployed at
notice.aiyeban.com). It has a few planted problems for the crew to find; see [PLANTED.md](PLANTED.md).

- **Look:** warm paper and envelopes: cream background, postal red and sage accents, airmail stripes, stamps and
  postmarks, rounded cards, inline SVG illustrations and friendly illustrated empty states.
- **Data:** `data/notices.json` holds 8 schools, 3 classes each (with the number of parents) and 60 notices of the
  autumn term 2026–2027 (title and text in Chinese and English, the classes they go to, an optional attachment name,
  sent or draft, read receipts per class). `npm run generate-data` rebuilds it from a fixed seed. No database, no
  login.
- **Pages:** `/` introduces the product (who it is for, three features, "在这里你可以 / What you can try");
  `/overview` has the term's figures; `/teacher` lists every notice (by school and status, with read rates);
  `/teacher/new` writes a notice, keeps the draft in this browser (localStorage) and has "一键整理 / Tidy up";
  `/parent?class=<code>` shows a class's notices with "我已阅读 / Confirm read" (remembered in this browser);
  `/notices/<id>` shows a notice and `/notices/<id>/reads` its read receipts per class with the chase list.
- **Tidy up (rule-based, no AI model at runtime):** `lib/tidy.ts` scores the draft's sentences (dates and times,
  places, things to bring, deadlines, money, actions) for a 3-point summary, pulls out the key facts (什么事 / 时间 /
  地点 / 带什么 / 截止 / 费用) for a big-type version for grandparents, and fills an English template using the word
  lists in `lib/glossary.ts`; sentences it cannot translate stay in Chinese, marked as such. "用示例草稿 / Use a sample
  draft" loads `lib/sampleDraft.ts`.
- **Chase list:** on the read receipts, the parents who have not read a sent notice (seat numbers picked
  deterministically by `lib/chase.ts`, since the data only holds counts), a generated reminder and a demo "reminded"
  state kept in this browser.
- **Feedback:** "提需求 / Send feedback" in the header, the footer and on the landing page opens
  `https://www.aiyeban.com/inbox?from=<current page URL>`, like every Yunxi demo product.
- **Languages:** all UI strings live in `lib/i18n/dictionary.ts` (en + zh). The choice is saved in a cookie; without
  one, the app is in Chinese.
- **China-friendly:** no web fonts, CDNs, external images or third-party scripts.

## Commands

```sh
npm install
npm run dev        # http://localhost:3000
npm run lint && npm run typecheck && npm test && npm run build
```
