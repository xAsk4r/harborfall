# Baseline before the design overhaul

Measured on 2026-12-25 on branch `design-overhaul`, which starts at `phone-close` (`f19e4fd`). No file under `src/` differs from that commit.

## Checks

| Check               | Result                                                                                              |
| ------------------- | --------------------------------------------------------------------------------------------------- |
| `npm run lint`      | passes                                                                                              |
| `npm run typecheck` | passes                                                                                              |
| `npm run coverage`  | 38 files, 380 tests, all pass. Statements 94.83 %, branches 91.84 %, functions 99.2 %, lines 98.4 % |
| `npm run build`     | passes. `index` 224.40 kB (73.65 kB gzip), `game` 446.75 kB (142.95 kB gzip)                        |

## Lighthouse

Lighthouse 12.8.2, headless Chrome, default mobile profile, `vite preview` of the production build, three runs each. The table gives medians.

| Page           | Address                 | Performance (runs) | Accessibility | FCP    | LCP    | TBT    | CLS   |
| -------------- | ----------------------- | ------------------ | ------------- | ------ | ------ | ------ | ----- |
| Menu           | `/`                     | 99 (99, 99, 99)    | 100           | 1.66 s | 1.70 s | 28 ms  | 0.002 |
| Base game      | `/?demo`                | 89 (89, 89, 88)    | 100           | 1.36 s | 1.36 s | 448 ms | 0.018 |
| Expansion game | `/?demo&mode=expansion` | 72 (75, 72, 72)    | 100           | 1.36 s | 4.14 s | 540 ms | 0.062 |
| Sea game       | `/?demo&map=great_isle` | 84 (84, 84, 85)    | 100           | 1.36 s | 1.36 s | 588 ms | 0.054 |

Other programs used the processor at the start of the measurement. The runs of each page still agree within 3 points.

## Frame time

The two end-to-end specs in `e2e/` run for 30 seconds each. The limit is 5 % of frames over 16.7 ms.

| Spec                     | Frames | Over 16.7 ms | Average | 95th percentile |
| ------------------------ | ------ | ------------ | ------- | --------------- |
| `perf-expansion.spec.ts` | 4186   | 0.65 %       | 7.17 ms | 8.6 ms          |
| `perf-sea.spec.ts`       | 4134   | 1.28 %       | 7.26 ms | 9.3 ms          |

## Screenshots

`docs/design/baseline/` holds 105 pictures at 1366x768 and 390x844. File names start with the group: `menu`, `base`, `expansion`, `sea`, `dialog`, `results`, `table`. `screens.md` says which picture shows which screen. Take them again with:

```
npx playwright test -c docs/design/tools baseline
```

The bot-game pictures were taken with `?dev=1`, which adds a strip of debug text. Players never see that strip.

Not pictured, by ID in `screens.md`:

- G3, H17 and T3 are motion and last less than two seconds. Phase 3 needs recordings of them.
- C2 to C5 and C7 to C9 use the same choice panel as C1 and C6, with other words.
- H18 is not visible. H11 and H19 appear inside other pictures.

## Known problems from the brief

All seven are confirmed.

| #                  | Evidence                                                                                                                                                                                       |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 Two worlds       | `menu-01` and `table-02` sit on striped wood, `base-03` on painted sea                                                                                                                         |
| 2 Menu             | In `menu-01` at 1366x768 the start button is below the fold, the table button spans the window, and the seed is the first field                                                                |
| 3 Crowded board    | In `expansion-01` at 1366x768 the island with its harbors is about 406 px high, 53 % of the window. The log takes a full column, and most buttons are text only and disabled                   |
| 4 Icons            | Build costs are coloured squares. HUD counts use Unicode glyphs                                                                                                                                |
| 5 Colours and type | The CSS holds 112 different colour values in 194 places. Seat colours are defined in `src/render/theme.ts` and again in `src/ui/table/screen.ts`. Tajawal, Cambria and Palatino are all in use |
| 6 Table mode       | In `table-08` the private screen is rows of plus and minus buttons, and its cards have no pictures. Settings and help cannot be reached. `render()` rebuilds the whole page                    |
| 7 Hard cuts        | `showMainMenu`, `begin` and `showTable` replace the page content at once                                                                                                                       |

## More problems found

1. Opening the choice panel shrinks the island to about a quarter of the window height (`expansion-04`).
2. Harbor signs are cut off at the screen edges on a phone (`base-02`, `base-03`).
3. The results table is cut off on a phone (`results-01`).
4. The raid scene is a flat drawn ship with text, although painted art of the ship exists (`expansion-06`).
5. Loading is one line of plain text on an empty page (`menu-05`).
6. The messages for a failed load and a damaged save are below the form, out of sight (`menu-04`, `menu-06`).
7. The sea around the table-mode board ends in a ragged star shape (`table-02`).
8. The rolled hexes in table mode are covered by flat yellow, which hides the painting (`table-03`).
9. The numbers 6 and 9 on the table-mode board are not underlined, so players across the table can confuse them.
10. The trade dialog shows goods as coloured squares, like the costs (`dialog-01`, `dialog-02`).
11. Disabled actions are only faded. Nothing says what is missing.
12. The positions of the raider ship are defined twice: `src/ui/expansion.ts` and `src/ui/table/art.ts`.
13. Section 7 of `docs/ART.md` describes an older set of seat colours.
14. The table-mode board keeps drawing the robber on the desert after the players have moved it (`table-13`), although the device cannot know where it is.
