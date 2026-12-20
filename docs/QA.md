# QA checklist (Phase 5)

Each row was driven through the real UI by `e2e/qa.spec.ts` (`npm run e2e -- qa`); the situations
are staged with the real engine (`e2e/stage.ts`) and loaded through the `?dev=1` hook, then played
with clicks. Screenshots are in `docs/screenshots/qa/`. Status: all rows pass.

| #   | Check                                              | Result | Evidence                                                                                                                                                                                                               |
| --- | -------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `<html dir="rtl" lang="ar">`, UI mirrors           | pass   | asserted in the test; log panel sits right of the costs panel; `01-menu-rtl`, `02-game-rtl-1366`, `03-game-rtl-mobile`. Board is not mirrored.                                                                         |
| 2   | Bank trade (4:1 / harbor ratio shown)              | pass   | `04-trade-bank`; ore +1 after trading 4 wood, asserted                                                                                                                                                                 |
| 3   | Player trade with visible bot answers and counters | pass   | `05-trade-players-compose`, `06-trade-bot-answers` (accept / reject / counter per bot, confirm and cancel buttons)                                                                                                     |
| 4   | Rolling a 7: discard, move robber, steal           | pass   | `07-seven-discard`, `08-seven-move-robber`, `09-seven-steal`; phase returns to `main`                                                                                                                                  |
| 5   | Dev card: Knight                                   | pass   | `10-dev-knight-hand`; robber moved, `knightsPlayed` = 1                                                                                                                                                                |
| 6   | Dev card: Road Building                            | pass   | `10-dev-road_building-hand`, `11-dev-road_building-place`; two free roads then `main`                                                                                                                                  |
| 7   | Dev card: Year of Plenty                           | pass   | `10-dev-year_of_plenty-hand`, `11-dev-year_of_plenty-dialog`                                                                                                                                                           |
| 8   | Dev card: Monopoly                                 | pass   | `10-dev-monopoly-hand`, `11-dev-monopoly-dialog`                                                                                                                                                                       |
| 9   | Longest Road transfers (5 vs 6)                    | pass   | `12-longest-road-before` (held by seat 1), `13-longest-road-after` (held by the human); asserted from state                                                                                                            |
| 10  | Largest Army transfers (3 vs 4)                    | pass   | `14-largest-army-before`, `15-largest-army-after`                                                                                                                                                                      |
| 11  | Victory screen with stats                          | pass   | `16-victory` (staged 9 points, city for the 10th)                                                                                                                                                                      |
| 12  | Reload mid-game restores identical state           | pass   | `e2e/reload.spec.ts`: state hash and action count equal after reload + Continue; a corrupted save is rejected                                                                                                          |
| 13  | Keyboard only                                      | pass   | every control is a native button/input with an Arabic label; dialogs trap focus and close on Esc; the board canvas takes arrows to move between highlighted spots and Enter to pick (announced in an aria-live region) |

## Not covered by automation

- Real screen reader (NVDA/VoiceOver) pass: labels and live regions are in place but were not heard.
- Touch devices: layout checked at 390x844 only; taps were not tried on hardware.
- The dev overlay text visible in screenshots comes from `?dev=1` and is not shown in normal play.
