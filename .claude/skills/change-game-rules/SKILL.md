---
name: change-game-rules
description: Use when changing Skilltree XP values, level curve, streak or freeze rules, daily quests, next-step ranking, exam pace, or adding a field to saved data.
---

# Change game rules or saved data

## Rules (`src/core/`)
1. Find the rule: `rg -n "<name>" agent-index/generated/files.md`. Constants live at the top of
   `xp.ts` (TYPE_MULT, DAILY_CAP_MINUTES, bonuses), `streak.ts` (STREAK_MIN_MINUTES, FREEZE_EVERY), `quests.ts` (QUEST_XP).
2. Write or change the Vitest test first (`tests/core/<module>.test.ts`, fixtures in `tests/core/fixtures.ts`),
   run it to see it fail, then change the code.
3. Keep anti-farming intact: confidence changes give no XP; daily per-type cap; backfill never feeds streaks;
   quest XP capped per day across tracks (`MAX_QUESTS_XP_PER_DAY`); trophies count each earned pack once.
4. Everything is derived from the log, so a rule change re-scores history. Tell the user their totals will change.

## Saved data (`AppData`)
1. Add the field to `src/core/types.ts`.
2. Give it a default in `defaultData()` and fill it in `migrate()` so old `data.json` files still load
   (`migrate` must never throw on a missing optional field).
3. Breaking shape change only: bump `schemaVersion` and convert in `migrate`. Add a test with an old-shape object.
4. New mutation: add an `Action` variant + reducer case in `data.ts`, a test in `tests/core/data.test.ts`.
5. `npm test`, `npx tsc --noEmit`, `npm run index`.
