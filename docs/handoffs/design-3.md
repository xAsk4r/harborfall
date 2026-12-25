# Design overhaul, Phase 3 handoff (branch `design-overhaul`)

- Both modes move by one language: pieces have weight, cards are paper, the sea is calm, brass marks whose turn it is. Rules, moments and files: `docs/ANIMATIONS.md`. Parity, row by row with reasons: `docs/design/screens.md`, "Motion of the shared elements".
- One set of times, curves and distances: `src/render/motion.ts`, read by the board and, as `--ms-*`, `--ease-*`, `--go-*`, by the page. `tests/render/motion-set.test.ts` fails on such a number anywhere else.
- Screens change through `goTo()` in `src/ui/screens.ts` (view transitions, 400 ms, a fade where a browser has none). A new game opens in 1.6 s, one tap ends it (`openings.ts`, `render/opening.ts`).
- Table mode: dice thrown over the map from the place on turn, a ring that travels to the next place, a ribbon that faces the player, card backs dealt to the seats that receive one, the landing longship, private screens that turn over and are covered before they close (`table/dice.ts`, `moments.ts`, `paper.ts`, `cues.ts`).
- Nothing tells a roll before the dice lie still, now in the bot game too: its panels wait for the board.
- Not changed: `src/engine`, `src/bots`, dependencies. No sound files; table mode emits the same ids (`window.__sfx` with `?dev=1`).
- Roll: 1590 ms until the board answers and 900 ms at the table, as in Phase 1.
- Frames over 16.7 ms, each run alone (limit 5 %): raids 0.57 %, sea 1.78 %, table of six 0.33 % at 1366x768 and 3.77 % at 1920x1080. The last was 10.7 % until the light, the map and the sea became whole layers; read "Notes for changes" before animating anything large.
- Frames of every moment: `docs/design/motion/*.jpg`, made by `docs/design/tools/motion.spec.ts` with a stopped clock.
- New specs: `e2e/table-motion.spec.ts`, `e2e/perf-table.spec.ts`; new cases in `e2e/motion.spec.ts`.
- Results of 2026-12-25: lint, texts, typecheck and 422 unit tests pass, 98.4 % of engine lines covered. The one full browser run (code of `c2d429a`): 151 passed, one failed (a name of six players cut at 1536x730), fixed since. After the last changes only the table looks, `motion`, `table-motion` and `table` were run again: 42 passed. The four frame-time runs passed before those changes.
- The first download grew from 303 to 319 kB of JavaScript (before gzip). Lighthouse was not measured.
- Fast speed is one value now, 2.2 times for page and board (the page was 2 times).
- Two new texts, end of DESIGN section 12: approved by the owner on 2026-12-25, with those of Phase 2.
- Open: no real phone, tablet or 4K screen was tried; at 1920x1080 the worst single frames take about 50 ms, when a roll begins or a dialog opens. The bot game's panels still do not grow on big screens (Phase 2).
- Standing rules of the owner: table mode first (laptop and big screen, then iPad, then phone); few tests, one worker; no push and no merge without asking.
