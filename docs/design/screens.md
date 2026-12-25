# Screens, states and parity

Part 1 lists what the code can show, with an ID for each. Part 2 compares the two modes row by row, as they are on 2026-12-26.

Pictures of today: `e2e/design.spec.ts` and `e2e/design-game.spec.ts` write every screen at four sizes to `docs/screenshots/design/` (not in git). The picture names in the tables of the bot game are those of `baseline/`, before the redesign; the IDs still hold. T1 to T16 describe table mode before the pieces moved to the device and are kept because older documents name them. What stands there now is L1 to L14, under "Table mode today".

## Part 1: inventory

### App shell and menu (`src/app/main.ts`, `src/ui/menu.ts`)

| ID  | Screen or state                                                                        | Picture              |
| --- | -------------------------------------------------------------------------------------- | -------------------- |
| S1  | Loading: the sea, a ship and one line, before both kinds of game                       | `menu-05`            |
| S2  | Loading failed: the menu with an error line                                            | `menu-06`            |
| S3  | Saved game cannot be read: the menu with an error line                                 | `menu-04`            |
| M1  | Menu, first paint. With a saved game it also shows "continue", the turn and the points | `menu-01`, `menu-07` |
| M2  | Menu with the sea switched on: three maps with previews                                | `menu-02`            |
| M3  | Menu options: a level for each opponent, seed, quick guide on or off                   | `menu-03`            |

### Bot game: the board and its phases (`src/app/game.ts`, `src/render/scene.ts`)

| ID  | State                                                         | Picture                                       |
| --- | ------------------------------------------------------------- | --------------------------------------------- |
| G1  | Setup: place a settlement, then a road or ship, on lit spots  | `base-01`                                     |
| G2  | Before the roll                                               | `base-02`                                     |
| G3  | Dice in the air: the panel hides the result until they land   | none (motion)                                 |
| G4  | Main phase                                                    | `base-03`, `expansion-01`, `sea-01`, `sea-02` |
| G5  | Placing: lit spots. By touch, a chosen spot must be confirmed | `base-05`                                     |
| G6  | An opponent plays: status line only, actions off              | `base-08`                                     |
| G7  | Moving the robber, or placing free roads or ships             | `base-06`                                     |
| G8  | Waiting for answers to a trade, or asked to answer one        | `dialog-03`, `dialog-09`                      |
| G9  | Game over: the board behind the results                       | `results-01`                                  |

### Bot game: HUD parts (`src/ui/hud.ts`, `src/ui/expansion.ts`, `src/ui/moments.ts`)

| ID  | Part                                                | States                                                                                                                                                                               | Picture                             |
| --- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------- |
| H1  | Opponent panels                                     | waiting, current, holder of an award                                                                                                                                                 | `base-03`                           |
| H2  | Bank sign                                           | one                                                                                                                                                                                  | `base-03`                           |
| H3  | Status line                                         | one text for each phase                                                                                                                                                              | `base-01` to `base-05`              |
| H4  | My panel                                            | points, pieces left, awards                                                                                                                                                          | `base-03`                           |
| H5  | Resource hand and development cards                 | empty, playable, bought this turn, not playable now                                                                                                                                  | `base-03`                           |
| H6  | Commodities and progress cards                      | none, held, hand full, over the limit                                                                                                                                                | `expansion-01`, `expansion-02`      |
| H7  | Dice                                                | hidden, two dice, two dice and the event die                                                                                                                                         | `base-03`, `expansion-01`           |
| H8  | Actions                                             | enabled, disabled, selected. Up to 13 buttons: roll, road, ship, move ship, settlement, city, development card, trade, end turn, knights, rampart, exchange, discard a progress card | `base-03`, `expansion-01`, `sea-02` |
| H9  | Build costs, and the list of my points in sea games | open, folded, phone sheet                                                                                                                                                            | `base-04-sheet-costs`               |
| H10 | Log                                                 | open, folded, phone sheet                                                                                                                                                            | `base-04-sheet-log`                 |
| H11 | Buttons that fold and unfold panels                 | on, off                                                                                                                                                                              | `base-03`                           |
| H12 | Raider track with attack and defence                | safe, in danger                                                                                                                                                                      | `expansion-01`                      |
| H13 | City improvements                                   | available, too expensive, level 5, capital held                                                                                                                                      | `expansion-01`, `expansion-03`      |
| H14 | Choice panel                                        | see the next table                                                                                                                                                                   | `expansion-04`, `sea-03`            |
| H15 | Whole-map button and zoom                           | shown only when zoomed in                                                                                                                                                            | `base-07`                           |
| H16 | Toast                                               | error, information                                                                                                                                                                   | `base-09`                           |
| H17 | Banners, pulses and "+1"                            | your turn, award won, points                                                                                                                                                         | none (motion)                       |
| H18 | Live region for screen readers                      | one                                                                                                                                                                                  | invisible                           |
| H19 | Debug strip with `?dev=1`                           | developers only                                                                                                                                                                      | `base-03`                           |

