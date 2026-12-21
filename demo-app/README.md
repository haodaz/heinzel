# Heinzel demo app: Morning Basket Insights

A small data query and mining app on fictional data, used as the product the Heinzel night crew works on.
The app has a few planted problems for the crew to find; see [PLANTED.md](PLANTED.md).

- **Data:** `data/` holds a fictional store chain: 8 stores, 6 product categories, daily sales for 2025 (`sales.csv`) and 320 customer comments in Chinese and English (`feedback.json`). `npm run generate-data` rebuilds the files from a fixed seed. No database, no login, no AI at runtime.
- **Pages:** `/query` filters the daily sales; `/analysis/<slug>` holds one page per analysis.
- **Languages:** all UI strings live in `lib/i18n/dictionary.ts` (en + zh). The choice is saved in a cookie; without one, the browser language decides.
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
