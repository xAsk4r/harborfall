# Phase 11 handoff (seafaring engine), branch `phase11-sea`

- Setting: `createGame({seed, mode, map})`; a map id turns the module on, in either mode. Off: no new state, same RNG, goldens unchanged.
- State: `GameState.sea` (target, ships, pirate, built, moved, home, bonus, hidden, gold, resume, academy, robbed, roadsOnly), `board.map`; phase `gold`; terrains `sea`, `gold`, `unknown` (views).
- Actions: `place_setup_ship`, `build_ship`, `move_ship`, `move_pirate`, `chase_pirate`, `pick_gold`. Save envelope v4 adds `map`; v1-v3 still load.
- Code: `src/engine/sea/`; topology from map data (`topologyFor`). Map format and validator: SPEC 15.5. Maps: `great_isle`, `scattered_keys`, `fog_reach` (target 12, 15 with expansion).
- Rules decisions: SPEC 15.4 (S1-S16). Progress cards and other expansion interactions: SPEC 15.3.

Simulation, RandomBot, seeds 1-1000 per row, 800-turn cap; 0 crashes, 0 invariant violations, 0 rejected actions:

| Map | Mode | Won | Capped | Avg turns (won) |
| --- | --- | --- | --- | --- |
| great_isle | base / expansion | 999 / 986 | 0.1% / 1.4% | 315 / 358 |
| scattered_keys | base / expansion | 971 / 903 | 2.9% / 9.7% | 404 / 446 |
| fog_reach | base / expansion | 991 / 962 | 0.9% / 3.8% | 357 / 407 |

Known gaps for Phases 12-13:
- Heuristic and lookahead bots know nothing of ships, sea, gold or fog; only RandomBot has played sea games.
- The app cannot start a sea game: no menu, ship or pirate rendering, log lines or i18n (theme colours for new terrains only).
- `scattered_keys` with expansion is close to the 10% cap; recheck after any change to that map. Map balance is untested by people.
