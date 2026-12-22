# Animations

What moves in Harborfall, why, and where the ideas came from. Mood: a warm painted board on a sunny
sea. Pieces have weight, cards are paper, gold means "good for someone", red means the robber.

Only techniques were taken from the sources below. No code, art, sound or animation file was copied,
nothing comes from another board game, and no dependency was added. Every shape is drawn in code.

## Rules every effect follows

1. **The dice, then the board, then the panel.** Each beat answers one question: what was rolled,
   who gets something, where it went.
2. **Nothing new makes the player wait.** The playback waits for the same things as before (dice,
   falling pieces, flying cards), plus a 1.15 s salute when the game is won. A roll is about 0.2 s
   shorter than it was; a falling piece takes 0.06 s longer and the robber 0.12 s. Dust, rings, glows,
   banners and pulses run beside it and take no clicks.
3. **A tap on the board hurries the current playback** to four times the speed.
4. **"Less motion" means none.** The skip setting, `?still` and `prefers-reduced-motion` all switch
   everything off: tweens jump to their end, particles and banners are not created, and the CSS in
   `motion.css` does not apply. The fast setting halves HUD times and speeds the board up 2.2 times.
5. **Animations never touch the game state.** They read events that the engine already emitted.

## What was added

| Moment                      | What happens                                                                                                                                      |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dice                        | Thrown on a falling path with ever lower bounces, dust at each contact, a board nudge at the first; the sum pops up on a paper disc (7 is red)    |
| HUD dice                    | Hidden while the dice are in the air, then pop: the panel used to give the result away                                                            |
| Production                  | Every hex with that number lights up and its number jumps; hexes that pay nobody only glimmer                                                     |
| Cards                       | Leave the hex, grow on the arc, trail glints, land with sparks; the receiver's panel pulses. A rich roll is dealt in the same time as a small one |
| Building                    | Falls, squashes, settles; dust and a ring in the owner's color. Cities and capitals add sparks                                                    |
| Robber                      | Leaps, lands heavily, and the land he takes flashes red                                                                                           |
| Ships and pirate            | Rings and spray where the hull stops                                                                                                              |
| Knights, explored hexes     | A ring and glints where something changed                                                                                                         |
| Your turn                   | Ribbon in the player's color; bots only get a pulse on their panel                                                                                |
| Longest road / largest army | Ribbon with the holder's name; for the road, light runs along the whole network                                                                   |
| Points                      | "+1" rises from the panel of whoever scored                                                                                                       |
| Victory                     | The winner's buildings hop under fireworks, then confetti in the winner's color falls over the results, whose bars grow                           |
| Dialogs                     | Spring in; on closing a picture of the dialog fades for 150 ms while the real one is already gone                                                 |
| Buttons                     | Lift, press and return; the roll button has a breathing halo while the game waits for it                                                          |
| Menu                        | The island logo puts itself together                                                                                                              |
| At rest                     | The water drifts, the sun glints on it, and now and then gulls cross the bay                                                                      |

## Where it lives

- `src/render/fx.ts`: tweens, and the pure poses `bouncePose` (dice) and `dropPose` (pieces).
- `src/render/juice.ts`: pooled particles (at most 260), rings, glows, route light, board nudge.
- `src/render/ambient.ts`: water, glints, gulls.
- `src/render/moment.ts`: which events the HUD answers. Ids only; the words are in `src/ui/i18n`.
- `src/ui/moments.ts`, `confetti.ts`, `motion.ts`, `motion.css`: the HUD side.
- Durations of the board are in `theme.motion`.
- `e2e/motion.spec.ts` checks rules 2 to 4. `SHOTS=<folder>` makes it save pictures mid-flight.

## Notes for changes

- Effects draw white baked sprites and tint them, so a burst adds sprites, not Graphics redraws.
- The bars around the board are measured with `getBoundingClientRect` to fit it. They may fade, but
  moving or scaling them would refit the board in mid-animation.
- The HUD rebuilds its panels on each update. Effects on them go to the `.hud-fx` layer.
- The nudge moves `world.pivot`, because `world.position` belongs to panning and fitting.

## Sources

| Source                                                                                                                                         | Taken from it                                                                                                                      |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| [Designing Game Feel: A Survey](https://arxiv.org/html/2011.09201v1), Pichlmair and Johansen (read as a summary and excerpts)                  | One-shot particles mark events; a shake should have a direction that means something, hence one downward nudge instead of a rattle |
| [Juice it or lose it](https://www.youtube.com/watch?v=Fy0aCDmgnxg), Jonasson and Purho (page and chapter list only; the video was not watched) | The checklist: easing, squash and stretch, particles                                                                               |
| [Springs and Bounces in Native CSS](https://www.joshwcomeau.com/animation/linear-timing-function/), Josh W. Comeau (summary)                   | A spring as a CSS `linear()` curve, for dialogs and messages. The curve here is our own                                            |
| [An Interactive Guide to CSS Transitions](https://www.joshwcomeau.com/animation/css-transitions/), Josh W. Comeau (search excerpt)             | Dialogs come in with ease-out and leave faster with ease-in                                                                        |
| [Material Design: Duration and easing](https://m1.material.io/motion/duration-easing.html) (summary; an older edition)                         | Around 300 ms for interface moves, less for what leaves the screen                                                                 |
| [High-performance CSS animations](https://web.dev/articles/animations-guide), web.dev (summary)                                                | Animate `transform` and `opacity`                                                                                                  |
| [PixiJS performance tips](https://pixijs.com/8.x/guides/concepts/performance-tips) (summary)                                                   | Share one atlas, batch sprites, do not rebuild Graphics each frame                                                                 |
| [Understanding WCAG 2.3.3](https://www.w3.org/WAI/WCAG21/Understanding/animation-from-interactions.html), W3C (summary)                        | Motion that is not essential must be possible to switch off                                                                        |
