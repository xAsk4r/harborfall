# Design direction A: on open sea

The owner chose this direction on 2026-12-25; Phase 2 builds it. The prototypes show it: run `npm run dev` and open `/docs/design/prototypes/?dir=a&screen=game` (or `menu`, `table`, `private`). Pictures are in `prototypes/shots/`. Table mode was drawn again on the same day after the owner's notes; `table-notes.md` lists what was taken and why.

## 1. The idea

Every screen floats on the same painted sea. The island is the largest thing on it. Each material has one job, so a player learns the interface by touch:

| Material    | Meaning                            | Used for                                                                          | Never for                                                 |
| ----------- | ---------------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Sea         | The place                          | Background of every screen                                                        | Text without a sheet, except the title and the dice total |
| Parchment   | Something to read                  | Panels, dialogs, sheets, status line, costs                                       | Buttons                                                   |
| Timber      | Something to press                 | Ordinary buttons                                                                  | Text blocks, frames, bars                                 |
| Brass       | The next step, or what is selected | One primary button on each screen, selected options, ring around the current seat | Decoration                                                |
| Seat colour | Who                                | Seal, panel edge, pieces, ribbon, and the whole place of a player in table mode   | Anything unrelated to a player                            |

There is no bar and no frame around the screen. Things float on the sea, each with its own thin edge and soft shadow. The primary button is always the last thing in the bottom row: at the left end in both games, where a right-to-left line finishes, under the options on the menu, under the middle of the sheet on the private screen. On a phone it fills the free width.

## 2. Where each thing is changed

The team is still discussing the interface, so each kind of change has one home:

| To change                        | Edit only                                      | In the prototype |
| -------------------------------- | ---------------------------------------------- | ---------------- |
| Colours, type, spacing, depth    | `src/render/theme.ts`                          | `a/look.css`     |
| Painted materials                | `scripts/art/materials.js`, then run the build | `tools/kit.ts`   |
| Which panels exist, start open   | `src/ui/panels.ts`                             | `a/layout.css`   |
| Places and sizes of panels       | `src/ui/hud.css`, `src/ui/table/table.css`     | `a/layout.css`   |
| Faces of cards                   | `src/ui/cards.ts`, `src/ui/cards.css`          | `a/cards.css`    |
| What a shared component contains | `src/ui/parts.ts`, `src/ui/parts.css`          | `parts.ts`       |

`theme.ts` is the only file with colour values, apart from the three files that paint pictures in code when an image is missing (`textures.ts`, `expansionArt.ts`, `seaArt.ts`). Vite writes its values into the page as CSS variables before the first paint, and both board renderers read the same object, so a seat is defined once. `tests/ui/colours.test.ts` fails when another file has a colour or uses a variable that nobody defines.

## 3. Colour roles

| Role                                 | Token                                | Value                           |
| ------------------------------------ | ------------------------------------ | ------------------------------- |
| Ink: text and outlines               | `--ink`                              | `#2b1b0e`                       |
| Soft ink: small explanations         | `--ink-soft`                         | `#56432a`                       |
| Parchment                            | `--paper`                            | `#f1e4c6`                       |
| Parchment, light: cards, cost strips | `--paper-hi`                         | `#fcf5e3`                       |
| Parchment, line                      | `--paper-lo`                         | `#d9c496`                       |
| Timber                               | `--timber`                           | `#7d5232`                       |
| Timber, lit edge                     | `--timber-edge`                      | `#c08a58`                       |
| Timber, outline                      | `--timber-d`                         | `#3a210f`                       |
| Text on timber and sea               | `--cream`                            | `#fff2d2`                       |
| Brass, light, base, dark             | `--brass-hi`, `--brass`, `--brass-d` | `#ffe39a`, `#e3ab3d`, `#8a5a14` |
| Good                                 | `--good`                             | `#28703d`                       |
| Bad, and the numbers 6 and 8         | `--bad`                              | `#b3261e`                       |
| Focus ring                           | `--focus`                            | `#0b57d0`                       |
| Commerce, and its text               | `--commerce`, `--commerce-d`         | `#d99f22`, `#7d5507`            |
| Council, and its text                | `--council`, `--council-d`           | `#2f63a5`, `#1d3f6d`            |
| Academy, and its text                | `--academy`, `--academy-d`           | `#2f7f4a`, `#1b5230`            |

