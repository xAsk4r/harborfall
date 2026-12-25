# Screens, states and parity

Part 1 lists what the code can show today, with an ID for each. Part 2 compares the two modes, row by row, and says what each should have after the overhaul. Pictures are in `baseline/`.

## Part 1: inventory

### App shell and menu (`src/app/main.ts`, `src/ui/menu.ts`)

| ID  | Screen or state                                                                        | Picture              |
| --- | -------------------------------------------------------------------------------------- | -------------------- |
| S1  | Loading: one line of text while the game code arrives                                  | `menu-05`            |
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

### Table mode (`src/ui/table/screen.ts`)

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

Table mode has no settings, help, results or error state. A saved session that cannot be read is dropped without a word.

### Planned for table mode (Phase 2)

Not in the code yet. They come from the owner's notes; see `table-notes.md`. Pictures are in `prototypes/shots/`.

| ID  | Screen or state                                                                                             | Picture                                |
| --- | ----------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| N1  | Raider sheet: painted map, steps, count                                                                     | `a-table-raid`                         |
| N2  | Costs sheet: building, city levels, reminders                                                               | `a-table-costs`                        |
| N3  | Card reference: three tabs                                                                                  | `a-table-cards`                        |
| N4  | Profile of a player: points and levels, name, way to the cards                                              | `a-table-player`                       |
| N5  | Develop: change points and levels of the chosen player                                                      | `a-table-develop`                      |
| N6  | Folded                                                                                                      | `a-table-fold`, `a-table-six-fold`     |
| N7  | Players around the table                                                                                    | `a-table-around`, `a-table-six-around` |
| N8  | Closing screen from the points players entered, only on request                                             | not drawn                              |
| N9  | Special cards of a player (cities and knights), open to everyone, no cover                                  | `a-private`                            |
| N10 | Development cards of a player (base game): the profile shows the count, the names stay behind the cover T12 | not drawn                              |

## Part 2: parity

"Now" is the build of 2026-12-25. "Next" is the target for Phases 2 to 4. **Bold** marks something that mode does not have today.

### Shared elements

