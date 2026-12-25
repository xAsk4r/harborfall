# Sounds

Written by `scripts/sound/page.ts`; do not edit by hand. Every file of `src/assets/audio` is cut from the recordings below by `scripts/sound/build.ts`. **All of them are CC0 1.0**: free to use and change, no credit needed. "Viking Horn in D" by **roemergruft** asks for a mention, and has it here.

- Which moment plays which file, how loud, and how it behaves: `src/render/sounds.ts`.
- How each file is cut and mixed: `scripts/sound/recipes.ts`.
- Listen: open `docs/design/sounds/index.html` with a double click.
- To build again: put the recordings into `sound/source` (not in git: 59 files, names as below), then `npx tsx scripts/sound/build.ts` and `npx tsx scripts/sound/page.ts`. It needs ffmpeg.

63 files, 764 KB together (limit 1.2 MB). Highest true peak -1.9 dBTP (limit -1). Loudness is the highest momentary value (400 ms window, silence around short sounds), measured on the encoded files. Within a group the files may differ by 3 dB at most; how much louder one id plays than another is set in `src/render/sounds.ts`.

| Group  | Level aimed at | Difference inside |
| ------ | -------------- | ----------------- |
| dice   | -24 LUFS       | 1.4 dB            |
| build  | -20 LUFS       | 0.1 dB            |
| grow   | -18 LUFS       | 0.1 dB            |
| cards  | -25 LUFS       | 0.3 dB            |
| foes   | -20 LUFS       | 0.2 dB            |
| raid   | -17 LUFS       | 0.1 dB            |
| turn   | -22 LUFS       | 0.0 dB            |
| awards | -18 LUFS       | 0.0 dB            |
| paper  | -25 LUFS       | 0.1 dB            |
| press  | -32 LUFS       | 0.2 dB            |
| sea    | -23 LUFS       | 0.0 dB            |

## Files

