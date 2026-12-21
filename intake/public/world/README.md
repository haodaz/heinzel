# Workshop art

- `sprites/<id>.png` + `sprites/<id>.json` — character sheets in Life RPG's format (`frames` + `meta.frameTags`,
  128 × 104 frames, clips `Idle_<dir>` / `Run_<dir>` for F, FS, S, BS, B; left is the side views mirrored). Ids:
  triage, fixer, checker, analyst, reporter, creator, visitor_1 … visitor_4.
- `portraits/<role>.png` — half-body cut-outs for the dialogue box (triage, fixer, checker, analyst, reporter, creator).
- `card.png` — the request card.

Every path is listed in `lib/world/manifest.ts`; `tests/world/manifest.test.ts` checks each file is here.
