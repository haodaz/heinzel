# Planted problems

The notices app (云溪家校信使 / Yunxi Parent Messenger) contains these problems on purpose, so the night crew has real
work to find and fix. The tests do not cover the functional bugs, so they pass while the bugs are still in place.
When you fix one, add a test that would have caught it.

The product rework (landing page at `/`, the overview moved to `/overview`, "一键整理 / Tidy up" in `lib/tidy.ts`, the
chase list in `lib/chase.ts` and `components/ChasePanel.tsx`) added no planted problems and moved none of the code
below: every file and function named here is where it was. The chase list counts unread parents per class, which is
correct; bug 3 is only in the 阅读率 / Read rate column above it.

## Functional bugs

| # | Where | What a teacher or parent sees | Cause |
|---|---|---|---|
| 1 | 家长端 / Parents, a class's notices | Parents also see notices the teacher only saved as a draft (e.g. 云溪湖畔小学 三年级1班's "图书漂流活动"), and are asked to confirm them, although they were never sent. The teachers' list marks them 草稿. | `noticesForClass` in `lib/notices.ts` filters by class only and never checks `status === "sent"`. |
| 2 | Every notice date (教师端 list, 家长端, notice page) | A notice sent before 08:00 Beijing time shows the previous day: 云溪第一小学's "期末考试安排", sent on 2026-12-09 at 07:15, shows "2026-12-08 07:15". The time is right, only the date is a day early. | `formatNoticeDate` in `lib/format.ts` takes the date from `toISOString()` (UTC) and only the time from the Asia/Shanghai formatter. |
| 3 | 已读回执 / Read receipts, 阅读率 column | The per-class read rate is far too high and often over 100% (40 parents, 30 read shows 300%); only the 合计 / Total row is right. | `readRows` in `lib/notices.ts` divides the read count by the unread count instead of by the class's parents. |
| 4 | Notice page in 中文 | The attachment line is labelled "Attachment" in English while every other label is Chinese. | `app/notices/[id]/page.tsx` writes the label as plain text instead of a dictionary string. |

## SonarQube code smells (maintainability only)

Each one triggers a rule that is active in the project's quality profile ("Sonar way core" for TypeScript), so it
shows up as an open issue on SonarQube Cloud.

| # | Where | Smell | Rule |
|---|---|---|---|
| 1 | `lib/format.ts`, `formatPercent` | Object literal as default parameter: `options = { maximumFractionDigits: 0 }`. | `typescript:S7737` (code smell, minor) |
| 2 | `lib/filters.ts`, `parseTeacherFilters` | Global `parseInt` instead of `Number.parseInt`. | `typescript:S7773` (code smell, minor) |

None of these is a SonarQube bug, vulnerability or security hotspot, and they keep the maintainability rating at
A, so the quality gate stays green.
