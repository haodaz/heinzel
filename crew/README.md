# Heinzel night crew

The agent team that works overnight on the requests the intake app collects. It runs on
[Omega](https://github.com/future-agi/omega) (`@future-agi/omega-core`): six agents in one Omega app, passing work along with
Omega's `omega_handoff` tool, under one Omega hard spend budget for the night.

| Agent | Model | Does |
|---|---|---|
| triage | Claude → Qwen → Meta → rules | classifies each new request (bug / iteration / taste / vague / question / message; something the product clearly should already have that is missing or broken, like a weekday missing from a filter, is a **bug**), confirms the product, writes a reason, asks vague requests where / what / how we know it is done (`request_messages`, `asked_by 'triage'`), sends taste to 好大壮 asking for references, sets the status; hands bugs and small iterations to the dispatcher |
| dispatcher | Claude → Qwen → Meta → rules | writes the task brief (title, what is wrong, where, expected behaviour, acceptance test, what not to touch, done when; the product by its current name and the request quoted), prepares a git worktree on `heinzel/<HZ-number>-<slug>` from `origin/main` (with the main checkout's `node_modules` cloned copy-on-write) |
| fixer | Claude Code (headless, owner's subscription) | `claude -p … --permission-mode acceptEdits --permission-prompts none`, run in the project folder, with an allowlist (read/edit, the project's npm checks, git diff/status; no commit, push, install or web). The crew then commits only that folder and pushes the branch |
| checker | Claude → Qwen → Meta → rules, + Tirion + SonarQube | runs the project's `lint`, `typecheck`, `test`; asks Tirion headless (`tirion -C <worktree> --access auto --mode ask --prompt …`) to review the diff against the brief and end with `VERDICT: PASS/FAIL`; records SonarQube's quality gate. A failed command or review can never be passed by the model. Pass → `done`; fail → back to the fixer (2 tries) → `needs_you` |
| analyst | Claude → Qwen → Meta → rules | reads **all** requests so far and the previous brief: requests grouped by underlying need with counts, who asked and verbatim quotes, what is new since last night, conflicts, 3–5 insights, 3–5 ranked recommendations for 好大壮 with evidence, effort and risk |
| reporter | Claude → Qwen → Meta → rules | the top of the bilingual morning report: headline and "for you this morning"; the report then has the insight brief, the work summary (released live / waiting for 好大壮 / failed and why / cost) and one detail per request with links |

Every agent runs down the same chain (`src/agents.ts`): **Claude** (`claude-sonnet-5-5` by default, one model per agent:
`CREW_TRIAGE_MODEL`, `CREW_DISPATCHER_MODEL`, `CREW_CHECKER_MODEL`, `CREW_ANALYST_MODEL`, `CREW_REPORTER_MODEL`), through the
official `@anthropic-ai/sdk` wrapped as an Omega model provider (`src/claude.ts`) → **Alibaba Qwen** (DashScope's
OpenAI-compatible endpoint, `qwen-plus` by default) → **Meta** `muse-ember-1.0` → the crew's **rules**. A hop whose key
is missing is left out. A hop whose call fails (API error, timeout, budget refusal) or whose answer is unusable hands
the same task to the next one; each step's log line says which model answered and why the earlier ones did not
(`by Qwen qwen-plus (fallback: Claude claude-sonnet-5-5 failed: …)`), and the night starts with one `models:` line per
agent. Every provider is inside the one hard spend budget; the report shows Meta, Claude and Qwen costs apart. A failed
call keeps its reserved maximum in the budget (the ledger cannot know whether it was billed), so the budget is never
overspent.

The triage and the dispatcher answer strictly (`src/validate.ts`): exactly one JSON object (a ```json fence is
tolerated, prose around it is not), checked against a schema (triage: `kind`, `projectId` from the registry, `small`,
`copy`, `reason`, `question` required for vague and taste; dispatcher: a title that is more than "Fix HZ-…", `problem`,
`where`, `expected`, `acceptanceTest`, `doNotTouch`, `doneWhen`). An invalid answer goes back to the same model once,
with the validation errors and the start of its answer (`retried once with the validation errors: …` in the log),
before the next model. A triage that calls a missing option an iteration ("星期筛选里没有周五") is challenged once on that
retry; a model that keeps "iteration" with its reason is believed. With no valid answer at all, the rules decide (they
count a missing option as a bug too) and the rules write the brief from the request, with the same parts.

Products are named as they call themselves now: 云溪学情雷达 / Yunxi Learning Radar (`edu-dashboard`), 云溪家校信使 / Yunxi
Parent Messenger (`notice`), 云溪课后伙伴 / Yunxi After-school Buddy (`afterschool`) (`CURRENT_NAMES` in `src/projects.ts`,
over the older names still in `projects.json`, which stay keywords for routing), in the triage and dispatcher data,
briefs, status notes and the report.

The analyst's needs are checked against the data: unknown request numbers are dropped, every request is counted once,
and counts, senders and quotes come from the requests themselves.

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
Claude: `ANTHROPIC_API_KEY` (from `CREW_INTAKE_ENV` or `crew/.env.local`), `CREW_TRIAGE_MODEL`, `CREW_DISPATCHER_MODEL`,
`CREW_CHECKER_MODEL`, `CREW_ANALYST_MODEL`, `CREW_REPORTER_MODEL` (each default `claude-sonnet-5-5`), `CREW_CLAUDE_PRICE_INPUT_PER_M` / `CREW_CLAUDE_PRICE_OUTPUT_PER_M` (assumed defaults 3 / 15:
check the Anthropic console; until both prices are set, the report says its cost is at assumed prices),
`CREW_CLAUDE_TIMEOUT_SEC`. Dry runs and `--fake-model` never call Claude.
Qwen: `DASHSCOPE_API_KEY` and `DASHSCOPE_BASE_URL` (default `https://dashscope.aliyuncs.com/compatible-mode/v1`), from
`CREW_INTAKE_ENV` or `crew/.env.local`; `QWEN_MODEL` (default `qwen-plus`); `CREW_QWEN_PRICE_INPUT_PER_M` /
`CREW_QWEN_PRICE_OUTPUT_PER_M` (assumed defaults 0.4 / 1.2: check the DashScope console). Dry runs never call Qwen.
Supabase: `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are read (not copied) from `CREW_INTAKE_ENV`
(default `/Users/aisandbox/Documents/heinzel/intake/.env.local`). Secrets are never logged.

Before `0003_accounts_and_threads.sql` runs, follow-up questions go into the status note. Before `0005_crew.sql`
runs, crew state lives in `crew/state/crew-state.json`, and `fixing` / `checking` are written as `in_progress`.
Before `0006_notifications.sql` runs, notifications and `crew_release` are skipped (the log says so).
