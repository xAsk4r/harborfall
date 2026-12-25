# Art requests

The prototypes use only existing art, SVG and CSS. The items below are drawn stand-ins, or gaps where a painting would clearly help. None of them blocks Phase 2.

Put finished files in `art/source/` under the given name. `scripts/art/build.mjs` then needs a small addition to cut each one.

## Shared style text

Begin every prompt with this text, so new paintings match `art/source/`:

> Hand-painted fantasy board game illustration, watercolour and gouache texture with confident dark brown ink outlines, warm natural colours, medieval island setting, single light source from the top left, soft detail, no text, no letters, no numbers, no logos, no watermark.

## Priority 1: materials seen on every screen

|              | Timber planks                               | Parchment sheet                            | Open sea                                                                          |
| ------------ | ------------------------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------- |
| File         | `ui-timber.jpg`                             | `ui-parchment.jpg`                         | `ui-sea-open.jpg`                                                                 |
| Purpose      | Buttons                                     | Panels, dialogs, cards                     | Background of every screen                                                        |
| Size         | 2048x1024                                   | 1024x1024                                  | 2048x2048                                                                         |
| Transparency | none                                        | none                                       | none                                                                              |
| Repeats      | left to right and top to bottom             | both ways                                  | both ways                                                                         |
| Stand-in     | `prototypes/art/planks.webp`, drawn in code | `prototypes/art/paper.webp`, drawn in code | `prototypes/art/sea.webp`, grown from small clean parts of the existing paintings |

Prompts, each after the shared style text:

- **Timber:** Seamless tileable texture of horizontal ship deck planks seen straight from above, medium warm brown oak, four planks high, thin dark gaps, a few iron nails near the plank ends, subtle grain, even lighting, low contrast so that cream text stays readable, no objects.
- **Parchment:** Seamless tileable texture of old parchment seen straight from above, light cream `#f1e4c6`, very faint fibres and stains, even lighting, very low contrast so that dark text stays readable, no edges, no folds, no drawings.
- **Sea:** Seamless tileable texture of open sea seen straight from above, deep teal blue `#2f7092`, small painted waves with thin pale crests in one wind direction, even lighting, no land, no ships, no foam patches larger than the waves, no vignette.

## Priority 2: missing pictures

### Rampart

- File: `piece-rampart.png`, 512x512, transparent background.
- Purpose: build button for the rampart, and the wall below a city.
- Stand-in: a small wall drawn as SVG in `prototypes/parts.ts`.
- Prompt: A short curved section of low stone city wall with four battlements, three-quarter view from above, pale grey-beige stone blocks, a little moss at the foot, isolated on a plain white background, same scale and angle as a small painted game piece.

### Raid scenes

- Files: `scene-raid-won.jpg` and `scene-raid-lost.jpg`, 1600x900, no transparency.
- Purpose: the raid result in the bot game. Table mode uses neither, because the device cannot know the result.
- Stand-in: `ui-barbarian-track.jpg` with the ship on its last step.
- Prompt, won: Knights in blue, yellow, green and red surcoats stand on a stone harbour wall with raised shields as a dark longship with a torn grey sail turns away into a stormy bay, golden light breaking through the clouds, calm empty sky in the upper third.
- Prompt, lost: A dark longship with a grey sail has landed at a stone harbour, smoke rises from a broken city gate, villagers carry goods up the hill, dusk light, nobody hurt, no blood, calm empty sky in the upper third.

### Card pictures

- Files: `cards-commerce.jpg`, `cards-council.jpg`, `cards-academy.jpg`, `cards-development.jpg`. One sheet each, 2000 px wide, five pictures in a row, 400x400 each, one or two rows, on a flat background: gold `#d99f22`, blue `#2f63a5`, green `#2f7f4a`, dark red `#8f2f28`. No transparency.
- Purpose: every card shows its own picture. Each prompt below follows the shared style text. The game has 25 progress cards and 5 development cards.
- Stand-in: 11 emblems cut from `ui-improvements.jpg`. Several cards would share one.
  The order in each prompt is the order of the card ids, from left to right and then down. If a generator cannot hold the grid, ask for each object alone at 400x400 with the same words.

**Academy**, `cards-academy.jpg`, 2000x800. Card ids: `fate_weaver`, `scaffold`, `mason_guild`, `star_chart`, `canal_works`, `healers_hall`, `deep_shaft`, `great_codex`, `paved_way`, `forge_master`.

> A sheet of 10 separate small paintings on one flat green #2f7f4a background, arranged in two rows of five. Every painting shows one single object, centred in an equal square with a wide empty margin, all at the same scale, no frames, no lines between them. In order: two wooden dice hanging on golden threads; a wooden scaffold with a pulley; a trowel lying on a cut stone block; a star chart with a brass compass; a small canal gate with flowing water; a mortar with fresh herbs; a mine entrance with a lit lantern; a thick leather book with a brass clasp; a paved road with a milestone; an anvil with a sword across it.

**Commerce**, `cards-commerce.jpg`, 2000x800. Card ids: `dock_levy`, `grand_broker`, `caravan`, `trade_winds`, `harvest_claim`, `guild_claim`.

> A sheet of 6 separate small paintings on one flat gold #d99f22 background, arranged in two rows, five in the first and one at the left of the second, the rest empty. Every painting shows one single object, centred in an equal square with a wide empty margin, all at the same scale, no frames, no lines between them. In order: a mooring post with a coin purse tied to it; brass scales holding sealed letters; a loaded camel; a sail filled by the wind; a full grain sack with a wax seal; a roll of cloth with a guild badge.

**Council**, `cards-council.jpg`, 2000x800. Card ids: `tax_collector`, `royal_charter`, `turncoat`, `envoy`, `palace_plot`, `agitator`, `informant`, `rally`, `royal_feast`.

> A sheet of 9 separate small paintings on one flat blue #2f63a5 background, arranged in two rows, five in the first and four at the left of the second, the last place empty. Every painting shows one single object, centred in an equal square with a wide empty margin, all at the same scale, no frames, no lines between them. In order: an iron money box; a charter with a red wax seal; a shield painted half blue and half red; a travelling hat with a walking staff; a dagger behind a curtain; a speaking horn; a lantern with a half-closed shutter; a war banner on a pole; a small table with a roast and two goblets.

**Development**, `cards-development.jpg`, 2000x400. Card ids: `knight`, `road_building`, `year_of_plenty`, `monopoly`, `victory_point`.

> A sheet of 5 separate small paintings on one flat dark red #8f2f28 background, arranged in one row of five. Every painting shows one single object, centred in an equal square with a wide empty margin, all at the same scale, no frames, no lines between them. In order: a helmet with a spear; a surveyor's rod with a coil of rope; a basket of harvest goods; a market stall with a striped awning; a carved stone monument.

## Not requested

- Pieces for the violet and ivory seats: `scripts/art/build.mjs` recolours the painted ones, which is enough.
- A title picture: the title stays live text.
- Resource and commodity icons: the existing SVG set is good enough at every size.