| File         | Group  | Size     | Length  | Loudness | Peak  | Cut from                                                                       | Author                                                                   | Licence |
| ------------ | ------ | -------- | ------- | -------- | ----- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------ | ------- |
| dice-1       | dice   | 4.8 KB   | 0.44 s  | -24.2    | -2.2  | casino/dice-shake-1.ogg                                                        | Kenney Vleugels (kenney.nl)                                              | CC0 1.0 |
| dice-2       | dice   | 4.8 KB   | 0.44 s  | -24.1    | -3.1  | casino/dice-shake-2.ogg                                                        | Kenney Vleugels (kenney.nl)                                              | CC0 1.0 |
| dice-3       | dice   | 4.7 KB   | 0.44 s  | -24.1    | -2.6  | casino/dice-shake-3.ogg                                                        | Kenney Vleugels (kenney.nl)                                              | CC0 1.0 |
| knock-1      | dice   | 2.1 KB   | 0.24 s  | -24.2    | -2.6  | casino/die-throw-1.ogg, 1588.flac                                              | Kenney Vleugels (kenney.nl), Joseph SARDIN                               | CC0 1.0 |
| knock-2      | dice   | 2.5 KB   | 0.24 s  | -24.4    | -2.8  | casino/die-throw-4.ogg, 1588.flac                                              | Kenney Vleugels (kenney.nl), Joseph SARDIN                               | CC0 1.0 |
| knock-3      | dice   | 1.9 KB   | 0.24 s  | -25.4    | -2.7  | 558204.mp3, 1588.flac                                                          | jakubp.jp, Joseph SARDIN                                                 | CC0 1.0 |
| total        | dice   | 5.4 KB   | 0.65 s  | -24.1    | -4.2  | 1588.flac, 345635.mp3, casino/die-throw-4.ogg                                  | Joseph SARDIN, cabled_mess, Kenney Vleugels (kenney.nl)                  | CC0 1.0 |
| seven        | dice   | 18.7 KB  | 2.00 s  | -24.0    | -12.9 | 345620.mp3, 1588.flac, 704440.mp3                                              | cabled_mess, Joseph SARDIN, roemergruft                                  | CC0 1.0 |
| road-1       | build  | 4.4 KB   | 0.50 s  | -20.1    | -2.6  | 577452.mp3, 0005.wav                                                           | Manim8, Joseph SARDIN                                                    | CC0 1.0 |
| road-2       | build  | 3.9 KB   | 0.50 s  | -20.1    | -2.3  | 577452.mp3, 0005.wav                                                           | Manim8, Joseph SARDIN                                                    | CC0 1.0 |
| road-3       | build  | 4.1 KB   | 0.50 s  | -20.1    | -2.5  | 577452.mp3, 0005.wav                                                           | Manim8, Joseph SARDIN                                                    | CC0 1.0 |
| settlement-1 | build  | 7.4 KB   | 0.85 s  | -20.0    | -9.8  | 577452.mp3, 345635.mp3, 0005.wav                                               | Manim8, cabled_mess, Joseph SARDIN                                       | CC0 1.0 |
| settlement-2 | build  | 7.1 KB   | 0.85 s  | -20.1    | -7.8  | 577452.mp3, 345635.mp3, 0005.wav                                               | Manim8, cabled_mess, Joseph SARDIN                                       | CC0 1.0 |
| settlement-3 | build  | 6.7 KB   | 0.85 s  | -20.0    | -7.0  | 577452.mp3, 345635.mp3, 0005.wav                                               | Manim8, cabled_mess, Joseph SARDIN                                       | CC0 1.0 |
| city         | build  | 11.4 KB  | 1.20 s  | -20.0    | -3.2  | 569498.mp3, 569502.mp3, 345636.mp3, 3589.flac                                  | Sheyvan, cabled_mess, Pablo BERGEL                                       | CC0 1.0 |
| wall         | build  | 13.1 KB  | 1.35 s  | -20.1    | -6.3  | 569498.mp3, 569501.mp3, 569502.mp3, 1634.flac                                  | Sheyvan, Joseph SARDIN                                                   | CC0 1.0 |
| sail-1       | build  | 9.4 KB   | 0.95 s  | -20.0    | -3.3  | 3421.flac, 456814.mp3, 448975.mp3                                              | Joseph SARDIN & Axeline T., Breviceps, GeorgeHopkins                     | CC0 1.0 |
| sail-2       | build  | 9.3 KB   | 0.95 s  | -20.1    | -3.4  | 3421.flac, 456814.mp3, 448975.mp3                                              | Joseph SARDIN & Axeline T., Breviceps, GeorgeHopkins                     | CC0 1.0 |
| sail-3       | build  | 9.4 KB   | 0.95 s  | -20.1    | -3.3  | 3421.flac, 456814.mp3, 448975.mp3                                              | Joseph SARDIN & Axeline T., Breviceps, GeorgeHopkins                     | CC0 1.0 |
| splash-1     | build  | 9.8 KB   | 1.00 s  | -20.0    | -4.7  | 1529.flac                                                                      | Joseph SARDIN                                                            | CC0 1.0 |
| splash-2     | build  | 9.9 KB   | 1.00 s  | -20.1    | -3.2  | 1530.flac                                                                      | Joseph SARDIN                                                            | CC0 1.0 |
| splash-3     | build  | 9.4 KB   | 1.00 s  | -20.1    | -4.5  | 1519.flac                                                                      | Joseph SARDIN                                                            | CC0 1.0 |
| knight-1     | build  | 7.9 KB   | 0.80 s  | -20.1    | -10.0 | rpg/dropLeather.ogg, rpg/metalLatch.ogg, 0129.wav                              | Kenney Vleugels (kenney.nl), Joseph SARDIN                               | CC0 1.0 |
| knight-2     | build  | 7.8 KB   | 0.80 s  | -20.1    | -10.3 | rpg/dropLeather.ogg, rpg/metalLatch.ogg, 0129.wav                              | Kenney Vleugels (kenney.nl), Joseph SARDIN                               | CC0 1.0 |
| knight-3     | build  | 7.8 KB   | 0.80 s  | -20.1    | -10.2 | rpg/dropLeather.ogg, rpg/metalLatch.ogg, 0129.wav                              | Kenney Vleugels (kenney.nl), Joseph SARDIN                               | CC0 1.0 |
| grow-1       | grow   | 9.0 KB   | 0.90 s  | -18.0    | -9.4  | 3589.flac                                                                      | Pablo BERGEL                                                             | CC0 1.0 |
| grow-2       | grow   | 10.2 KB  | 1.07 s  | -18.0    | -8.2  | 3589.flac                                                                      | Pablo BERGEL                                                             | CC0 1.0 |
| grow-3       | grow   | 10.7 KB  | 1.07 s  | -18.0    | -9.0  | 3589.flac, 2703.flac                                                           | Pablo BERGEL, Pierre SIBANARCO                                           | CC0 1.0 |
| grow-4       | grow   | 12.1 KB  | 1.24 s  | -18.0    | -6.4  | 3589.flac, 2703.flac, 345636.mp3                                               | Pablo BERGEL, Pierre SIBANARCO, cabled_mess                              | CC0 1.0 |
| grow-5       | grow   | 13.6 KB  | 1.41 s  | -18.1    | -4.6  | 3589.flac, 2703.flac, 345636.mp3                                               | Pablo BERGEL, Pierre SIBANARCO, cabled_mess                              | CC0 1.0 |
| capital      | grow   | 24.4 KB  | 2.60 s  | -18.0    | -6.4  | 3589.flac, 345620.mp3, 345636.mp3, 2703.flac, 704440.mp3                       | Pablo BERGEL, cabled_mess, Pierre SIBANARCO, roemergruft                 | CC0 1.0 |
| deal-1       | cards  | 5.0 KB   | 0.46 s  | -25.1    | -5.9  | casino/card-slide-1.ogg, casino/card-place-1.ogg                               | Kenney Vleugels (kenney.nl)                                              | CC0 1.0 |
| deal-2       | cards  | 5.1 KB   | 0.46 s  | -25.0    | -4.7  | casino/card-slide-2.ogg, casino/card-place-2.ogg                               | Kenney Vleugels (kenney.nl)                                              | CC0 1.0 |
| deal-3       | cards  | 5.1 KB   | 0.46 s  | -25.1    | -6.2  | casino/card-slide-3.ogg, casino/card-place-4.ogg                               | Kenney Vleugels (kenney.nl)                                              | CC0 1.0 |
| card-1       | cards  | 4.8 KB   | 0.45 s  | -25.0    | -3.8  | casino/card-slide-4.ogg                                                        | Kenney Vleugels (kenney.nl)                                              | CC0 1.0 |
| card-2       | cards  | 4.8 KB   | 0.45 s  | -25.3    | -1.9  | casino/card-slide-6.ogg                                                        | Kenney Vleugels (kenney.nl)                                              | CC0 1.0 |
| card-3       | cards  | 4.9 KB   | 0.45 s  | -25.3    | -2.6  | casino/card-slide-8.ogg                                                        | Kenney Vleugels (kenney.nl)                                              | CC0 1.0 |
| robber-1     | foes   | 6.9 KB   | 0.66 s  | -20.0    | -4.6  | rpg/footstep00.ogg, rpg/footstep02.ogg, rpg/footstep03.ogg, rpg/cloth1.ogg     | Kenney Vleugels (kenney.nl)                                              | CC0 1.0 |
| robber-2     | foes   | 6.9 KB   | 0.66 s  | -20.0    | -6.5  | rpg/footstep01.ogg, rpg/footstep07.ogg, rpg/footstep08.ogg, rpg/clothBelt.ogg  | Kenney Vleugels (kenney.nl)                                              | CC0 1.0 |
| robber-3     | foes   | 6.5 KB   | 0.66 s  | -20.1    | -4.7  | rpg/footstep06.ogg, rpg/footstep03.ogg, rpg/footstep00.ogg, rpg/clothBelt2.ogg | Kenney Vleugels (kenney.nl)                                              | CC0 1.0 |
| thump        | foes   | 7.5 KB   | 0.80 s  | -19.9    | -8.6  | rpg/dropLeather.ogg, 345636.mp3                                                | Kenney Vleugels (kenney.nl), cabled_mess                                 | CC0 1.0 |
| pirate       | foes   | 12.9 KB  | 1.35 s  | -20.0    | -6.8  | 345620.mp3, 456814.mp3, 448975.mp3, 3420.flac                                  | cabled_mess, Breviceps, GeorgeHopkins, Joseph SARDIN & Axeline T.        | CC0 1.0 |
| march-1      | foes   | 13.8 KB  | 1.45 s  | -20.1    | -7.8  | 345636.mp3, 345629.mp3, 456814.mp3                                             | cabled_mess, Breviceps                                                   | CC0 1.0 |
| march-2      | foes   | 13.9 KB  | 1.45 s  | -20.0    | -7.6  | 345636.mp3, 345629.mp3, 456814.mp3, 704440.mp3                                 | cabled_mess, Breviceps, roemergruft                                      | CC0 1.0 |
| march-3      | foes   | 13.9 KB  | 1.45 s  | -20.0    | -11.2 | 345636.mp3, 345629.mp3, 456814.mp3, 704440.mp3                                 | cabled_mess, Breviceps, roemergruft                                      | CC0 1.0 |
| raid         | raid   | 27.0 KB  | 2.90 s  | -17.0    | -9.0  | 704440.mp3, 392180.mp3, 345620.mp3                                             | roemergruft, kirmm, cabled_mess                                          | CC0 1.0 |
| clash        | raid   | 10.0 KB  | 1.10 s  | -17.1    | -8.2  | 0129.wav, rpg/metalPot2.ogg, rpg/chop.ogg, 345629.mp3, 345636.mp3              | Joseph SARDIN, Kenney Vleugels (kenney.nl), cabled_mess                  | CC0 1.0 |
| raid-won     | raid   | 25.3 KB  | 2.70 s  | -17.0    | -10.0 | 704440.mp3, 345620.mp3, 345636.mp3, 2703.flac                                  | roemergruft, cabled_mess, Pierre SIBANARCO                               | CC0 1.0 |
| raid-lost    | raid   | 26.4 KB  | 2.90 s  | -17.1    | -7.5  | 1634.flac, 569498.mp3, 345620.mp3, 704440.mp3                                  | Joseph SARDIN, Sheyvan, cabled_mess, roemergruft                         | CC0 1.0 |
| turn-1       | turn   | 10.1 KB  | 1.00 s  | -22.0    | -16.1 | 2703.flac                                                                      | Pierre SIBANARCO                                                         | CC0 1.0 |
| turn-2       | turn   | 10.1 KB  | 1.00 s  | -22.0    | -16.1 | 2703.flac                                                                      | Pierre SIBANARCO                                                         | CC0 1.0 |
| turn-3       | turn   | 10.1 KB  | 1.00 s  | -22.0    | -16.2 | 2703.flac                                                                      | Pierre SIBANARCO                                                         | CC0 1.0 |
| route        | awards | 19.9 KB  | 2.10 s  | -18.0    | -7.7  | 3421.flac, 0005.wav, 345636.mp3, 2703.flac                                     | Joseph SARDIN & Axeline T., Joseph SARDIN, cabled_mess, Pierre SIBANARCO | CC0 1.0 |
| army         | awards | 18.5 KB  | 2.10 s  | -18.0    | -7.6  | 0129.wav, 345636.mp3, 345620.mp3, 704440.mp3                                   | Joseph SARDIN, cabled_mess, roemergruft                                  | CC0 1.0 |
| undo         | paper  | 4.9 KB   | 0.50 s  | -25.2    | -12.6 | rpg/bookFlip1.ogg                                                              | Kenney Vleugels (kenney.nl)                                              | CC0 1.0 |
| win          | awards | 45.8 KB  | 5.00 s  | -18.0    | -10.3 | 704440.mp3, 345636.mp3, 345620.mp3, 2703.flac                                  | roemergruft, cabled_mess, Pierre SIBANARCO                               | CC0 1.0 |
| page-1       | paper  | 6.9 KB   | 0.65 s  | -25.1    | -6.6  | rpg/bookFlip1.ogg                                                              | Kenney Vleugels (kenney.nl)                                              | CC0 1.0 |
| page-2       | paper  | 4.6 KB   | 0.45 s  | -25.2    | -3.3  | rpg/bookFlip2.ogg                                                              | Kenney Vleugels (kenney.nl)                                              | CC0 1.0 |
| page-3       | paper  | 4.7 KB   | 0.50 s  | -25.2    | -8.3  | rpg/bookFlip3.ogg, rpg/bookFlip2.ogg                                           | Kenney Vleugels (kenney.nl)                                              | CC0 1.0 |
| press-1      | press  | 1.5 KB   | 0.11 s  | -32.1    | -9.6  | casino/chip-lay-1.ogg, 1588.flac                                               | Kenney Vleugels (kenney.nl), Joseph SARDIN                               | CC0 1.0 |
| press-2      | press  | 1.6 KB   | 0.11 s  | -32.0    | -8.8  | casino/chip-lay-2.ogg, 1588.flac                                               | Kenney Vleugels (kenney.nl), Joseph SARDIN                               | CC0 1.0 |
| press-3      | press  | 1.6 KB   | 0.11 s  | -32.2    | -8.7  | casino/chip-lay-3.ogg, 1588.flac                                               | Kenney Vleugels (kenney.nl), Joseph SARDIN                               | CC0 1.0 |
| sea          | sea    | 159.1 KB | 26.00 s | -23.1    | -11.8 | 0265.wav                                                                       | DenisChardonnet                                                          | CC0 1.0 |

