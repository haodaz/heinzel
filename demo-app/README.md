# Heinzel demo app: 云溪学情雷达 / Yunxi Learning Radar

A learning-analytics cockpit (dark navy, neon charts) on fictional data, used as the product the Heinzel night crew works on.
Its "问数据 / Ask the data" box reads a question in Chinese or English with keyword rules (`lib/ask.ts`) and answers with a sentence, a chart, the table behind it and three follow-up questions. It is labelled "演示版：规则生成 / Demo: rule-based": no AI model is called.
The app has a few planted problems for the crew to find; see [PLANTED.md](PLANTED.md).

- **Data:** `data/` holds a fictional district education bureau: 8 schools (5 primary, 3 junior high), their classes and students (`classes.csv`), exam results per class and subject (语文, 数学, 英语, 科学) for monthly tests, midterm and final exams over two school years (`scores.csv`, grades 3–9), monthly attendance per grade (`attendance.csv`) and 300 teacher and parent comments, mostly in Chinese (`feedback.json`). Comments about after-school service (课后服务) and the school bus (校车) fit no theme yet. `npm run generate-data` rebuilds the files from a fixed seed (sentences in `scripts/feedback-templates.json`). No database, no login, no AI at runtime.
- **Pages:** `/` is the landing page (what the product does, who it is for, what a tester can try); `/ask?q=…` answers a question; `/overview` is the district cockpit; `/query` filters exam results by school, grade, subject and term; `/analysis/<slug>` holds one page per analysis (score trend, school comparison, feedback themes).
- **Languages:** all UI strings live in `lib/i18n/dictionary.ts` (en + zh). The choice is saved in a cookie; without one, the app is in Chinese.
- **China-friendly:** no web fonts, CDNs or third-party scripts; charts are plain SVG rendered on the server.

## Adding an analysis (a new "mining request")

1. Put the calculation in `lib/analyses/<name>.ts` as a pure function of the dataset, with tests in `tests/analyses/`.
2. Add the page `app/analysis/<slug>/page.tsx`; reuse `components/charts/LineChart` or `BarChart`.
3. Add its strings to both languages in `lib/i18n/dictionary.ts`.
4. Add one entry to `lib/analyses/registry.ts`; the menu and the overview page pick it up.

## Commands

```sh
npm install
npm run dev        # http://localhost:3000
npm run lint && npm run typecheck && npm test && npm run build
```
