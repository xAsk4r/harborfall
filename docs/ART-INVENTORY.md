# ART-INVENTORY.md

Source images for Phase 10. The originals in `art/` stay untouched; renamed copies are in `art/source/`.
Boxes are `x, y, width, height` in source pixels. No image shows a commercial game's logo or components, so none is excluded.

Status: approved and implemented (Phase 10). Build: `node scripts/art/build.mjs`. Contact sheet: `docs/screenshots/phase10/contact-sheet.jpg`.

## Files

| Original (`art/`)                  | New name (`art/source/`) | Size      | Contents                                                                | Decision       |
| ---------------------------------- | ------------------------ | --------- | ----------------------------------------------------------------------- | -------------- |
| pieces-buildings-knights-roads.jpg | pieces-land.jpg          | 1024×1024 | settlements, cities, 3 knight ranks, robber, tent, sack, beams, bridges | cropped        |
| tiles-sea.jpg                      | tiles-sea.jpg            | 1024×1024 | 9 flat-top sea and island hexes                                         | cropped        |
| pieces-ships.jpg                   | pieces-sea.jpg           | 1024×1024 | small ships, large ships, docks, pirate ship, barge, icons              | cropped        |
| board-islands.jpg                  | ref-sea-map.jpg          | 1152×864  | archipelago mockup with rope and compass frame                          | reference only |
| sea-tracks-and-cards.jpg           | ui-sea-panel.jpg         | 864×1152  | parchment panel: ship row, two cards, node track                        | cropped        |
| improvement-tracks.jpg             | ui-improvements.jpg      | 1344×756  | 3 improvement columns, 5 levels each                                    | cropped        |
| raider-track.jpg                   | ui-barbarian-track.jpg   | 1344×756  | sea scene, 7 stone discs, longship at the start                         | cropped        |
| board-base-island.jpg              | ref-base-board.jpg       | 1024×1024 | 19-hex island mockup, flat-top                                          | reference only |
| tiles-terrain.jpg                  | tiles-land.jpg           | 1024×1024 | 6 pointy-top terrain hexes                                              | cropped        |

## Crops

Methods: **cut** = white removed from the outer edge plus enclosed gaps; **land** = centered flat-top hex, circumradius 0.845 × source (limit 0.866); **sea** = flat-top hex, outline trimmed; **rect** = rectangle.

### pieces-land

| ID                | Box                | Method | Decision  | Note                                              |
| ----------------- | ------------------ | ------ | --------- | ------------------------------------------------- |
| settlement.red    | 111, 63, 131, 128  | cut    | use       |                                                   |
| settlement.blue   | 334, 63, 131, 129  | cut    | use       |                                                   |
| settlement.yellow | 556, 63, 133, 129  | cut    | use       |                                                   |
| settlement.green  | 779, 63, 132, 129  | cut    | use       |                                                   |
| city.red          | 83, 214, 189, 164  | cut    | use       |                                                   |
| city.blue         | 306, 213, 189, 164 | cut    | use       |                                                   |
| city.yellow       | 530, 214, 189, 163 | cut    | use       |                                                   |
| city.green        | 753, 214, 189, 163 | cut    | use       |                                                   |
| knight1.red       | 134, 398, 80, 101  | cut    | use       |                                                   |
| knight1.blue      | 357, 399, 81, 101  | cut    | use       |                                                   |
| knight1.yellow    | 580, 398, 81, 102  | cut    | use       |                                                   |
| knight1.green     | 803, 399, 81, 100  | cut    | use       |                                                   |
| knight2.red       | 130, 515, 101, 102 | cut    | use       |                                                   |
| knight2.blue      | 354, 516, 100, 101 | cut    | use       |                                                   |
| knight2.yellow    | 576, 515, 101, 103 | cut    | use       |                                                   |
| knight2.green     | 800, 516, 100, 101 | cut    | use       |                                                   |
| knight3.red       | 101, 625, 127, 122 | cut    | use       |                                                   |
| knight3.blue      | 324, 625, 127, 122 | cut    | use       |                                                   |
| knight3.yellow    | 547, 625, 129, 123 | cut    | use       |                                                   |
| knight3.green     | 770, 625, 127, 122 | cut    | use       |                                                   |
| robber            | 348, 767, 107, 120 | cut    | use       |                                                   |
| merchant          | 488, 791, 112, 92  | cut    | use       |                                                   |
| sack              | 619, 804, 62, 74   | cut    | spare     |                                                   |
| beam.red          | 84, 904, 87, 59    | cut    | color ref | roads are drawn in code from its colors and grain |
| beam.blue         | 185, 904, 86, 59   | cut    | color ref | roads are drawn in code from its colors and grain |
| beam.yellow       | 529, 904, 86, 59   | cut    | color ref | roads are drawn in code from its colors and grain |
| beam.green        | 752, 904, 85, 59   | cut    | color ref | roads are drawn in code from its colors and grain |
| beam.blue-dup     | 306, 904, 86, 59   | cut    | unused    | duplicate                                         |
| bridge.brown      | 408, 905, 86, 59   | cut    | unused    | the brief excludes bridges; no red one exists     |
| bridge.yellow     | 630, 904, 88, 60   | cut    | unused    | the brief excludes bridges; no red one exists     |
| bridge.green      | 853, 906, 87, 58   | cut    | unused    | the brief excludes bridges; no red one exists     |

