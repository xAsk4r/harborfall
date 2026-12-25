# Animations

What moves in Harborfall, why, and where the ideas came from. Mood: a warm painted board on a sunny
sea. Pieces have weight, cards are paper, gold means "good for someone", red means the robber.

Only techniques were taken from the sources below. No code, art, sound or animation file was copied,
nothing comes from another board game, and no dependency was added. Every shape is drawn in code.

## One language

Both modes move the same way, because the same things move:

- **Pieces and dice have weight.** They arrive fast, go a little too far once, and settle (`settle`).
- **Cards are paper.** They fly face down, turn over on their edge, and rise and fade when they are
  played.
- **The sea is calm.** It drifts under every screen and never stops between two of them.
- **Brass glints.** Gold light marks whoever is on turn and the land that pays. Nothing else glows.

Every time, curve and distance has a name in `src/render/motion.ts`. The theme carries the set; the
board reads it there and the page as CSS variables (`--ms-*`, `--ease-*`, `--go-*`).
`tests/render/motion-set.test.ts` fails on a time or curve written anywhere else, and on a set that
breaks the limits below.

## Rules every effect follows

1. **The dice, then the board, then the panel.** Each beat answers one question: what was rolled,
   who gets something, where it went. In both modes nothing on the screen (panels, total, note, lit
   land, raider count) tells the result before the dice lie still, and nobody can throw twice.
2. **Nothing makes the player wait** except the opening of a game (at most 1.6 s, one tap ends it)
   and the salute to the winner. The playback waits for dice, falling pieces and flying cards; dust,
   rings, glows, ribbons and pulses run beside it and take no clicks. The board of a bot game answers a
   throw after at most 1590 ms. A table throws for 1000 ms and leaves 900 ms to read the dice before its
   window opens (`read`).
3. **A tap hurries the current playback** to four times the speed, on the board and at the table.
4. **"Less motion" means none.** The skip setting, `?still` and `prefers-reduced-motion` switch
   everything off: `document.getAnimations()` is empty and every screen shows its end state at once.
   The fast setting plays the page and the board 2.2 times as fast.
5. **Animations never touch the game state.** They read events, or the difference between two states,
   that already happened. Skipping them changes nothing.
6. **One thing at a time asks for attention**: a new ribbon, shown card or landing ship replaces the
   last (`Moments.attend`). Idle motion stays subtle and rests while the tab is hidden.
7. **Interface transitions take 150 to 400 ms.** A press answers sooner.
8. **At the table, everything is for all.** Nothing on the screen is private: the cards are real. What
   is said turns to the player it is for.

## What moves

| Moment                     | Bot game                                                                                                                           | Table mode                                                                                                                                               |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| From screen to screen      | The island and the ship sail to their next place, the rest comes from where the player goes; a plain fade without view transitions | The same                                                                                                                                                 |
| Opening of a game          | The land is laid from the middle outwards, the numbers settle, the interface arrives                                               | The same, for a new table only                                                                                                                           |
| Dice                       | Thrown with ever lower bounces, dust and one nudge of the board; the sum pops up on a disc (7 is red)                              | The same throw, sum disc and nudge, in the free sea above the middle. The dice lie there while the window is open, and go to their corner when it closes |
| Rolled land                | Lights up and its number jumps, other land steps back until the turn ends                                                          | The same                                                                                                                                                 |
| Production                 | Cards leave the hex, trail glints and land with sparks; a rich roll takes no longer than a small one                               | None: the cards are real. A window says what each player takes                                                                                           |
| Panels after a roll        | Hold the old state until the board has played what happened                                                                        | The same                                                                                                                                                 |
| Turn change                | Ribbon for the person at the screen; a pulse on the panel of a bot                                                                 | The brass ring travels to the next place, then a ribbon that faces that player                                                                           |
| Drawing a card             | Flies to the hand face down and turns over there                                                                                   | None: the cards are real                                                                                                                                 |
| Playing a card             | Rises out of the hand; an opponent's card turns over beside their panel, for all to read                                           | None: the cards are real. What the card changes on the map moves as any other piece                                                                      |
| Raider ship advances       | Sails one step on its track                                                                                                        | The same, and the count on the button pops                                                                                                               |
| Raid                       | Scene: the ship comes in, the forces, the result, the thanks                                                                       | The same scene, then the falling cities on the map, then the window with the outcome in the row of each player                                           |
| Points                     | "+1" rises from the panel of whoever scored                                                                                        | "+1" rises from the place, away from whoever reads it                                                                                                    |
| Longest road, largest army | Ribbon; for the road, light runs along the network                                                                                 | The same, and a badge at the place                                                                                                                       |
| Building, robber, ships    | Pieces fall, squash and settle; the robber leaps; spray where a hull stops                                                         | The same                                                                                                                                                 |
| Victory                    | Buildings hop under fireworks, then confetti and the results, row by row                                                           | The same salute, then the closing screen, row by row, turned to the winner                                                                               |
| Panels and sheets          | Unroll from their own edge and fade away                                                                                           | The same; the notebook comes from below on a phone                                                                                                       |
| Dialogs                    | Settle in; a picture of them sinks away while the real one is already gone                                                         | The same                                                                                                                                                 |
| Folding the tools          | None                                                                                                                               | The island grows into the room, or gives it back                                                                                                         |
| Buttons                    | Lift, give way and return; the next step has a breathing halo while the game waits for it                                          | The same                                                                                                                                                 |
| At rest                    | The water drifts, the sun glints, now and then gulls cross                                                                         | The same, with the same times                                                                                                                            |

Menu, game, saved game, a new game from the results and the way back all go through `goTo()`. Two steps
that look like screens stay on theirs and do not: the setup unrolls on the menu's own sheet, and the
results are a dialog over the board, so that the winner's buildings and the confetti stay in view.

