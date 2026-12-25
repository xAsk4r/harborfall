# Table mode: the owner's notes of 2026-12-25

The owner sent notes on playing with friends and asked to take what suits the game, not all of it. This file says what became of each note. The prototypes show the result: `/docs/design/prototypes/?dir=a&screen=table`. Nothing under `src/` changed.

Add to the address: `open=player`, `develop`, `raid`, `costs` or `cards` to open a sheet, `fold=1`, `around=1`, `seats=6`, `stress=1`.

## Decisions

| Note                                                       | Decision | What is built, and why                                                                                                                                                                | Phase |
| ---------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| One batch instead of scattered edits                       | Taken    | All of this goes into Phase 2 as one piece                                                                                                                                            | 2     |
| No heavy boxes and wooden frames; the largest possible map | Taken    | The timber rail is gone from every screen. The island takes 85 % of the height at 1366x768 (80 % before), 90 % when folded                                                            | 2     |
| Light transparency                                         | Adapted  | Sheets let 7 % of the sea through, without blur. A sheet that lies on the map is solid, because numbers showed through the text                                                       | 2     |
| Coloured player strip at the bottom                        | Taken    | One strip in the seat colours, with pattern and emblem as well                                                                                                                        | 2     |
| Points above each profile, not the last roll               | Taken    | The points are those players enter. The device adds nothing to them                                                                                                                   | 2     |
| Everyone can see everyone's developments                   | Taken    | Tap a profile: points and city levels, read only. The secret cards stay behind the hand-over cover                                                                                    | 2     |
| Separate "develop" button                                  | Taken    | It opens an editing sheet. Tap another profile to switch to that player                                                                                                               | 2     |
| Editable names                                             | Taken    | A pen in the profile sheet                                                                                                                                                            | 2     |
| Compact bar when details are folded                        | Taken    | Seals, points, a brass ring on the current player, dice and the next-turn button stay                                                                                                 | 2     |
| Turn indicator                                             | Taken    | A brass ring, a raised profile, and a tag above the button with the seat colour                                                                                                       | 2     |
| Other places for the profiles                              | Adapted  | One setting with two arrangements: everyone on one side, or every second player across the table and upside down, as today. Free dragging is left out: it can cover the map           | 2     |
| Dice in a fixed corner, third die always visible           | Taken    | Bottom left, beside the button. The third die also shows the three gates, not only the ship                                                                                           | 2     |
| The same dice animation as the bot game                    | Taken    | Thrown in the middle, then they settle in their corner                                                                                                                                | 3     |
| Light the hexes of the total                               | Taken    | The same rim as in the bot game                                                                                                                                                       | 2     |
| Light hexes for a 7                                        | Left     | No hex carries a 7. The tag shows the reminder to discard and move the robber                                                                                                         |       |
| Raider map as a small card, foldable                       | Taken    | A side button that always shows the count (5/7) and opens the painted map                                                                                                             | 2     |
| Glints, moving sea and gulls from the bot game             | Taken    | Same timing: a glint every 0.3 to 0.7 s, two or three gulls every 24 to 44 s. The bot game draws them with Pixi, which table mode does not load, so Phase 3 makes a light CSS version | 3     |
| The dot moves slowly towards the end by itself             | Left     | The ship's place is game information. It moves only when the die shows a ship. The water moves instead                                                                                |       |
| Side window with costs and rules                           | Taken    | Costs come from the engine's own numbers, so they cannot differ from the bot game                                                                                                     | 2     |
| Reference page for the special cards                       | Taken    | Three tabs with every card, its count and its text                                                                                                                                    | 2     |
| Link the cards to Uno cards                                | Draft    | `card-links.md` holds a full proposal in Arabic; the counts match the game exactly. Until the group approves it, the device keeps dealing the cards                                   | 2     |
| Settings in the top corner                                 | Taken    | Settings, help and menu at the top left, as in the bot game. "New table" moves into settings                                                                                          | 2     |
| Review the card list with the group first                  | Taken    | It blocks only the Uno numbers. Everything else can be built without it                                                                                                               |       |

## Questions for the owner

1. "1 red Uno": a red card with the number 1, or any one red card? The draft assumes the number.
2. Do Uno cards replace the cards on the device, or are they only a reference? If they replace them, the private screens go away in that mode.
3. One name for these cards. The game says «بطاقات التقدّم», the notes say «البطاقات الخارقة». The draft keeps the game's name.

## For Phase 2

- `docs/SPEC.md`, "Trade manners and tabletop mode", says that points and levels sit behind the hand-over screen. Change that sentence in the same commit as the code.
- In the base game, victory point cards are secret. The points in the strip are only what players enter, and the device must not hint at more.
- The prototype turns the saved board by swapping its axes. The real screen must keep the shape of saved boards.
- In the strip arrangement everything faces one way: no upside-down total, no turned private screen. The other arrangement keeps both.
- The prototype shows the expansion. In the base game the raider button, the third die, the track levels and the card tabs are absent, and the costs list the development card.
