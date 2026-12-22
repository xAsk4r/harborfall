# Phase 12 handoff (seafaring bots), branch `phase12-bots`

- Config: `DEFAULT_WEIGHTS.sea` (`src/bots/heuristic/weights.ts`), hard override in `LEVELS.hard` (`src/bots/levels.ts`), lookahead `DEFAULT_EVAL.sea` (`src/bots/lookahead/evaluate.ts`); code `heuristic/sea.ts`; SPEC 16. No engine change; module-off goldens pass.
- Run: `npm run bench -- --map ID --mode base|expansion --matchup a,b,c,d --games 500 --seed 1`. Table: 500 games per row, seeds 1-500, seats rotated, 800-turn cap.

| Map, mode | normal vs 3 easy (>=45%) | hard vs 3 normal (>=35%) | 4 normal: capped / winner on 2nd island (<=3% / >=70%) | median turns |
| --- | --- | --- | --- | --- |
| great_isle base | 62.6 | 45.6 | 0.0 / 99.2 | 75 |
| great_isle expansion | 49.0 | 65.6 | 0.0 / 89.4 | 109 |
| scattered_keys base | 62.6 | **30.8 FAIL** | 0.0 / 100 | 67 |
| scattered_keys expansion | 49.2 | 44.2 | 0.0 / 95.8 | 90 |
| fog_reach base | 62.2 | 42.0 | 0.0 / 89.8 | 101 |
| fog_reach expansion | 47.8 | 59.4 | 0.0 / 75.6 | 117 |

- Pass: 0 illegal actions in all rows; p95 on an idle PC (8 games per row) easy <= 3.8 ms, normal <= 1.0 ms, hard <= 27.1 ms. One miss: the bold cell.
- Hard rows are not a blind test: per mode, the better of two settings already seen on seed 1 was kept. Same settings on tuning seeds: base 41/29/46 (200 games, seed 900000), expansion 55/32/56 (100 games, seed 800000).
- Targets (not changed; module off takes 72 turns base, 90 expansion): try great_isle 12/14, scattered_keys 12/15, fog_reach 11/14 (the two fog_reach modes and great_isle expansion run 21-40% longer).
- Weak: on fog_reach without expansion the bots never explore (0 hexes revealed in 50 four-normal games; 2.1 per game with expansion).
- Weak: fixed maps and deterministic bots repeat the same opening, so 4-normal seat shares run from 1% to 62%; hard is one ply deep and swings by 10+ points on small weight changes; the pirate moves under once a game.