Sounds belong to the motion they come with: a piece is heard when it touches the board, a die at each
touch of the table. `sound.play(id)` is the only way to make one; both modes play the same ids at the
same moments. What the board does faster is heard faster (`sound.pace`): a little higher in
pitch, and as short as the motion. With `?dev=1` a test reads what played in `window.__sfx`,
and when in `window.__sfxAt`.

- `src/render/sounds.ts`: the one map of ids to files, volumes and takes, and the levels of the mix.
- `src/render/audio.ts`: the player. `src/app/listen.ts`: connects it to the page: first tap, hidden
  tab, buttons. An element names another sound than a button's in `data-sound`.
- `docs/design/SOUNDS.md`: every file, its source and licence.

## Where it lives

- `src/render/motion.ts`: the set. `src/ui/motion.ts`: the same names for the page, and `motionMs()`,
  which is 0 when nothing may move.
- `src/ui/screens.ts`: `goTo()`, the one way from screen to screen. `src/ui/openings.ts` and
  `src/render/opening.ts`: the opening of a game.
- `src/ui/motion.css`: all CSS motion, behind one gate. `src/ui/sea.ts`: the sea of the page.
- `src/ui/moments.ts`: ribbons, the ring, shown cards, pulses, in a layer without clicks.
  `src/ui/paper.ts`: cards that turn over or leave. `src/ui/cues.ts`: a line of moments that a tap
  hurries. The board of a table is the bot game's own (`src/render/scene.ts`).
- `src/render/fx.ts`: tweens, and the pure poses `bouncePose` (dice, both modes) and `dropPose`.
  `juice.ts`: pooled particles (at most 260), rings, glows, route light, board nudge. `ambient.ts`:
  water, glints, gulls. `moment.ts`: which events the HUD answers; ids only.
- `e2e/motion.spec.ts` and `e2e/table-motion.spec.ts` check rules 1, 3, 4 and 8, `e2e/perf-*.spec.ts`
  the frame times. `docs/design/tools/motion.spec.ts` stops the clock and writes the contact sheets
  in `docs/design/motion/`: `npx playwright test -c docs/design/tools/film.config.ts -g "game roll"`.
  Its pictures of a table show the mode before the pieces moved to the device; to take them again, check
  out `e54cfea`.

## Notes for changes

- Animate `translate`, `scale`, `rotate` and `opacity`. `transform` belongs to layout: seats across the
  table, the size of numbers, the zoom of the map.
- The bars around the board are measured with `getBoundingClientRect` to fit it. They may fade, but
  moving or scaling them would refit the board in mid-animation.
- Large things move as one layer. A fade per tile cost a tenth of all frames on a 1920 x 1080 table; the
  drifting sea alone repainted the screen on every frame, so it
  steps 30 times a second (`driftStep`), at 6 px a second.
- The board of a table is drawn at most every 13 ms (`frame`): all frames at 60 and 75 Hz, half of them
  at 144 Hz. Drawing all 144 on a built-in graphics chip made 13 % of the frames late at 1920 x 1080; now
  it is under 4 %.
- Things in `zoom: var(--k)` measure in their own pixels: divide by `rect.width / offsetWidth`.
- Effects of the board draw white baked sprites and tint them, so a burst adds sprites, not redraws.
- The nudge moves `world.pivot`, because `world.position` belongs to panning and fitting.

## Sources

| Source                                                                                                                                                                             | Taken from it                                                                                                                      |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| [Designing Game Feel: A Survey](https://arxiv.org/html/2011.09201v1), Pichlmair and Johansen (read as a summary and excerpts)                                                      | One-shot particles mark events; a shake should have a direction that means something, hence one downward nudge instead of a rattle |
| [Juice it or lose it](https://www.youtube.com/watch?v=Fy0aCDmgnxg), Jonasson and Purho (page and chapter list only; the video was not watched)                                     | The checklist: easing, squash and stretch, particles                                                                               |
| [Springs and Bounces in Native CSS](https://www.joshwcomeau.com/animation/linear-timing-function/), Josh W. Comeau (summary)                                                       | A spring as a CSS `linear()` curve, for dialogs and messages. The curve here is our own                                            |
| [An Interactive Guide to CSS Transitions](https://www.joshwcomeau.com/animation/css-transitions/), Josh W. Comeau (search excerpt)                                                 | Dialogs come in with ease-out and leave faster with ease-in                                                                        |
| [Material Design: Duration and easing](https://m1.material.io/motion/duration-easing.html) (summary; an older edition)                                                             | Around 300 ms for interface moves, less for what leaves the screen                                                                 |
| [High-performance CSS animations](https://web.dev/articles/animations-guide), web.dev (summary)                                                                                    | Animate `transform` and `opacity`                                                                                                  |
| [PixiJS performance tips](https://pixijs.com/8.x/guides/concepts/performance-tips) (summary)                                                                                       | Share one atlas, batch sprites, do not rebuild Graphics each frame                                                                 |
| [View transitions](https://caniuse.com/view-transitions), Can I use, and [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Document/startViewTransition) (checked 2026-12-25) | Same-document transitions work in Chrome and Edge 111, Safari 18 and Firefox 144 and newer. Older browsers get a fade              |
| [Cancel view transitions on interaction](https://shopify.dev/docs/storefronts/themes/best-practices/performance/cancel-view-transitions-on-interaction), Shopify                   | A press during a transition ends it, so nobody waits for a picture                                                                 |
| [Understanding WCAG 2.3.3](https://www.w3.org/WAI/WCAG21/Understanding/animation-from-interactions.html), W3C (summary)                                                            | Motion that is not essential must be possible to switch off                                                                        |