## Recordings

Each licence was read on the page of the recording on 2026-12-26. The two packs by Kenney come from his own pages on OpenGameArt, with his licence file inside. The Freesound recordings are the high quality previews.

| Recording               | Title                               | Author                      | Page                                                                       | Licence                                                       |
| ----------------------- | ----------------------------------- | --------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------- |
| 0005.wav                | Nail and hammer                     | Joseph SARDIN               | <https://bigsoundbank.com/s0005.html>                                      | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 0129.wav                | Sword slide                         | Joseph SARDIN               | <https://bigsoundbank.com/s0129.html>                                      | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 0265.wav                | Beach, small waves                  | DenisChardonnet             | <https://bigsoundbank.com/s0265.html>                                      | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 1519.flac               | Big splash                          | Joseph SARDIN               | <https://bigsoundbank.com/s1519.html>                                      | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 1529.flac               | Small splash                        | Joseph SARDIN               | <https://bigsoundbank.com/s1529.html>                                      | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 1530.flac               | Splash                              | Joseph SARDIN               | <https://bigsoundbank.com/s1530.html>                                      | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 1588.flac               | Gavel                               | Joseph SARDIN               | <https://bigsoundbank.com/s1588.html>                                      | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 1634.flac               | Limestone tipped from a wheelbarrow | Joseph SARDIN               | <https://bigsoundbank.com/s1634.html>                                      | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 2703.flac               | Bronze bell #1                      | Pierre SIBANARCO            | <https://bigsoundbank.com/s2703.html>                                      | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 3420.flac               | Rope                                | Joseph SARDIN & Axeline T.  | <https://bigsoundbank.com/s3420.html>                                      | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 3421.flac               | Rope                                | Joseph SARDIN & Axeline T.  | <https://bigsoundbank.com/s3421.html>                                      | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 345620.mp3              | Frame drum RAW_03                   | cabled_mess                 | <https://freesound.org/s/345620/>                                          | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 345629.mp3              | Frame drum RAW_11                   | cabled_mess                 | <https://freesound.org/s/345629/>                                          | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 345635.mp3              | Frame drum RAW_15                   | cabled_mess                 | <https://freesound.org/s/345635/>                                          | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 345636.mp3              | Frame drum RAW_13                   | cabled_mess                 | <https://freesound.org/s/345636/>                                          | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 3589.flac               | Anvil                               | Pablo BERGEL                | <https://bigsoundbank.com/s3589.html>                                      | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 392180.mp3              | Battle_horn_1                       | kirmm                       | <https://freesound.org/s/392180/>                                          | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 448975.mp3              | flag.wav                            | GeorgeHopkins               | <https://freesound.org/s/448975/>                                          | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 456814.mp3              | Creaking Wood                       | Breviceps                   | <https://freesound.org/s/456814/>                                          | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 558204.mp3              | Dice on wood                        | jakubp.jp                   | <https://freesound.org/s/558204/>                                          | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 569498.mp3              | Stone Impact Rubble Debris 2        | Sheyvan                     | <https://freesound.org/s/569498/>                                          | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 569501.mp3              | Stone Impact Rubble Debris 5        | Sheyvan                     | <https://freesound.org/s/569501/>                                          | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 569502.mp3              | Stone Impact Rubble Debris 6        | Sheyvan                     | <https://freesound.org/s/569502/>                                          | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 577452.mp3              | Wood Falling - 4 Drops              | Manim8                      | <https://freesound.org/s/577452/>                                          | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 704440.mp3              | Viking Horn in D                    | roemergruft                 | <https://freesound.org/s/704440/>                                          | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| casino/card-place-1.ogg | Casino Audio: card-place-1.ogg      | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| casino/card-place-2.ogg | Casino Audio: card-place-2.ogg      | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| casino/card-place-4.ogg | Casino Audio: card-place-4.ogg      | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| casino/card-slide-1.ogg | Casino Audio: card-slide-1.ogg      | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| casino/card-slide-2.ogg | Casino Audio: card-slide-2.ogg      | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| casino/card-slide-3.ogg | Casino Audio: card-slide-3.ogg      | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| casino/card-slide-4.ogg | Casino Audio: card-slide-4.ogg      | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| casino/card-slide-6.ogg | Casino Audio: card-slide-6.ogg      | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| casino/card-slide-8.ogg | Casino Audio: card-slide-8.ogg      | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| casino/chip-lay-1.ogg   | Casino Audio: chip-lay-1.ogg        | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| casino/chip-lay-2.ogg   | Casino Audio: chip-lay-2.ogg        | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| casino/chip-lay-3.ogg   | Casino Audio: chip-lay-3.ogg        | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| casino/dice-shake-1.ogg | Casino Audio: dice-shake-1.ogg      | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| casino/dice-shake-2.ogg | Casino Audio: dice-shake-2.ogg      | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| casino/dice-shake-3.ogg | Casino Audio: dice-shake-3.ogg      | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| casino/die-throw-1.ogg  | Casino Audio: die-throw-1.ogg       | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| casino/die-throw-4.ogg  | Casino Audio: die-throw-4.ogg       | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips> | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| rpg/bookFlip1.ogg       | RPG Audio: bookFlip1.ogg            | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/50-rpg-sound-effects>                     | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| rpg/bookFlip2.ogg       | RPG Audio: bookFlip2.ogg            | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/50-rpg-sound-effects>                     | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| rpg/bookFlip3.ogg       | RPG Audio: bookFlip3.ogg            | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/50-rpg-sound-effects>                     | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| rpg/chop.ogg            | RPG Audio: chop.ogg                 | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/50-rpg-sound-effects>                     | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| rpg/cloth1.ogg          | RPG Audio: cloth1.ogg               | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/50-rpg-sound-effects>                     | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| rpg/clothBelt.ogg       | RPG Audio: clothBelt.ogg            | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/50-rpg-sound-effects>                     | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| rpg/clothBelt2.ogg      | RPG Audio: clothBelt2.ogg           | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/50-rpg-sound-effects>                     | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| rpg/dropLeather.ogg     | RPG Audio: dropLeather.ogg          | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/50-rpg-sound-effects>                     | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| rpg/footstep00.ogg      | RPG Audio: footstep00.ogg           | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/50-rpg-sound-effects>                     | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| rpg/footstep01.ogg      | RPG Audio: footstep01.ogg           | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/50-rpg-sound-effects>                     | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| rpg/footstep02.ogg      | RPG Audio: footstep02.ogg           | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/50-rpg-sound-effects>                     | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| rpg/footstep03.ogg      | RPG Audio: footstep03.ogg           | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/50-rpg-sound-effects>                     | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| rpg/footstep06.ogg      | RPG Audio: footstep06.ogg           | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/50-rpg-sound-effects>                     | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| rpg/footstep07.ogg      | RPG Audio: footstep07.ogg           | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/50-rpg-sound-effects>                     | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| rpg/footstep08.ogg      | RPG Audio: footstep08.ogg           | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/50-rpg-sound-effects>                     | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| rpg/metalLatch.ogg      | RPG Audio: metalLatch.ogg           | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/50-rpg-sound-effects>                     | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| rpg/metalPot2.ogg       | RPG Audio: metalPot2.ogg            | Kenney Vleugels (kenney.nl) | <https://opengameart.org/content/50-rpg-sound-effects>                     | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