Floating sheets use `--float`, parchment that lets 7 % of the sea through, with the edge `--float-edge`. A sheet that lies on the map uses the solid `--float-full`.

Contrast, computed from the flat colours (the textures vary a little around them):

| Pair                             | Ratio      | Use                                                 |
| -------------------------------- | ---------- | --------------------------------------------------- |
| Ink on parchment                 | 13.2       | all text                                            |
| Soft ink on parchment            | 7.5        | small text                                          |
| Cream on timber                  | 6.0        | button text                                         |
| Cream on the lit timber edge     | 2.7        | none: the edge is a 3 px line without text          |
| Brass ink on brass, darkest part | 5.9        | primary button                                      |
| Track text on light parchment    | 6.1 to 9.7 | track names                                         |
| Bad on parchment                 | 5.2        | text allowed                                        |
| Good on parchment                | 4.8        | text allowed                                        |
| Focus blue on timber             | 1.05       | not enough alone, so the ring is double (section 8) |

### Seats

Six identities, the same in both modes. Each has a colour, a cloth pattern and an emblem, so colour is never the only sign.

| Seat     | Base      | Light     | Dark      | Pattern     | Emblem         |
| -------- | --------- | --------- | --------- | ----------- | -------------- |
| 1 Blue   | `#3b6ea5` | `#7fa9d6` | `#274b73` | plain       | circle         |
| 2 Yellow | `#e0a82e` | `#ffe08d` | `#8a6110` | stripes     | triangle       |
| 3 Green  | `#4c8c3b` | `#8fc67b` | `#2d5a22` | dots        | square         |
| 4 Red    | `#c4453b` | `#ec8d80` | `#7d2720` | cross-hatch | diamond        |
| 5 Violet | `#7a4fa3` | `#b592d6` | `#4c2d6b` | waves       | star           |
| 6 Ivory  | `#e9dfc8` | `#b9a57c` | `#6d5c39` | bands       | double chevron |

In table mode a player's place is filled with the seat colour. Text on it needs a darker cloth: `--seat-n-f` for the fill and `--seat-n-on` for the text. Contrast is 6.1 blue, 7.8 yellow, 5.1 green, 5.9 red, 7.1 violet, 12.5 ivory.

Seats 1 to 4 keep the values of `src/render/theme.ts`. Seats 5 and 6 exist in table mode only.

## 4. Type

| Face                  | Job                                                      | Why                                                                                    |
| --------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Rakkas 400            | Game title, large numbers, number tokens, primary button | A heavy Arabic display face, shaped like a painted sign. Its figures match its letters |
| Tajawal 500, 700, 800 | Everything else, including names that players type       | Already in the project. Clear at 13 px                                                 |

Rakkas is under the SIL Open Font License and is hosted with the game: Arabic and Latin files, with the licence beside them. Letter joining was checked in the screenshots. The kasra of «أنهِ الدور» was checked at 120 px: it is drawn in the right place, but as a thin stroke that is hard to see at button size. The word reads correctly without it. Text that needs its vowel marks is set in Tajawal, like «ابنِ وتاجر واستوطن الجزيرة».

| Step    | Face and size            | Line height | Use                                                                                   |
| ------- | ------------------------ | ----------- | ------------------------------------------------------------------------------------- |
| Total   | Rakkas 58 (folded 44)    | 1           | Sum of the dice in table mode                                                         |
| Title   | Rakkas 60 (phone 40)     | 1.2         | Game title. Live text; see the steps below                                            |
| Score   | Rakkas 38 to 42          | 1           | Victory points                                                                        |
| Primary | Rakkas 31                | 1.15        | Primary button                                                                        |
| Name    | Tajawal 800, 24 to 44    | 1.3         | Player name on the private screen. A long name takes two smaller lines (24, phone 16) |
| Heading | Tajawal 800, 18          | 1.4         | Panel and dialog titles                                                               |
| Strong  | Tajawal 700, 16          | 1.4         | Status line, button text, names in panels                                             |
| Body    | Tajawal 500, 15          | 1.55        | Explanations, card text                                                               |
| Small   | Tajawal 500 or 700, 13.5 | 1.45        | Counts and labels. 12 is the smallest size anywhere outside the board                 |

