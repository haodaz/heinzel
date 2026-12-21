# Heinzel night crew

The agent team that works overnight on the requests the intake app collects. It runs on
[Omega](https://github.com/future-agi/omega) (`@future-agi/omega-core`): six agents in one Omega app, passing work along with
Omega's `omega_handoff` tool, under one Omega hard spend budget for the night.

| Agent | Model | Does |
|---|---|---|
| triage | Meta `muse-ember-1.0` | classifies each new request (bug / iteration / taste / vague / question / message), confirms the product, writes a reason, asks vague requests where / what / how we know it is done (`request_messages`, `asked_by 'triage'`), sends taste to 好大壮 asking for references, sets the status; hands bugs and small iterations to the dispatcher |
| dispatcher | Meta | writes the task brief, prepares a git worktree on `heinzel/<HZ-number>-<slug>` from `origin/main` (with the main checkout's `node_modules` cloned copy-on-write) |
| fixer | Claude Code (headless, owner's subscription) | `claude -p … --permission-mode acceptEdits --permission-prompts none`, run in the project folder, with an allowlist (read/edit, the project's npm checks, git diff/status; no commit, push, install or web). The crew then commits only that folder and pushes the branch |
| checker | Meta + Tirion + SonarQube | runs the project's `lint`, `typecheck`, `test`; asks Tirion headless (`tirion -C <worktree> --access auto --mode ask --prompt …`) to review the diff against the brief and end with `VERDICT: PASS/FAIL`; records SonarQube's quality gate. A failed command or review can never be passed by the model. Pass → `done`; fail → back to the fixer (2 tries) → `needs_you` |
| analyst | Meta | reads **all** requests so far: themes with counts, who asked, quotes, signals, conflicts, insights, ranked recommendations with evidence and effort |
| reporter | Meta | the bilingual morning report: insight brief, work summary (done / needs you / failed and why / cost), one detail per request with branch, compare URL and preview |

SonarQube: branch and PR analysis is not on the free plan, so the checker records the branch's gate when it exists
and otherwise main's gate. **Sonar on main after merge is the final gate**, and the log says so.

## Release tiers (`release-policy.json`)

After a passing check the checker decides, per project, from `crew/release-policy.json` (the owner edits it):

- **auto**: a bug or copy/translation fix in a demo product (`edu-dashboard`, `notice`, `afterschool`) that passed
  lint, typecheck, tests and the Tirion review, the checker is sure about, with at most 3 files and 80 changed
  lines, all inside the project folder. The crew merges the branch into `main` (`git merge --no-ff`, push over the
  existing remote; Vercel deploys production), the request becomes `done` with `crew_release.state = released`.
  Then SonarQube on main: the quality gate of the analysis of exactly the merge commit (up to 3 looks of
  `CREW_SONAR_WAIT_MIN`). Gate not OK → `git revert -m 1 <merge>`, push, the request goes to `needs_you` with
  Sonar's reason. No analysis at all → the release stays, marked unverified.
- **approve**: everything else (features, taste, anything in `heinzel` / `intake/` / `crew/`, bigger diffs, an
  unsure checker): stays on its branch with the preview and compare links, status `needs_you`.

Every decision and its reasons are in the `decide` step of `crew_steps`, in `requests.crew_release` (for intake's
NPC lines) and in the morning report. Preview links follow Vercel: `https://<vercel project>-git-<branch slug>-elodie1.vercel.app`,
shortened with Vercel's hash suffix when the label is over 63 characters.

## Notifications

The crew writes a `notifications` row (migration 0006) when a request is triaged with a question, the fix starts,
a preview is ready for approval, it is released, it goes to 好大壮, it fails, it is reverted, or 好大壮 answers in its
thread (`request_messages` with `asked_by 'owner'`). Each has bilingual title and body and the live / preview link.
Ids come from (request, event), so a restart never sends one twice.

## Commands

```bash
npm install
npm run night                    # 6 hours (CREW_HOURS), checks the inbox every 5 min (CREW_POLL_MINUTES), then the report
npm run night -- --once          # do what is there now, write the report, stop
npm run night -- --hours 2 --budget 1.5
npm run status                   # progress of the latest run, unfinished steps, last log lines
npm run night -- --dry-run --once --fresh   # fake model + pretend tools + sample requests in crew/state/
npm run status -- --dry-run
npm run night -- --fake-model    # real Supabase and tools, fake model (until the Meta key exists)
npm run lint && npm run typecheck && npm test
```

Run log: `crew/logs/<night>.log` (one line per event: time, agent, request, what happened, cost so far), and
the same lines as `crew_steps` rows. Morning report: `crew/logs/<night>-report.md` and `crew_reports`.

## Saving progress and resuming

Every step (triage, brief, worktree, fix *n*, push *n*, check *n*, analyst, report) writes its `crew_steps` row
as `started` before the work and as `done` after it, before the next step begins. A restart reopens the run that
is still `running`, skips `done` steps, and runs the one `started` step again at the same request and step. The
spend so far comes from the rows, so a restart cannot spend the night's budget twice. Repeating a step is safe:
messages are posted only once, the worktree is reused, and commits happen only when something changed.
`tests/resume.test.ts` kills the night at all three checkpoints of every step (128 kills) and checks the end
state matches an unbroken night.

### The pull-the-plug demo

```bash
cd crew
CREW_FAKE_DELAY_MS=400 npm run night -- --dry-run --once --fresh   # slow fake model, so you can watch
# after a few log lines, kill it hard from another terminal:  kill -9 <pid printed at the start>  (or close the terminal)
npm run status -- --dry-run      # "unfinished: HZ-0102 fix try 1 since …"
CREW_FAKE_DELAY_MS=400 npm run night -- --dry-run --once           # "resuming run …", "resuming fix (try 1)", then carries on
```

For the real thing, leave out `--dry-run` (and `--fresh`) once the Meta key is set and migration 0005 has run.

## Configuration

`crew/.env.local` (git-ignored; names in `.env.example`): `META_API_KEY`, optional `META_BASE_URL`, `META_MODEL`,
prices for the budget (`META_PRICE_INPUT_PER_M`, `META_PRICE_OUTPUT_PER_M`: assumed values, set Meta's real ones),
`CREW_BUDGET_USD` (default 3), `CREW_HOURS`, `CREW_POLL_MINUTES`, timeouts, `CREW_PREVIEW_PATTERN`.
Supabase: `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are read (not copied) from `CREW_INTAKE_ENV`
(default `/Users/aisandbox/Documents/heinzel/intake/.env.local`). Secrets are never logged.

Before `0003_accounts_and_threads.sql` runs, follow-up questions go into the status note. Before `0005_crew.sql`
runs, crew state lives in `crew/state/crew-state.json`, and `fixing` / `checking` are written as `in_progress`.
Before `0006_notifications.sql` runs, notifications and `crew_release` are skipped (the log says so).