### Bot game: what the choice panel (H14) asks

All questions use the same panel with other words and options. Two are pictured: C1 in `expansion-04` and C6 in `sea-03`.

| ID  | Question                                                                                                                                                                                     |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Knights: build, activate, promote, move, chase the robber or pirate                                                                                                                          |
| C2  | Place a rampart                                                                                                                                                                              |
| C3  | Improve a city track                                                                                                                                                                         |
| C4  | Exchange commodities with the bank                                                                                                                                                           |
| C5  | Move a ship: from, then to                                                                                                                                                                   |
| C6  | Robber or pirate, then where                                                                                                                                                                 |
| C7  | Road or ship on a coast edge                                                                                                                                                                 |
| C8  | Steps of a progress card: a player, a card, die values, two hexes and so on                                                                                                                  |
| C9  | Required answers: city to lose, academy resource, new place for a displaced knight, deck to draw from, card to discard, card to take, knight to give up, city for the capital, gold resource |

### Bot game: dialogs (`src/ui/dialogs.ts`, `src/ui/expansion.ts`)

| ID  | Dialog                                  | States                                       | Picture        |
| --- | --------------------------------------- | -------------------------------------------- | -------------- |
| D1  | Discard after a 7                       | incomplete, complete                         | `dialog-08`    |
| D2  | Give or take cards                      | same dialog, other words                     | `dialog-11`    |
| D3  | Choose whom to rob, by robber or pirate | one                                          | `dialog-10`    |
| D4  | Take one resource from everyone         | one                                          | `dialog-04`    |
| D5  | Take two resources from the bank        | 0, 1, 2 chosen                               | `dialog-05`    |
| D6  | Trade with the bank                     | price shown, nothing affordable              | `dialog-01`    |
| D7  | Trade with players                      | building an offer, error                     | `dialog-02`    |
| D8  | Answers to my offer                     | thinking, accepted, refused, counter-offer   | `dialog-03`    |
| D9  | An opponent's offer                     | can pay, cannot pay, writing a counter-offer | `dialog-09`    |
| D10 | Settings                                | one                                          | `dialog-06`    |
| D11 | Quick guide                             | steps, last step                             | `dialog-07`    |
| D12 | Cities and knights guide                | one                                          | `expansion-05` |
| D13 | Sea guide                               | steps                                        | `dialog-12`    |
| D14 | Raid                                    | won, lost                                    | `expansion-06` |
| D15 | Results                                 | I won, an opponent won                       | `results-01`   |

### Table mode before the real pieces moved to the device

| ID  | Screen or state                                                                                        | Picture                |
| --- | ------------------------------------------------------------------------------------------------------ | ---------------------- |
| T1  | Setup: players, mode, islands, names                                                                   | `table-01`             |
| T2  | Before the roll                                                                                        | `table-02`             |
| T3  | Rolling: "next turn" waits 0.9 s                                                                       | none (motion)          |
| T4  | Rolled: lit hexes, total                                                                               | `table-03`, `table-07` |
| T5  | Seven: the reminder to discard and move the robber                                                     | `table-06`             |
| T6  | The raider ship moves                                                                                  | `table-07`             |
| T7  | The raiders arrive: players compare knights and cities themselves                                      | `table-09`             |
| T8  | An event gate: progress cards were added to private screens                                            | `table-13`             |
| T9  | Special building phase for 5 and 6 players                                                             | `table-11`             |
| T10 | Panel hidden, larger board                                                                             | `table-10`             |
| T11 | Board zoomed and moved                                                                                 | `table-14`             |
| T12 | Private screen: cover, "hand the device to"                                                            | `table-04`             |
| T13 | Private screen, base game: points, buy and use development cards. Buying is off when it is not allowed | `table-05`             |
| T14 | Private screen, expansion: points, levels, progress cards. No cards yet, or over the limit             | `table-08`             |
| T15 | New table: confirm                                                                                     | `table-12`             |
| T16 | Six players with islands                                                                               | `table-11`             |

### Table mode today (`src/app/table.ts`, `src/ui/table/`)

Pictures of every row at the four sizes: `e2e/design.spec.ts` writes them to `docs/screenshots/design/`.