### tiles-sea

| ID                  | Box                | Method | Decision       | Note                      |
| ------------------- | ------------------ | ------ | -------------- | ------------------------- |
| tile.jungle-island  | 24, 51, 315, 275   | sea    | not on board   | looks like buildable land |
| tile.coral-islets   | 355, 51, 314, 275  | sea    | not on board   | looks like buildable land |
| tile.harbor         | 685, 51, 315, 275  | sea    | not on board   | looks like buildable land |
| tile.galleon        | 24, 374, 315, 276  | sea    | not on board   | looks like a player ship  |
| tile.shipwreck      | 355, 374, 314, 276 | sea    | use (Phase 13) | rare decoration           |
| tile.serpent        | 685, 374, 315, 276 | sea    | use (Phase 13) | rare decoration           |
| tile.lighthouse     | 24, 698, 315, 276  | sea    | use (Phase 13) | rare decoration           |
| tile.village-island | 355, 698, 314, 276 | sea    | not on board   | looks like buildable land |
| tile.fog            | 685, 698, 315, 276 | sea    | use (Phase 13) | unexplored hex            |

### pieces-sea

| ID                    | Box                | Method | Decision       | Note          |
| --------------------- | ------------------ | ------ | -------------- | ------------- |
| ship.red              | 87, 79, 185, 169   | cut    | use (Phase 13) |               |
| ship.blue             | 311, 78, 185, 170  | cut    | use (Phase 13) |               |
| ship.yellow           | 535, 78, 185, 170  | cut    | use (Phase 13) |               |
| ship.green            | 760, 78, 185, 170  | cut    | use (Phase 13) |               |
| pirate                | 295, 662, 208, 186 | cut    | use (Phase 13) |               |
| large-ship.red        | 61, 289, 218, 181  | cut    | spare          |               |
| large-ship.blue       | 287, 289, 217, 181 | cut    | spare          |               |
| large-ship.yellow     | 513, 289, 218, 182 | cut    | spare          |               |
| large-ship.green      | 739, 289, 218, 181 | cut    | spare          |               |
| dock.red              | 80, 509, 186, 139  | cut    | spare          |               |
| dock.blue             | 306, 509, 186, 139 | cut    | spare          |               |
| dock.yellow           | 532, 508, 186, 140 | cut    | spare          |               |
| dock.green            | 758, 509, 185, 139 | cut    | spare          |               |
| barge                 | 550, 721, 190, 116 | cut    | spare          |               |
| icon.anchor           | 113, 881, 62, 76   | cut    | use            | UI decoration |
| icon.anchor-dup       | 534, 881, 62, 76   | cut    | unused         | duplicate     |
| icon.compass-rose     | 201, 875, 85, 86   | cut    | use            | UI decoration |
| icon.compass-rose-dup | 622, 875, 85, 86   | cut    | unused         | duplicate     |
| icon.compass          | 310, 893, 72, 54   | cut    | use            | UI decoration |
| icon.compass-dup      | 730, 892, 73, 56   | cut    | unused         | duplicate     |
| icon.crates           | 409, 879, 82, 76   | cut    | use            | UI decoration |
| icon.crates-dup       | 831, 879, 81, 76   | cut    | unused         | duplicate     |

