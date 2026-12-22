# Phase 12 handoff (seafaring bots), branch `phase12-bots`

- Config: `DEFAULT_WEIGHTS.sea` (`src/bots/heuristic/weights.ts`), hard override in `LEVELS.hard` (`src/bots/levels.ts`), lookahead `DEFAULT_EVAL.sea` (`src/bots/lookahead/evaluate.ts`); planner `heuristic/sea.ts`; SPEC 16. No engine change; module-off decisions unchanged.
- Run: `npm run bench -- --map ID --mode base|expansion --matchup a,b,c,d --games 500 --seed 1`. Table: code at `ede797f`, 500 games per row, seeds 1-500, seats rotated, 800-turn cap.

| Map, mode | normal vs 3 easy (>=45%) | hard vs 3 normal (>=35%) | 4 normal: capped / winner on 2nd island (<=3% / >=70%) | median turns, 4 normal |
| --- | --- | --- | --- | --- |
| great_isle base | 75.8 | 35.8 | 0.0 / 100 | 67 |
| great_isle expansion | 59.8 | 61.2 | 0.0 / 96.8 | 95 |
| scattered_keys base | 65.0 | **28.0 FAIL** | 0.0 / 100 | 64 |
| scattered_keys expansion | 57.2 | 41.2 | 0.0 / 99.4 | 82 |
| fog_reach base | 75.6 | 36.0 | 0.0 / 98.6 | 79 |
| fog_reach expansion | 57.0 | 64.0 | 0.0 / 80.8 | 98 |

- Pass: 0 illegal actions and 0 engine errors in all rows; p95 on an idle PC (8 games per row) easy <= 7.6 ms, normal <= 2.7 ms, hard <= 40.9 ms. One miss: the bold cell. great_isle and fog_reach base hard pass by about 1 point.
- Not a blind test: seed 1 was run on earlier versions too, and hard's per-mode settings were picked after seeing it (not retuned since).
- Victory targets: keep 12 (15 with expansion). Medians are within about 12% of the module-off game (72 base, 90 expansion turns).
- Weak: fixed maps and deterministic bots repeat openings (4-normal seat shares 2-51%); hard looks one ply ahead, never looks ahead at ship moves, and swings on small weight changes.
- Older issue, not fixed: the base-game heuristic cuts a scan at a 30 ms clock budget, so its determinism test can fail on a heavily loaded PC (seen once).