| Element or moment             | Screens                   | Bot mode                                                                       | Table mode                                                                                                                          | Reason if it does not apply                                              |
| ----------------------------- | ------------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Start menu                    | M1, M2, M3                | Now: on wood, start below the fold. Next: sea, start always visible            | The same menu, with table play as second choice                                                                                     |                                                                          |
| Setup                         | M1, M2, M3, T1            | Now: a long form. Next: mode and level visible, the rest folded                | Now: a plain form. Next: the same sheet and controls, and a seal beside each name                                                   |                                                                          |
| Loading                       | S1                        | Now: a line of text. Next: the sea and the title at once                       | **The same sea.** Table mode comes with the menu code, so it has no loading step of its own                                         |                                                                          |
| Errors                        | S2, S3                    | Now: below the form. Next: a notice at the top of the sheet                    | **A notice when a saved table cannot be read**                                                                                      |                                                                          |
| Panels                        | H1, H4, H9, H10, H11, T10 | Next: one parchment panel, folded or open                                      | The same panel as one sheet at a time (N1 to N5). Folding everything enlarges the board, except on a phone                          |                                                                          |
| Buttons                       | H8, T2, T4                | Next: timber, brass for the next step. A disabled button shows what is missing | The same buttons and states                                                                                                         |                                                                          |
| Dialogs                       | D1 to D9, T12, T15        | Next: one frame, closing the same way                                          | The same frame, turned to face the seat that opened it                                                                              |                                                                          |
| Choice panel                  | H14, C1 to C9             | Next: a strip above the bottom row that does not resize the board              | No                                                                                                                                  | Choices are made with physical pieces and cards                          |
| Icons                         | H1, H8, H9, T14           | Next: one drawn set instead of Unicode glyphs                                  | The same set                                                                                                                        |                                                                          |
| Seat identity                 | H1, H4, T2, T12           | Colour, pattern and emblem for 4 seats                                         | Now: colour only. Next: **pattern and emblem for all 6**                                                                            |                                                                          |
| Turn and status text          | H3, H18, T4               | One line above the primary button, read by screen readers                      | The same line in a tag with the seat colour                                                                                         |                                                                          |
| Dice                          | G2, G3, H7, T3            | Thrown on the board, then shown beside the primary button                      | Now: a short tumble in the panel. Next: **the same dice and landing**, then always visible beside the total, the event die included |                                                                          |
| Rolled-hex highlight          | G4, T4                    | Lit rim and jumping number                                                     | Now: flat yellow. Next: **the same rim**, others dimmed, painting visible                                                           |                                                                          |
| Number tokens                 | G4, T2, T16               | One disc and one numeral style                                                 | The same, with **6 and 9 underlined**, because the device lies flat                                                                 |                                                                          |
| Raider track                  | H12, T6                   | Ship and steps, attack against defence                                         | Ship and steps only, in a sheet (N1). Its button always shows the count                                                             | The device does not know the knights on the table                        |
| Raid scene                    | D14, T7                   | Now: flat drawing. Next: painted scene, forces, result                         | **The ship lands**, then "compare your knights with your cities"                                                                    | The device never shows who won: it cannot know                           |
| Turn change                   | H17, G6, T2               | Ribbon in the seat colour                                                      | **The ring moves to the next place** in the strip, the total clears                                                                 |                                                                          |
| Drawing a card                | H5, H6, T13, T14          | From the deck to the hand                                                      | **The card turns over in that player's card sheet**                                                                                 |                                                                          |
| Playing a card                | H5, H6, C8, T13, T14      | Shown to everyone, then its effect                                             | **Leaves that player's cards**                                                                                                      | Its effect happens on the table                                          |
| Awards and points             | H1, H4, H17               | Ribbon, "+1"                                                                   | Now: private. Next: **each player's points above their place**, as entered by the players                                           | The device does not count points and does not hint at secret point cards |
| Event gate and progress cards | H7, H6, T8                | The event die and the drawn card                                               | The event die, and **a mark on each seat that received a card**                                                                     |                                                                          |
| Settings                      | D10                       | Speed, skip animations, menu, guide                                            | **The same dialog** without opponent speed, with the arrangement of the players and "new table"                                     | There are no computer opponents                                          |
| Help                          | D11, D12, D13             | Three guides                                                                   | **A guide to table mode**: what the device does and what players do                                                                 |                                                                          |
| Notices                       | H16, T9                   | Toast                                                                          | **The same toast.** The special building phase keeps its line                                                                       |                                                                          |
| Zoom                          | H15, G4, T11              | Wheel, drag, two fingers, whole-map button                                     | Same, and **a whole-map button**                                                                                                    |                                                                          |
| Sea ambience                  | G4, T2                    | Drifting water, glints, gulls                                                  | **The same drifting water, glints and gulls**, with the same timing                                                                 |                                                                          |
| Results                       | D15, G9                   | Now: a table that is cut off on phones. Next: podium and statistics that fit   | **A closing screen from the points players entered**, only when they ask for it (N8). Approved                                      | The device cannot see the winner by itself                               |
| Leaving a session             | D10, T15                  | Through settings. The game is saved                                            | Now: "new table" with a confirmation. Next: the same dialog                                                                         |                                                                          |
| Debug strip                   | H19                       | Developers only, not restyled                                                  | No                                                                                                                                  | It does not exist there                                                  |

### Motion of the shared elements, as built in Phase 3

Every row above has a working effect in both modes, or the reason why not. Details: `docs/ANIMATIONS.md`.