### ref-sea-map

| ID          | Box             | Method | Decision  | Note |
| ----------- | --------------- | ------ | --------- | ---- |
| ref.sea-map | 0, 0, 1152, 864 | rect   | reference |      |

### ui-sea-panel

| ID                 | Box                | Method | Decision | Note                         |
| ------------------ | ------------------ | ------ | -------- | ---------------------------- |
| panel.frame        | 0, 0, 864, 1152    | rect   | use      | sliced into a scalable frame |
| panel.card-explore | 120, 460, 291, 401 | rect   | use      |                              |
| panel.card-trade   | 455, 460, 291, 401 | rect   | use      |                              |
| panel.ship-row     | 50, 120, 764, 255  | rect   | unused   | per the brief                |
| panel.node-track   | 60, 925, 744, 180  | rect   | unused   | per the brief                |

### ui-improvements

| ID                 | Box                | Method | Decision | Note                                 |
| ------------------ | ------------------ | ------ | -------- | ------------------------------------ |
| improve.commerce.5 | 125, 58, 227, 131  | rect   | use      | level 5; painted side icons left out |
| improve.commerce.4 | 116, 196, 243, 121 | rect   | use      | level 4; painted side icons left out |
| improve.commerce.3 | 112, 324, 252, 122 | rect   | use      | level 3; painted side icons left out |
| improve.commerce.2 | 112, 452, 252, 122 | rect   | use      | level 2; painted side icons left out |
| improve.commerce.1 | 112, 582, 252, 122 | rect   | use      | level 1; painted side icons left out |
| improve.council.5  | 556, 57, 231, 132  | rect   | use      | level 5; painted side icons left out |
| improve.council.4  | 550, 195, 245, 122 | rect   | use      | level 4; painted side icons left out |
| improve.council.3  | 547, 323, 250, 123 | rect   | use      | level 3; painted side icons left out |
| improve.council.2  | 547, 451, 250, 123 | rect   | use      | level 2; painted side icons left out |
| improve.council.1  | 546, 580, 252, 123 | rect   | use      | level 1; painted side icons left out |
| improve.academy.5  | 992, 58, 226, 131  | rect   | use      | level 5; painted side icons left out |
| improve.academy.4  | 986, 196, 242, 121 | rect   | use      | level 4; painted side icons left out |
| improve.academy.3  | 982, 324, 249, 122 | rect   | use      | level 3; painted side icons left out |
| improve.academy.2  | 980, 452, 251, 122 | rect   | use      | level 2; painted side icons left out |
| improve.academy.1  | 979, 582, 252, 122 | rect   | use      | level 1; painted side icons left out |

### ui-barbarian-track

| ID                    | Box               | Method | Decision | Note                                                                                |
| --------------------- | ----------------- | ------ | -------- | ----------------------------------------------------------------------------------- |
| raider-track.scene    | 0, 0, 1344, 756   | rect   | use      | full image, so the frame corners stay whole; longship painted out behind the sprite |
| raider-track.longship | 66, 414, 150, 136 | rect   | use      | hand mask needed: the box overlaps disc 1                                           |

### ref-base-board

| ID             | Box              | Method | Decision  | Note                                |
| -------------- | ---------------- | ------ | --------- | ----------------------------------- |
| ref.base-board | 0, 0, 1024, 1024 | rect   | reference | terrain counts differ from the game |

### tiles-land

| ID             | Box                | Method | Decision | Note |
| -------------- | ------------------ | ------ | -------- | ---- |
| tile.forest    | 51, 171, 275, 313  | land   | use      |      |
| tile.fields    | 374, 171, 276, 314 | land   | use      |      |
| tile.pasture   | 698, 171, 275, 314 | land   | use      |      |
| tile.hills     | 51, 540, 275, 314  | land   | use      |      |
| tile.mountains | 374, 540, 276, 314 | land   | use      |      |
| tile.desert    | 698, 540, 275, 314 | land   | use      |      |

## Raider track

Disc centers, checked by overlay, as fractions of the full image: (.171,.513) (.276,.374) (.406,.347) (.505,.503) (.609,.655) (.733,.638) (.813,.447).
The engine track has 7 steps (start 0, attack at 7), so the longship's painted spot is step 0 and the discs are steps 1 to 7.
