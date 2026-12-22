# Heinzel · the night workshop

> In the old Cologne legend, the *Heinzelmännchen* came out at night and finished the town's work while everyone slept.
> **When you wake up, most of the work is done.**

Heinzel is a night crew of AI agents for an owner whose team works while she sleeps (here: 12 hours apart, China and
London). During the day, teammates walk into a small 3D workshop and bring requests to a **Requirements elf** that asks
one question at a time until the request is actionable, explains the owner's earlier product decisions from memory, and
writes a ticket in the teammate's own words. Overnight, six agents on **Omega** triage each request, hand it to
**Claude Code** to fix on its own branch, check the result with lint, typecheck, tests and a **Tirion** review, release
small checked fixes and let **SonarQube** re-check main (reverting if it turns red), and write an honest morning report.
Features, look-and-feel changes and big diffs wait for the owner.

Built for **Night Shift** (WeMakeDevs × Sonar × Future AGI, December 2026) with [Tirion](https://tirioncode.com) and
[Omega](https://github.com/future-agi/omega).

## For the judges

| What | Where |
|---|---|
| Demo video (≤ 3 min) | https://youtu.be/IQ-n-Gu2JG8 |
| Live workshop (invite code needed) | https://www.aiyeban.com |
| Demo products the crew works on (fictional data) | [Learning Radar](https://demo.aiyeban.com) · [Parent Messenger](https://notice.aiyeban.com) · [After-school Buddy](https://afterschool.aiyeban.com) |
| SonarQube Cloud (quality gate: passed) | https://sonarcloud.io/summary/overall?id=haodaz_heinzel |
| 6-hour unattended run log (2026-12-22 01:00–07:01 UTC) | [runs/2026-12-22-night-run.log](runs/2026-12-22-night-run.log) · [its morning report](runs/2026-12-22-morning-report.md) |
| Pull-the-plug test (real, on the live crew) | [runs/pull-the-plug-2026-12-22.txt](runs/pull-the-plug-2026-12-22.txt): `kill -9` during HZ-0008's check → restart resumes at the check, 0 repeated steps, then auto-released |
| Second shift (5 h, live requests from teammates) | [runs/2026-12-22-second-shift.log](runs/2026-12-22-second-shift.log) · [report](runs/2026-12-22-second-shift-report.md) |
| How it was built (Tirion sessions, Sonar found → fixed, every decision) | [BUILD-LOG.md](BUILD-LOG.md) |

## How it works

```
 daytime (teammates)                         night (Omega app, one hard spend budget)
 ───────────────────                         ─────────────────────────────────────────────────────────────
 3D workshop → receptionist  ─┐              triage ─► dispatcher ─► fixer ─► checker ─► release, or wait
 Requirements elf (Claude →   │  Supabase    (kind,    (brief +      (Claude  (lint, typecheck,  for the owner
   Qwen → rules): one question├──requests──► product)  owner intent  Code,    tests, Tirion       │
   at a time, owner's intent, │                        + requester   own      review; 2 tries)  SonarQube on main
   ticket → receipt → progress┘                        words)        branch)                    → revert if red
                                             analyst (themes across all feedback) ─► reporter (morning report)
 every step is saved in crew_steps: kill the process at any point and it resumes at the unfinished step
```

- **Agents and hand-offs**: six agents in one Omega app (`crew/src`), passing work with Omega's `omega_handoff`.
  Models, fallbacks and validation: [crew/README.md](crew/README.md).
- **Progress saved, no repeated work**: each step is written to Supabase (`crew_runs`, `crew_steps`, `crew_reports`)
  when it starts and when it ends; on restart the crew reads the unfinished step and continues there.
- **Tools that check the work**: the checker runs the project's own checks and asks Tirion headless to review the diff
  against the brief (`VERDICT: PASS/FAIL`); a failed command or review can never be passed by a model. After a release
  the crew waits for SonarQube's quality gate on main and reverts the merge if it fails.
- **Release rule**: [crew/release-policy.json](crew/release-policy.json). Small bug and copy fixes in the demo products
  (at most 3 files and 80 lines, every check passed) go live automatically; everything else waits for the owner.
- **Owner's intent**: [intake/content/owner-intent.md](intake/content/owner-intent.md) says what each product is for and
  what was decided. The Requirements elf answers "why is it like this?" from it; the dispatcher puts the matching part
  and the requester's own words into every brief for Claude Code.
- **Honest reports**: the morning report says what went live, what waits for the owner, what failed and why, and the cost.

## Repository

| Folder | What |
|---|---|
| `intake/` | Next.js app at www.aiyeban.com: 3D workshop (three.js), Requirements elf (`/desk`), my requests, board, reports, projects, owner page |
| `crew/` | the Omega night crew: `node src/cli.ts night [--hours N] [--once] [--dry-run]`, `node src/cli.ts status` |
| `demo-app/`, `demo-notice/`, `demo-afterschool/` | three fictional education products with planted bugs and code smells (`PLANTED.md` in each) |
| `runs/` | run logs, the pull-the-plug record, morning reports |
| `docs/` | art references |

Run locally: Node ≥ 22.18. In `intake/` and `crew/`, copy `.env.example` to a git-ignored `.env.local` and fill it in,
then `npm ci && npm test`.

## AI tools used besides Tirion

| Tool | Used for |
|---|---|
| Claude Code (Anthropic) | the crew's fixer (headless, one worktree per request); also the owner's assistant that wrote Tirion's prompts, checked each run in the browser and fixed small things by hand (see BUILD-LOG) |
| Claude Sonnet (`claude-sonnet-5-5`, Anthropic API) | the Requirements elf on `/desk`; first choice for every crew agent (triage, dispatcher, checker summary, analyst, reporter) |
| Qwen (`qwen-plus`, Alibaba DashScope) | fallback for the Requirements elf and the crew agents |
| Meta Muse Ember (`muse-ember-1.0`) | last model fallback for the crew agents (demo data only) |
| Google Gemini (image and video models) | pixel-art characters, portraits and props for the workshop; the illustrated scenes in the demo video |
| OpenAI `gpt-4o-mini-tts` | the demo video's voice-over |

## Honest notes

- All product data and requests in the demo are fictional; teammates tested with demo content only.
- Requests can be processed by AI models (Claude, Qwen; Meta as a last fallback).
- One fix in the second shift (HZ-0012) was incomplete: the Tirion review caught that a full course could still be
  signed up for from the sign-up page; the report said so, and the gap was fixed the next morning (see BUILD-LOG).

## License

MIT