A long title steps down instead of pushing the page: 60 px up to 28 characters, 42 px up to 60, 30 px beyond that (phone 40, 27, 22). The prototypes were tested with a title of twice the present length and with names of 16 characters, the longest that setup accepts: add `&stress=1` to an address. On the private screen a long name takes two lines. In the player strip it ends in "…", while the turn tag and the profile sheet show it whole.

Harbor ratios are part of the board and shrink with it. On a phone the signs are drawn 28 % larger, so the ratio stays at about 12 px.

Rules: no letter-spacing in Arabic. No Rakkas below 24 px, except the count badge on cards. Numbers with a colon or a sign are isolated left to right. No text inside images.

## 5. Spacing, corners, depth

- Spacing steps: 4, 8, 12, 16, 24, 32 px. The prototype has some values in between; Phase 2 rounds them to the steps.
- Corners: 4 px for pictures inside a frame, 8 px for cards and buttons, 12 px for panels, sheets and player places, a full circle for seals, tokens and icon discs.
- Light comes from the top left, as in every painting. Buttons and cards have 2 px ink edges and hard shadows, 2 to 5 px down and to the right. Floating sheets have a thin edge at half strength and one soft shadow, so they weigh less than the map.

| Level | What                             | Shadow                                   |
| ----- | -------------------------------- | ---------------------------------------- |
| 0     | Sea and island                   | none                                     |
| 1     | Panels, sheets, player places    | soft, 4 px down, 14 px blur              |
| 2     | Buttons and cards                | 2 px, 4 px, and a dark lower edge        |
| 3     | Dialogs                          | 6 px, 8 px, and the sea darkened by 45 % |
| 4     | Toasts, ribbons, cards in flight | 6 px, 8 px                               |

## 6. Icons

- Interface icons: 24-unit grid, a 2-unit line in the current text colour, round ends, no fill. The set is in `parts.ts` and replaces every Unicode glyph.
- Goods: the existing SVG icons in `src/assets/art/svg`. They appear everywhere goods are named: costs, trades, cards, log.
- Pieces: the painted pieces themselves are the pictures on the build buttons.
- An icon without a word has a label for screen readers and a tooltip. Pressable areas are at least 44 px high on phones and tablets, and 40 px with a mouse.

## 7. Board

- Island with harbors: at least 65 % of the window height on a desktop. The bot game reaches 74 %, table mode 85 % with four players and 82 % with six.
- Layers from below: sea, pale shallow water, foam line, beach, painted hexes, harbors, tokens, roads, pieces.
- Token: cream disc, Rakkas numeral, dots below. 6 and 8 are red. In table mode 6 and 9 are underlined, on the tokens, in the large total and in the points of each place.
- Rolled hex: a yellow rim with an ink edge and a soft glow. The painting stays untouched. Other hexes are darkened by 34 % from the roll until "next turn", so everyone around the table sees at a glance which land pays. Before the roll the whole map is bright. The owner saw this and kept it (2026-12-25).
- In table mode the board shows no robber. The device knows where it starts, on the desert, but not where the players move it.
- The board is never mirrored, and panels never resize it. A panel may cover sea, but not a hex or a harbor. Exceptions: the card reference, and any sheet that a player opens on a tablet or phone. They close again with one press.

## 8. Components and states

Every pressable thing has these states:

