# Build log

What was built, with which tool, and which SonarQube issues were found and fixed.

| Date | Tool | What happened |
|---|---|---|
| 2026-12-20 | — | Repository created; SonarQube Cloud connected. |
| 2026-12-20 | Tirion | Step 1: scaffolded `intake/` (Next.js 16, TypeScript, ESLint, Vitest), test workflow, Sonar settings, `.env.example`. |
| 2026-12-20 | Tirion | Step 2: one en/zh dictionary, 中文/English switch remembered on the device, tests for matching keys and the switch. |
| 2026-12-20 | Tirion | Step 3: team-code gate (HMAC-signed httpOnly cookie, Next 16 `proxy.ts` guarding `/inbox` and `/api`), tests for right/wrong code, tampered and expired cookies. |
| 2026-12-20 | Tirion | Step 4: sender-name prompt remembered on the device (1–60 chars, cleaned up), tests; CI now also runs `next build`, which caught a type error `tsc` alone missed. |
| 2026-12-20 | Tirion | Step 5: Supabase migration (`requests`, `attachments`, status check, RLS on with no policies, private `attachments` bucket), server-only supabase-js client (accepts `sb_secret_` keys), shared types, tests. |
| 2026-12-20 | Tirion | Step 6: `GET`/`POST /api/requests` with zod checks (tested against a fake Supabase client) and the text request form in the inbox. |
| 2026-12-20 | Tirion | Step 7: attachments (type by extension, ≤10 MB, ≤5), `POST /api/uploads` signed upload URLs, browser uploads straight to Supabase Storage, attachment rows built from what storage really holds, tests. |
| 2026-12-20 | Tirion | Step 8: request list with bilingual status badges, crew notes, download links (`/api/attachments/[id]` redirects to a 60-second signed URL), refresh and reload after sending, tests. |
| 2026-12-20 | Tirion | Demo app step 1: scaffolded `demo-app/` (same stack as intake), bilingual UI with the language in a cookie and the browser language as default, CI matrix for both apps, Sonar settings, ignore generated `AGENTS.md`. |
| 2026-12-20 | Tirion | Demo app step 2: seeded generator for fictional data (8 stores × 6 categories × 365 days, 320 zh/en comments), committed CSV/JSON, data loader traced into server functions, overview KPIs, tests. |
| 2026-12-20 | Tirion | Demo app step 3: sales query page (store, category, date range, quick ranges, paged table with totals, shareable URL), tests. |
| 2026-12-20 | Tirion | Demo app step 4: analysis registry (one module + one page per analysis), dependency-free SVG line chart, sales trend page with month-over-month table, tests. |
| 2026-12-20 | Tirion | Demo app step 5: store ranking (top/bottom 3, share, half-year growth) with a dependency-free SVG bar chart, tests. |
| 2026-12-20 | Tirion | Demo app step 6: feedback themes from zh/en keyword rules (6 themes, sentiment from rating, recent complaints, unmatched count), stacked bar chart, tests. |
| 2026-12-20 | Tirion | Demo app step 7: `PLANTED.md` lists the 5 planted functional bugs and 4 planted SonarQube code smells; README explains how to add an analysis. |
| 2026-12-20 | Tirion | Intake receipt step 1: committed `0002_request_number.sql` (identity column already run in Supabase); `request_number` is read in list and create responses, never written; tests. |
| 2026-12-20 | Tirion | Intake receipt step 2: calm light-blue design in one self-hosted stylesheet (system Chinese font stack, 360 px to desktop), header with tagline, 中文/English switch and Product Creator status, card-style gate, name, form (styled attachment picker) and request list, friendly empty/loading/error states; tests. |
| 2026-12-20 | Tirion | Intake receipt step 3: receipt card (HZ-0007 number, sender, China time labelled, text, attachment names, status, what happens next) in a dialog after sending and from "View receipt" on every card, both languages; tests. |
| 2026-12-20 | Tirion | Intake receipt step 4: "Save receipt" draws the receipt as a PNG with the browser's Canvas 2D API in our own bundled code (npm registry unreachable in this run, so no library), CJK-aware wrapping, downloads `heinzel-HZ-0007.png`; in WeChat shows the image full size with "长按图片保存"; tests. |
| 2026-12-20 | SonarQube Cloud → Tirion | SonarQube found → fixed: BUG, MAJOR, rule typescript:S7727 ("Do not pass function `parsePreference` directly to `.map(…)`") at `demo-app/lib/i18n/locale.ts:36`; map also passed its index and array, so the tie-break order silently depended on map's argument list. Now passes `(part, order)` explicitly; new tests pin equal-weight Accept-Language ties to header order. Same pattern removed from `components/charts/BarChart.tsx` (`bars.map(total)`) and one test; `.map(Number)` left as is. Commit `75ac1a0`. |
| 2026-12-20 | SonarQube Cloud → Tirion | Quality gate ERROR (new duplicated lines 3.5% > 3%): the 13-line table header copied between `store-ranking/page.tsx` and `SalesTable.tsx` now comes from a shared `components/TableHead.tsx`; test added. |
| 2026-12-20 | SonarQube Cloud → Tirion | The two i18n dictionaries (290 "duplicated" lines of same-shaped string tables) are excluded from copy-paste detection only (`sonar.cpd.exclusions`), not from analysis. |
| 2026-12-20 | SonarQube Cloud → Tirion | The 4 planted code smells were invisible (their rules are not in the "Sonar way core" profile, the only active minor code-smell rules are S7737, S7773 and the security-impact S1313); reworked to 2× `typescript:S7737` and 2× `typescript:S7773`, old forms cleaned up, `PLANTED.md` lists the rule keys; the 5 functional bugs are unchanged. |
| 2026-12-20 | Tirion | Feedback link: demo-app header button "提需求 / Send feedback" and footer line open `https://www.aiyeban.com/inbox?from=<current page URL>` in the same tab; intake keeps `from` across the team-code gate and prefills "页面: <url>" / "Page: <url>" plus an empty line, only for https URLs on `demo.aiyeban.com` (others dropped), as plain text; tests for the link, the prefill and rejected hosts. |
| 2026-12-20 | Tirion | Intake request cards now show the sent time in Beijing time (`Asia/Shanghai`, same format as the receipt) labelled "北京时间" / "Beijing time" instead of the viewer's unlabelled local time; test runs in `America/New_York`. |
| 2026-12-20 | Tirion | Both apps now open in 中文 when no language is saved (the browser language no longer decides); a saved choice still wins; tests updated. |
