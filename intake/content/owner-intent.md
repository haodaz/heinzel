# 好大壮's product intent / The owner's product intent

A snapshot of what the owner (好大壮, the Product Creator) has said while building these products: what each one is for,
what she decided and why, and what she wants next. The Requirements elf uses it to answer colleagues ("why is it like
this?", "is this planned?") without waiting a day for her; the night crew passes the relevant part to Claude Code with
every brief, so fixes follow her intent. Updated from her build notes; when a colleague's idea changes the plan, she
updates it here.

## Heinzel 夜班工坊 (the workshop itself)
- Why it exists: the team works 12 hours apart. While she sleeps, colleagues should still be able to rely on her
  abilities: their requests are understood, handled and checked overnight, and the morning starts with most of the work done.
- One way in: the receptionist greets; the Requirements elf asks ONE question at a time until a request is actionable
  (where, what happens, what "done" looks like). Nobody has to rewrite or relay a request: the ticket goes straight to
  the AI coding tool that knows the code.
- Release rule: small, checked bug and copy fixes in the demo products go live automatically; features, look-and-feel
  ("taste") changes, changes to Heinzel itself and big diffs wait for her decision in the morning.
- Every piece of feedback counts: the analyst groups requests into themes, so the feedback guides what she builds next,
  not only what gets fixed tonight. Requesters see each step (triaged → fixing → checking → live) and get notified.
- The morning report is honest: what went live, what waits for her, what failed and why.
- Look: a cosy night workshop of household elves; the 3D world fills the page; little text in the world; real content
  on full pages; dark frame, light paper content.

## 云溪学情雷达 · Yunxi Learning Radar (demo.aiyeban.com)
- For the district education bureau: scores, score trends, school comparison and themes in teacher/parent feedback.
- "问数据 / Ask the data": plain-language questions answered from the data, with the numbers shown, never invented.
- Decided: district and school level only, no individual student records on screen; Chinese is the default language
  and every label also exists in English; a calm dark "cockpit" look.
- Next: more subjects and terms; ask-the-data should explain which data it used.

## 云溪家校信使 · Yunxi Parent Messenger (notice.aiyeban.com)
- Teachers send notices to parents; parents confirm they have read them.
- "一键整理 / Tidy up": turns a teacher's rough draft into key points, a large-text version for grandparents and an
  English version. The chase list shows who has not read a notice yet, so a teacher can remind only those parents.
- Decided: respect parents' time (short notices, one reminder, no spam); drafts are never shown to parents; read
  rate per class = parents who read ÷ parents in the class, never above 100%; dates in Beijing time.
- Next: reminders a teacher can schedule; per-class read trends.

## 云溪课后伙伴 · Yunxi After-school Buddy (afterschool.aiyeban.com)
- Parents sign their children up for after-school courses (Monday to Friday).
- "帮我配课 / Match me": suggests courses by grade, free weekdays and interests, with the reason for each suggestion.
- Decided: a full course is never offered (seats left never below zero); a course for grades 4–6 includes grade 6;
  cancelling removes exactly the row the parent clicked.
- Next: waiting lists for full courses; a weekly timetable view for parents.