| State          | Look                                                                                                |
| -------------- | --------------------------------------------------------------------------------------------------- |
| Normal         | Timber, lit upper edge, dark lower edge                                                             |
| Pointer over   | 12 % lighter                                                                                        |
| Pressed        | Moves down 2 px                                                                                     |
| Keyboard focus | Two rings: 3 px cream, then 3 px blue. One of them shows on every material                          |
| Selected       | Brass face, ink edge. Screen readers hear "pressed"                                                 |
| Disabled       | Grey timber, no shadow. It stays focusable and says why: missing goods are hollow with a red number |
| Waiting        | The label stays, and a small rope ring turns at its side                                            |

| Component                | Contents and special states                                                                                                                                                                    |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Primary button           | Brass, at most one on a screen. Roll before the dice, then end turn, in the same place. On the menu, a saved game makes "continue" the brass button and "new game" becomes timber              |
| Build tile               | Piece, name, cost on a parchment strip. Normal, missing goods, selected, no pieces left («نفدت القطع», proposed)                                                                               |
| Player panel             | Seal, name, points, cards, progress cards, knights, levels. Waiting, current turn (brass ring), thinking, award holder (ribbon at the seal)                                                    |
| Player place, table mode | Seat colour, seal, name, points in a badge. Current (raised, brass ring), sheet open (light ring), received a card (scroll mark). Pressing it opens the profile                                |
| Side button, table mode  | Icon over a short word; the raider button also carries the count. Open: brass. On a phone the word is only read aloud                                                                          |
| Sheet, table mode        | One at a time: raiders, costs, card reference, profile, develop. Beside the side buttons; from the bottom on a phone. Closes with its button, by pressing the same side button, or with Escape |
| Card reference           | A tab for each track; card name, count, text.                                                                                                                                                  |
| Goods card               | Painted window, icon, count, name. Normal, raised, selected, just arrived                                                                                                                      |
| Progress card            | Track colour, picture, name; full text when open. Playable, not now, over the limit (red edge)                                                                                                 |
| Dialog                   | Parchment, heading, close button, buttons at the bottom. Opens from the thing that caused it. Escape closes it when closing is allowed                                                         |
| Choice strip             | A parchment strip above the bottom row: the question, options, back, cancel. The board keeps its size and stays in use                                                                         |
| Stepper                  | Minus, number, plus, each at least 44 px. Ends disabled                                                                                                                                        |
| Switch and segments      | Sun-bleached track, ink knob; the selected segment is brass                                                                                                                                    |
| Text field               | Light parchment, ink edge, seal of the seat beside it, aligned to the right. Error: red edge and a sentence below                                                                              |
| Raider track             | Painted scene, seven steps with the ship, attack against defence (bot mode only). Safe, in danger (red step pulses once), arrived                                                              |
| Dice                     | Ivory and red dice, an event die with the ship or a gate. Table mode: always in the bottom left corner beside the total. Hidden, landed, faded after the turn                                  |
| Status line              | One parchment tag above the primary button                                                                                                                                                     |
| Toast                    | Parchment tag at the top centre for 3.5 s. Information in ink, error with a red edge and icon                                                                                                  |
| Notice                   | A line at the top of a sheet for failed loading or a damaged save, with the action that solves it                                                                                              |
| Empty                    | A dashed card outline, and a sentence if nothing else is there                                                                                                                                 |
| Loading                  | Sea and title at once; a small ship crosses the shallow water below                                                                                                                            |

## 9. Actions in the bot game

The old screen could show 13 action buttons. The bottom row now holds only the tiles of the game being played, in this order:

| Game               | Tiles                                                                   |
| ------------------ | ----------------------------------------------------------------------- |
| Base               | Road, settlement, city, development card, trade                         |
| Cities and knights | Road, settlement, city, knights, rampart, trade                         |
| With the sea       | The same, with the ship after the road and "move ship" before the trade |

Road and ship stay two buttons, so the pressed button already says which one is meant (SPEC 17.3). The commodity exchange is a tab inside the trade dialog. "Discard a special card" is no tile: it stands beside the warning over the hand and appears only when the hand is over its limit, as the rules allow. The primary place holds "roll", then "end turn".

## 10. Layout by screen size

Only the sizes marked * are drawn as prototypes. The other rules are proposals to test in Phase 2.

