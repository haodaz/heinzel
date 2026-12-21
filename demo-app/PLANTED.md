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

| # | Where | Rule |
|---|---|---|
| 1 | `app/analysis/sales-trend/page.tsx`, `trendClass` | Nested ternary operator (typescript:S3358). |
| 2 | `components/KpiCard.tsx`, props | React props not marked read-only (typescript:S6759). |
| 3 | `app/analysis/feedback-themes/page.tsx`, `store && store.name[locale]` | Prefer optional chaining (typescript:S6582). |
| 4 | `lib/data.ts`, above `loadDataset` | `TODO` comment (typescript:S1135). |

None of these is a SonarQube bug, vulnerability or security hotspot, so the quality gate stays green.
