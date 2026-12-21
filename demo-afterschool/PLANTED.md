# Planted problems

The sign-up app contains these problems on purpose, so the night crew has real work to find and fix.
The tests do not cover the functional bugs, so they pass while the bugs are still in place.
When you fix one, add a test that would have caught it.

## Functional bugs

| # | Where | What a parent sees | Cause |
|---|---|---|---|
| 1 | 课程 / Courses, seats left | Three over-booked slots show a negative count ("剩 -2 个名额" for 云溪第一小学's 班级合唱 on Thursday) and still offer 报名 / Sign up, although they are full. | `seatsLeft` in `lib/courses.ts` does not stop at 0, and `canSignUp` tests `!== 0` instead of `> 0`. |
| 2 | 课程 / Courses, 星期 / weekday filter | Friday (周五) is missing from the weekday filter, and `?weekday=5` is ignored, so Friday courses cannot be picked out. | `weekdayOptions` in `lib/courses.ts` builds 4 days (`length: 4`) instead of 5. |
| 3 | 课程 / Courses, 年级 / grade filter | Choosing the last grade of a course's range hides it: a course for 四–六年级 does not show for 六年级 (and nothing for 九年级 shows at all). | `isForGrade` in `lib/courses.ts` uses `grade < course.grades[1]`; the upper bound should be included. |
| 4 | 我的报名 / My sign-ups, 取消报名 | With two or more sign-ups, Cancel on one row can remove a different sign-up: the list is shown by weekday, but the button removes by position in the stored order. | `MySignups` passes the index in the sorted list to `cancelSignup`, which removes that index from the unsorted stored list. |

帮我配课 / Match me (`lib/match.ts`) reuses `isForGrade`, `seatsLeft`, `canSignUp` and `weekdayOptions` from
`lib/courses.ts` on purpose, so bugs 1–3 show there too and go away with the same fix: an over-booked slot can be
suggested with "还剩 -2 个名额" in its reason (e.g. 班级合唱 at 云溪第一小学 for 一–三年级, Thursday), Friday is missing
from the free-weekday chips and `?day=5` is ignored, and a child in a course's last grade does not get it suggested.
The Match me tests stay clear of these cases.

## SonarQube code smells (maintainability only)

Each one triggers a rule that is active in the project's quality profile ("Sonar way core" for TypeScript), so it
shows up as an open issue on SonarQube Cloud.

| # | Where | Smell | Rule |
|---|---|---|---|
| 1 | `lib/courses.ts`, `slotLabel` | Object literal as default parameter: `options = { separator: "–" }`. | `typescript:S7737` (code smell, minor) |
| 2 | `lib/courses.ts`, `parseCourseFilters` | Global `parseInt` instead of `Number.parseInt`. | `typescript:S7773` (code smell, minor) |

None of these is a SonarQube bug, vulnerability or security hotspot, and they keep the maintainability rating at
A, so the quality gate stays green.