| Screen                               | Desktop, 1366x768 *                                                                                                                                                                                           | Tablet, 1024x768                                                | Phone, 390x844 *                                                                                                                                          |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Menu                                 | Whole island left, harbor signs included. Title and options right, 500 px. Buttons below                                                                                                                      | Same, options 420 px, island cropped by the left edge           | Title, island, options, two rows of buttons                                                                                                               |
| Bot game                             | Opponents and log right, 238 px. Raid and tracks left, 250 px. Hand, build tiles, dice and end turn in the bottom row                                                                                         | Side columns 200 px, raid shown as steps, tracks as three discs | Opponent chips, raid and track discs, island, status, hand, build tiles, last row                                                                         |
| Table                                | Bottom row from the right: players, develop, total, dice, next turn. Side buttons at the right edge, settings, help and menu at the top left, turn tag above the button. Sheets 268 px, card reference 530 px | * Same, smaller places. Six players: seal above name            | Side buttons, develop and settings in one row at the top; turn tag, dice and next turn, then the players at the bottom. Help and menu are inside settings |
| Cards of a player (`screen=private`) | Up to four cards side by side, draw buttons below, then close                                                                                                                                                 | Same                                                            | Cards in a 2 by 2 grid, draw buttons, close                                                                                                               |

More rules:

- Nothing important depends on scrolling. The primary button is visible at every size.
- A tablet on a table: names at least 19 px (14 with six players), total 58 px, targets at least 44 px, no information that needs a pointer to rest on it.
- Cities and knights: the special cards of a player open directly from the profile, without a "hand the device to" cover. Everyone may see them. They keep their own sheet, apart from points and levels.
- Base game: the landmark («المَعلَم», a hidden victory point) stays secret, as the rules say. The profile shows only how many unplayed development cards a player holds. Their names stay behind the cover, all of them: if only the landmark were hidden, everyone would know what the hidden card is.
- Closing screen of table mode (not drawn): places by the points players entered, equal points share a place, city levels beside them. It has the look of the results of the bot game, and opens only from «أنهوا اللعبة».
- Table mode has a setting with two arrangements. **One side** is the default: all places in the bottom row. **Around the table**: every second place sits at the top edge, upside down, for people who sit opposite.
- Folded table mode keeps the players' points, the current player, the dice and the next step. The side buttons shrink to one that brings everything back. The island grows on a desktop and a tablet; on a phone its width is the limit, so only the tools go away.
- Between 701 and 1100 px the tablet rules apply; at 700 px and below, the phone rules.
- In portrait on a tablet, use the phone order with desktop sizes. Table mode: develop, total, dice and next turn in one row, the players in a wide row below it.
- Table mode is played most, on a laptop or a big screen (the owner, 2026-12-25). It is checked at 1366x650, 1536x730, 1920x950, 2560x1300, 1024x700, 820x1180 and 844x390 as well: a window with a browser bar is lower than the screen. No ordinary name may be cut off.
- A big screen is looked at from further away. `--k` in `parts.css` grows with the window (1, 1.15, 1.3, 1.75, 2.4), and `zoom: var(--k)` applies it to table mode's controls, all dialogs, notices and the menu. The panels of the bot game do not use it yet.
- A phone on its side: the seal stands above the name, as with six players on a tablet.
- A map of more than 24 hexes is drawn small, so its tokens are 1.2 and its harbor signs 1.35 times as large.

## 11. Motion

`docs/ANIMATIONS.md` is the source for motion. What Phase 3 built it on:

1. Motion explains a change: where a card came from, whose turn begins, what the dice did. Nothing moves only to decorate, except the slow sea.
2. Answers to a press take 100 to 150 ms, panels and dialogs 240 to 340 ms, a change of screen 400 ms. Every time, curve and distance has a name in `src/render/motion.ts`. The dice, the raid, the opening of a game and the win are the only longer moments, and a tap hurries or ends each.
3. Things are heavy: they arrive quickly and settle with one small bounce. Parchment unrolls, timber drops, cards slide.
4. The sea never stops between screens. The menu island sails into the position of the game board while panels arrive from their own edges. This replaces the hard cut.
5. Table mode updates its elements instead of rebuilding the page, so the ship, the ring and the total can move. Its dice are thrown in the middle as in the bot game and settle in their corner.
6. Table mode gets the sea of the bot game with the same timing (`src/render/ambient.ts`): drifting water, a glint every 0.3 to 0.7 s, two or three gulls every 24 to 44 s. The raider ship moves only after a roll.
7. Only `transform` and `opacity` are animated. The frame budget of the baseline remains the limit.
8. With reduced motion, or "skip animations", every change is immediate and nothing is lost.

