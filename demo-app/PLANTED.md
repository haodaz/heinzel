# Planted problems

The demo app contains these problems on purpose, so the night crew has real work to find and fix.
The tests do not cover the functional bugs, so they pass while the bugs are still in place.
When you fix one, add a test that would have caught it.

## Functional bugs

| # | Where | What a teacher sees | Cause |
|---|---|---|---|
| 1 | 成绩查询 / Score query, bottom row | The average score (平均分), pass rate (及格率) and students tested at the bottom change from page to page whenever the result has more than one page: they cover only the 50 rows on screen, not "all N matching results". | `runQuery` in `lib/query.ts` returns `summarizeScores(rows)` (the current page) instead of the summary of all matching rows. |
| 2 | 成绩查询 / Score query, term (学期) dropdown | In China (Asia/Shanghai, UTC+8), choosing a term fills dates one day early at both ends, e.g. "2025—2026学年第二学期" fills 2026-03-01 → 2026-07-02, so that term's final exam (2026-07-03) disappears from the results. Looks right in UTC or in the Americas. | `toIsoDay` in `components/QueryFilters.tsx` builds a local-midnight `Date` and formats it with `toISOString()`, which converts to UTC first. |
| 3 | 成绩查询 / Score query, school filter | Choosing the first school, 云溪实验小学 (Yunxi Experimental Primary), still shows all 8 schools; every other school filters correctly. | The school option value is its list index; `runQuery` tests `schoolIndex ? … : undefined`, and index `0` is falsy, the same as "all schools". |
| 4 | 学校对比 / School comparison, bar chart | With the UI in 中文, the school names in the bar chart stay in English, while the table and the top/bottom lists are in Chinese. | `app/analysis/school-comparison/page.tsx` passes `entry.school.name.en` as the bar label instead of `entry.school.name[locale]`. |
| 5 | 成绩趋势 / Score trend, "较上学期 / vs. previous term" column | The sign is the wrong way round: subjects that improved show a red minus (mathematics rises every term but shows −), subjects that dropped show a green plus. | `pointsGained` in `lib/analyses/scoreTrend.ts` returns `previous − current` instead of `current − previous`. |

## SonarQube code smells (maintainability only)

Each one triggers a rule that is active in the project's quality profile ("Sonar way core" for TypeScript), so it shows up as an open issue on SonarQube Cloud.

| # | Where | Smell | Rule |
|---|---|---|---|
| 1 | `lib/format.ts`, `formatScore` | Object literal as default parameter: `options = { minimumFractionDigits: 1, maximumFractionDigits: 1 }`. | `typescript:S7737` (code smell, minor) |
| 2 | `components/KpiCard.tsx`, props | Object literal as default parameter: `= { label: "", value: "–" }`. | `typescript:S7737` (code smell, minor) |
| 3 | `lib/query.ts`, `parseFilters` | Global `parseInt` instead of `Number.parseInt`. | `typescript:S7773` (code smell, minor) |
| 4 | `lib/data.ts`, `parseScoresCsv` | Global `parseFloat` instead of `Number.parseFloat`. | `typescript:S7773` (code smell, minor) |

None of these is a SonarQube bug, vulnerability or security hotspot, and together they keep the maintainability rating at A, so the quality gate stays green.
