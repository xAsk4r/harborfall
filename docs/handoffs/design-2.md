# Design overhaul, Phase 2 handoff (branch `design-overhaul`)

- Every screen of both modes is rebuilt on direction A. `src/engine` and `src/bots` did not change, no new dependency. The branch is on GitHub as a backup; nothing was merged or published.
- Where to change what: `docs/design/DESIGN.md` section 2. Behaviour: `docs/SPEC.md` section 18 and "tabletop mode". Before/after: `docs/design/after/`.
- One source of style: `src/render/theme.ts` writes the CSS variables into the page before the first paint. `tests/ui/colours.test.ts` fails on a colour anywhere else except the three files that paint missing art.
- Shared by both modes: `parts.ts` (button, seal, dice, raid track), `modal.ts`, `cards.ts` (registry of all faces, with an unset `physical` field for Phase 4), `icons.ts`, `panels.ts` (which panels, where, how they start).
- Bot game: `hud.ts` with `actions.ts` (tiles, price, reason), `hand.ts`, `tiles.ts`, `players.ts`, `raid.ts`. Table mode: `src/ui/table/` changes the page in place (`keyed()` in `dom.ts`), so Phase 3 can animate it.
- Board: rolled land keeps a bright rim and other land is dimmed until the turn ends, in both modes. The camera keeps the island clear of every panel (`hud.insets()`, four sides).
- For Phase 3: old animations still run (`motion.css`, `juice.ts`, `moments.ts`), only class names and colours changed. The parity table in `docs/design/screens.md` says what is still still: the turning card, the landing ship and the moving ring of table mode.
- Pictures and checks of every screen at four sizes: `e2e/design.spec.ts`, `e2e/design-game.spec.ts`, rules in `e2e/looks.ts` (overlap, clipping, 44 px, 12 px text, contrast, main action visible). They write to `docs/screenshots/design/`, outside git.
- e2e stages play bot games without the bots' clock (`unhurried`), or a busy computer would reach another game.
- **The owner asked for few tests: the browser suites make the computer heavy.** While working, run only the test you touched, with one worker. The full suites once at the end, after telling the owner.
- `--good` is now `#28703d` (was `#2f7d46`): 4.8:1 on parchment instead of 4.0.
- Waiting for the owner: the texts at the end of DESIGN section 12.
- Not tested on a real phone or tablet.
- Results of 2026-12-25: lint, typecheck and 409 unit tests pass; engine lines 99.3 %. All e2e specs passed, eleven full games to the end included. With many workers a few ran out of time or lost their browser and passed when run again; the two `perf` specs pass only alone. After the last change (notice, choice strip) only the looks that show it and the unit tests of `ui` and `render` were run again.
- Frames over 16.7 ms, run alone: 0.83 % with raids, 1.47 % at sea (0.65 % and 1.28 % before, limit 5 %). Lighthouse was not measured again.
- Island with harbors at 1366x768: at least 65 % of the height in every game, checked by the spec; 60 % on a tablet, where the buttons need two rows.
- Changed old tests: e2e `helpers` (seed under advanced options, exchange as a tab), `art`, `sea`, `qa`, `qa-expansion`, and the stages (`unhurried`). No old unit test changed; `actions`, `cards`, `colours`, `panels` and `theme` are new, `table-model` gained cases. **`art` is looser:** a base game now loads `expansion.webp` (173 kB), because the menu island shows knights.