## 12. Words

Existing strings stay. The owner approved these new ones on 2026-12-25. «أخفِ أغراضي» was turned down, because a player's things may be seen by everyone: the button stays «إغلاق». The cover and «اعرض أغراضي» stay only for the development cards of the base game, where the landmark is secret.

The special cards are called **«البطاقات الخارقة»** everywhere, in both modes (one card: «بطاقة خارقة»). Phase 2 replaces every «بطاقات التقدّم» and «بطاقة تقدّم» in `src/ui/i18n/ar.ts`. Development cards keep their name. The drawings still show the old name.

| Place                         | Text                                               | Why                                                           |
| ----------------------------- | -------------------------------------------------- | ------------------------------------------------------------- |
| Table mode, close the session | «أنهوا اللعبة»                                     | In settings. Opens the closing screen                         |
| Saved table cannot be read    | «تعذّرت قراءة الطاولة المحفوظة، ابدؤوا طاولة جديدة» | Today it disappears without a word                            |
| Failed load, button           | «أعد تحميل الصفحة»                                 | The message names the solution, the button does it            |
| Build tile, none left         | «نفدت القطع»                                       | Says why the button is off                                    |
| Table, side button            | «البطاقات»                                         | Short for the card reference                                  |
| Table, profile sheet          | «عدّل الاسم»                                        | Label of the pen                                              |
| Table, develop sheet          | «اختر لاعبًا من الشريط»                             | Says how to change the player                                 |
| Table, folded                 | «أظهر الأدوات»                                     | The way back from «كبّر اللوحة»                                |
| Table on a phone, fold button | «أخفِ الأدوات»                                      | The board does not grow there, so «كبّر اللوحة» would be wrong |
| Table, costs sheet            | «عند الرمي»                                        | Heading over the reminders for 7 and the raid                 |
| Table, costs sheet            | «كل مستوى يكلّف سلعًا بقدر رقمه»                     | Says the improvement costs in one line                        |
| Table, settings               | «ترتيب اللاعبين»: «في جهة واحدة» or «حول الطاولة»  | The two arrangements                                          |

Phase 2 needed a few more. The owner approved these on 2026-12-25 too; each is one line in `src/ui/i18n/ar.ts`:

| Place                             | Text                                                                                                        |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Menu, first question              | «طريقة اللعب»: «ضد الخصوم» or «لعب على الطاولة»                                                             |
| Table, the current player's cards | «أعلن الفوز», then «هل بلغ {name} نقاط الفوز في دوره؟ ستظهر شاشة الختام للجميع، ويمكن الرجوع منها.»         |
| Table, while the dice roll        | «النرد يتدحرج…»                                                                                             |
| Table, a player who drew a card   | «وصلته بطاقة»                                                                                               |
| Why a button is off               | «في دورك فقط», «نفدت البطاقات», «تحتاج إلى مدينة متاحة»                                                     |
| Table, event gate                 | «حدث {track}: ومن استحق بطاقة خارقة أُضيفت إلى بطاقاته» (it said «في شاشته»)                                 |
| Setup of a table                  | The introduction lost its second sentence, because the things of a player no longer lie on a private screen |
| Guide to table mode               | Four steps, `guide.table.*`                                                                                 |

Phase 3 added two, approved by the owner on the same day:

| Place                           | Text                            |
| ------------------------------- | ------------------------------- |
| Table, ribbon when a raid lands | «وصل الغزاة!»                   |
| Under it                        | «قارنوا قوة الفرسان بعدد المدن» |