| ID  | Screen or state                                                           | Picture                         |
| --- | ------------------------------------------------------------------------- | ------------------------------- |
| L1  | Setup: whose turn, what to place, lit spots                               | `table-1-setup`                 |
| L2  | Before the roll; the last roll is pale                                    | `table-sea-2-before-roll`       |
| L3  | The window after a roll: takes, blocked, gold, hand limits, raid          | `table-2-window`                |
| L4  | Building: tiles, lit spots, what to pay, undo                             | `table-3-early`, `table-4-late` |
| L5  | Sheets: raiders, log, development, a player with pieces, tracks and rates | `table-5-*`                     |
| L6  | Folded                                                                    | `table-6-fold`                  |
| L7  | Settings: arrangement, what to show, correction, end, new table           | `table-7-settings`              |
| L8  | Correction mode                                                           | `table-8-fix`                   |
| L9  | Around the table                                                          | `table-9-around`                |
| L10 | Questions on the map: raider or pirate, knight to give up, capital        | none                            |
| L11 | Closing screen, with where the points come from                           | `table-end`                     |
| L12 | Notebook: eleven pages                                                    | `table-book-*`                  |
| L13 | «لعبت بطاقة»: the list, then one card                                     | `table-card-1`, `table-card-2`  |
| L14 | Notices on the menu: a saved table that is old or damaged                 | `menu-7-errors`                 |

N1 to N10 were the plans of design phase 2. N1 to N7 became L5, L6, L9 and L12, N8 became L11, and N9 and N10 were dropped when the cards became real.

## Part 2: parity

### Shared elements

| Element or moment               | Screens                   | Bot mode                                                       | Table mode                                                                                 | Reason for a difference                                              |
| ------------------------------- | ------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| Start menu                      | M1, M2, M3                | One sheet on the sea; the start button is always visible       | The same menu; the table is its first choice                                               |                                                                      |
| Setup                           | M1, M2, M3, T1            | Mode and level visible, the rest folded                        | The same sheet, with a seal beside each name                                               |                                                                      |
| Loading                         | S1                        | The sea, a ship and one line                                   | The same                                                                                   |                                                                      |
| Errors                          | S2, S3, L14               | A notice at the top of the sheet                               | The same, also for an old or damaged table                                                 |                                                                      |
| Panels                          | H1, H4, H9 to H11, L5, L6 | Parchment, folded or open                                      | One sheet at a time beside the side buttons; folding everything enlarges the map           |                                                                      |
| Buttons                         | H8, L4                    | Timber, brass for the next step; a button that is off says why | The same                                                                                   |                                                                      |
| Dialogs                         | D1 to D15, L7             | One frame that closes the same way                             | The same frame, turned to whom it is for                                                   |                                                                      |
| Choice panel                    | H14, C1 to C9, L10        | A strip above the bottom row                                   | The same strip in the column of the player on turn                                         |                                                                      |
| Icons                           | H1, H8, H9                | One drawn set                                                  | The same set                                                                               |                                                                      |
| Seat identity                   | H1, H4, L4                | Colour, pattern and emblem for four seats                      | The same for six                                                                           |                                                                      |
| Turn and status text            | H3, H18, L4               | A line above the primary button                                | A tag in the seat's colour, with what to pay                                               |                                                                      |
| Dice                            | G2, G3, H7, L2            | Thrown on the board, then beside the primary button            | The same; the last throw stays, pale, until the next                                       |                                                                      |
| Rolled land                     | G4, L3                    | Lit rim, jumping number, the rest darker                       | The same                                                                                   |                                                                      |
| Number tokens                   | G4, L4                    | One disc and one style of numeral                              | The same, with 6 and 9 underlined: the map is read from every side                         |                                                                      |
| Raider track                    | H12, L5                   | Ship, steps, attack against defence                            | The same in a sheet; its button always shows the count                                     |                                                                      |
| Raid scene                      | D14, L3                   | Painted scene, forces, result                                  | The same: the knights are on the device                                                    |                                                                      |
| Turn change                     | H17, G6, L2               | Ribbon in the seat's colour                                    | The ring travels to the next place, then the ribbon                                        |                                                                      |
| Hands, bank, trades, discarding | H2, H5, H6, C4, D1 to D9  | On the screen                                                  | None                                                                                       | The cards are real. The device names what to take, pay and give back |
| Cards drawn and played          | H5, H6, C8, L13           | From the deck to the hand, then shown to everyone              | «لعبت بطاقة»: the card is found by colour and sign, read, then played on the map           | The decks are real                                                   |
| Points and awards               | H1, H4, H17, L4           | "+1", ribbon                                                   | The same, above each place; points of cards are added by hand                              | The device does not know who holds a landmark                        |
| Event gate                      | H7, L3                    | The event die and the drawn card                               | The event die, and who draws, in the window                                                |                                                                      |
| Reference                       | H9, L12                   | Build costs                                                    | The notebook, eleven pages                                                                 |                                                                      |
| Settings                        | D10, L7                   | Speed, sound, skip animations, guide, menu                     | Without the speed of opponents; with the arrangement, corrections, the end and a new table | There are no opponents                                               |
| Help                            | D11 to D13                | Three guides                                                   | A guide to table mode                                                                      |                                                                      |
| Correction and undo             | L4, L8                    | None                                                           | Undo back to the last throw; correction of any piece or number                             | Bots and rules make no slips with real pieces                        |
| Notices                         | H16                       | Toast                                                          | The same toast                                                                             |                                                                      |
| Zoom                            | H15                       | Wheel, drag, two fingers, whole-map button                     | The same                                                                                   |                                                                      |
| Sea ambience                    | G4, L4                    | Drifting water, glints, gulls                                  | The same, with the same times                                                              |                                                                      |
| Sounds                          | all                       | `src/render/sounds.ts`                                         | The same sounds                                                                            |                                                                      |
| Results                         | D15, L11                  | Places and statistics                                          | Places, where the points come from, and how often each number fell                         |                                                                      |
| Debug strip                     | H19                       | Developers only, not restyled                                  | None                                                                                       | Developers only                                                      |

