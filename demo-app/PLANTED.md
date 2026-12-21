# Planted problems

The demo app contains these problems on purpose, so the night crew has real work to find and fix.
The tests do not cover the functional bugs, so they pass while the bugs are still in place.
When you fix one, add a test that would have caught it.

## Functional bugs

| # | Where | What a teammate sees | Cause |
|---|---|---|---|
| 1 | Sales query, totals row | "Total of all N matching rows" is far too small whenever the result has more than one page: it adds up only the 50 rows on screen. | `runQuery` in `lib/query.ts` returns `sumRows(rows)` (the current page) instead of the sum over all matching rows. |
| 2 | Sales query, quick range buttons | In China (UTC+8), "December" fills 2025-11-30 → 2025-12-30, "Full year" ends on 2025-12-30, so every quick range starts and ends one day early. Looks right in UTC or in the Americas. | `toIsoDay` in `components/QueryFilters.tsx` builds a local-midnight `Date` and formats it with `toISOString()`, which converts to UTC first. |
| 3 | Sales query, store filter | Choosing the first store, Shanghai Xuhui (上海徐汇店), still shows all 8 stores; every other store filters correctly. | The store option value is its list index; `runQuery` tests `storeIndex ? … : undefined`, and index `0` is falsy, the same as "all stores". |
| 4 | Top and bottom stores, bar chart | With the UI in 中文, the bar labels in the chart stay in English, while the table and lists below are in Chinese. | `app/analysis/store-ranking/page.tsx` passes `entry.store.name.en` as the bar label instead of `entry.store.name[locale]`. |
| 5 | Sales trend, "vs. previous month" column | The sign is the wrong way round: months that grew show a red minus (e.g. July after June), months that fell show a green plus. | `salesTrend` in `lib/analyses/salesTrend.ts` computes `(previous − current) / previous` instead of `(current − previous) / previous`. |

## SonarQube code smells (maintainability only)

Each one triggers a rule that is active in the project's quality profile ("Sonar way core" for TypeScript), so it shows up as an open issue on SonarQube Cloud.

| # | Where | Smell | Rule |
|---|---|---|---|
| 1 | `lib/format.ts`, `formatMoneyCompact` | Object literal as default parameter: `options = { maximumFractionDigits: 1 }`. | `typescript:S7737` (code smell, minor) |
| 2 | `components/KpiCard.tsx`, props | Object literal as default parameter: `= { label: "", value: "–" }`. | `typescript:S7737` (code smell, minor) |
| 3 | `lib/query.ts`, `parseFilters` | Global `parseInt` instead of `Number.parseInt`. | `typescript:S7773` (code smell, minor) |
| 4 | `lib/data.ts`, `parseSalesCsv` | Global `parseFloat` instead of `Number.parseFloat`. | `typescript:S7773` (code smell, minor) |

None of these is a SonarQube bug, vulnerability or security hotspot, and together they keep the maintainability rating at A, so the quality gate stays green.