| Element or moment             | Bot mode                                      | Table mode                                                 | Reason if there is none                                       |
| ----------------------------- | --------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------- |
| Start menu, setup             | Yes: island and ship sail to their next place | Yes: the same helper                                       |                                                               |
| Loading                       | Yes: the ship stays through it                | No                                                         | Table mode has no loading step                                |
| Opening of a game             | Yes                                           | Yes, for a new table                                       | A saved table opens as it was left                            |
| Errors, notices               | Yes: a notice slides in                       | Yes: the same notice                                       |                                                               |
| Panels, dialogs               | Yes                                           | Yes; the private screen turns over like a card             |                                                               |
| Choice panel                  | Yes                                           | No                                                         | Choices are made with real pieces and cards                   |
| Buttons                       | Yes                                           | Yes                                                        |                                                               |
| Icons, seat identity          | No                                            | No                                                         | They are signs, not events. What carries them moves           |
| Turn and status text          | Yes: the new line slips in                    | Yes                                                        |                                                               |
| Dice                          | Yes                                           | Yes: the same bounces, then home beside the total          |                                                               |
| Rolled-hex highlight, numbers | Yes                                           | Yes: the same light and hop                                |                                                               |
| Raider track                  | Yes                                           | Yes, and the count on its button                           |                                                               |
| Raid scene                    | Yes: ship, forces, result                     | Yes: the ship lands, then "compare"                        | No result: the device cannot know it                          |
| Turn change                   | Yes: ribbon, or a pulse for a bot             | Yes: the ring travels, then a ribbon that faces the player |                                                               |
| Drawing a card                | Yes: turns over in the hand                   | Yes: turns over in that player's cards                     |                                                               |
| Playing a card                | Yes: an opponent's card is shown to all       | Yes: leaves that player's cards                            | Never shown to all: the players lay the news on the table     |
| Points                        | Yes: "+1"                                     | Yes: "+n", when it is entered                              |                                                               |
| Awards                        | Yes: ribbon                                   | No                                                         | The device cannot see roads or knights                        |
| Event gate and progress cards | Yes                                           | Yes: a card back flies to each seat that received one      |                                                               |
| Settings, help, leaving       | Yes: as dialogs, and the way back to the menu | Yes                                                        |                                                               |
| Zoom                          | No                                            | No                                                         | It follows the fingers; anything slower would lag behind them |
| Sea ambience                  | Yes                                           | Yes: the same times                                        |                                                               |
| Results                       | Yes: salute, confetti, row by row             | Yes: confetti, row by row                                  | No salute on the board: there are no pieces on it             |
| Debug strip                   | No                                            | No                                                         | Developers only                                               |

### Not in table mode, because the pieces are physical

| Element or moment            | Screens                | Bot mode                      | Table mode                                                                                                  | Reason if it does not apply                              |
| ---------------------------- | ---------------------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Building and placing         | G1, G5, G7, H8         | Yes                           | No                                                                                                          | Players place real pieces                                |
| Build costs                  | H9                     | Yes, inside each build button | Now: no. Next: **a sheet with the costs** and the reminders for 7 and the raid (N2)                         | Reference only. Players pay with real cards              |
| Roads and ships              | G7, C5, C7             | Yes                           | No                                                                                                          | Real pieces                                              |
| Knights and ramparts         | C1, C2                 | Yes                           | No                                                                                                          | Real pieces                                              |
| Robber and pirate travel     | G7, C6, D3             | Yes                           | No. Now: the robber is drawn on the desert, also after it moved. Next: no robber on the board               | Players move the real robber                             |
| Resource and commodity cards | H5, H6, D1, D2, D4, D5 | Yes                           | No                                                                                                          | Real cards. A 7 shows a reminder (T5)                    |
| Bank                         | H2, C4, D6             | Yes                           | No                                                                                                          | Real cards                                               |
| Trading                      | G8, D6, D7, D8, D9     | Yes                           | No                                                                                                          | Players talk                                             |
| City improvements            | H13, C3                | Paid with commodities         | Now: levels on the private screen (T14). Next: **open to everyone** (N4), changed in the develop sheet (N5) | Players pay with real cards and set the level themselves |
| Required answers             | C9                     | Yes                           | No                                                                                                          | Players settle them at the table                         |

### Facts the device never shows in table mode

- Who won a raid, how strong the knights are, or which city falls.
- What resource cards anyone holds.
- Where the robber stands after it has moved.
- The unplayed development cards of a player in the base game, outside the cover. The landmark among them is a secret point; the others are hidden with it, so nobody can guess it.
- Points that nobody entered. The strip shows only what players enter.
- That someone has won, unless the players say so.

Points, city levels and special cards are open to everyone from Phase 2 on (owner, 2026-12-25).