### Motion of the shared elements, as built in Phase 3

Every row above has a working effect in both modes, or the reason why not. Details: `docs/ANIMATIONS.md`.

| Element or moment             | Bot mode                                      | Table mode                                                 | Reason if there is none                                       |
| ----------------------------- | --------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------- |
| Start menu, setup             | Yes: island and ship sail to their next place | Yes: the same helper                                       |                                                               |
| Loading                       | Yes: the ship stays through it                | Yes: the same                                              |                                                               |
| Opening of a game             | Yes                                           | Yes, for a new table                                       | A saved table opens as it was left                            |
| Errors, notices               | Yes: a notice slides in                       | Yes: the same notice                                       |                                                               |
| Panels, dialogs               | Yes                                           | Yes                                                        |                                                               |
| Choice panel                  | Yes                                           | Yes                                                        |                                                               |
| Buttons                       | Yes                                           | Yes                                                        |                                                               |
| Icons, seat identity          | No                                            | No                                                         | They are signs, not events. What carries them moves           |
| Turn and status text          | Yes: the new line slips in                    | Yes                                                        |                                                               |
| Dice                          | Yes                                           | Yes: the same bounces, then home beside the total          |                                                               |
| Rolled-hex highlight, numbers | Yes                                           | Yes: the same light and hop                                |                                                               |
| Raider track                  | Yes                                           | Yes, and the count on its button                           |                                                               |
| Raid scene                    | Yes: ship, forces, result                     | Yes: the same scene, turned to whoever threw               |                                                               |
| Turn change                   | Yes: ribbon, or a pulse for a bot             | Yes: the ring travels, then a ribbon that faces the player |                                                               |
| Drawing a card                | Yes: turns over in the hand                   | No                                                         | The decks are real                                            |
| Playing a card                | Yes: an opponent's card is shown to all       | No                                                         | The card is laid on the table; what it does moves on the map  |
| Points                        | Yes: "+1"                                     | Yes: "+n"                                                  |                                                               |
| Awards                        | Yes: ribbon                                   | Yes: ribbon                                                |                                                               |
| Event gate and progress cards | Yes                                           | The die only                                               | The decks are real                                            |
| Settings, help, leaving       | Yes: as dialogs, and the way back to the menu | Yes                                                        |                                                               |
| Zoom                          | No                                            | No                                                         | It follows the fingers; anything slower would lag behind them |
| Sea ambience                  | Yes                                           | Yes: the same times                                        |                                                               |
| Results                       | Yes: salute, confetti, row by row             | Yes: the same, turned to the winner                        |                                                               |
| Debug strip                   | No                                            | No                                                         | Developers only                                               |

### Not in table mode, because the cards are real

| Element or moment                | Screens               | Reason                                                         |
| -------------------------------- | --------------------- | -------------------------------------------------------------- |
| Hands, bank, trading, discarding | H2, H5, H6, C4, D1–D9 | Players hold and trade real cards. The device names the amount |
| Drawing and playing cards        | H5, H6, C8            | The decks are real. «لعبت بطاقة» only changes the map          |

### Facts the device never shows in table mode

- What anyone holds. It names prices, takes and limits, and never checks them.
- Which card someone drew. Points of cards are added by hand in the sheet of a player.

Everything on the map is open to everyone: points, levels, knights, pieces left and exchange rates.
